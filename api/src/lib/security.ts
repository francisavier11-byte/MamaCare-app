import type { Context, Next } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { AppBindings, AppHonoEnv, AuthUser, DbClient, UserRole } from '../types.js';
import { sha256Hex } from './crypto.js';

export const SESSION_COOKIE_NAME = 'mamacare_session';

// In-memory fallback secret for local dev when SESSION_SECRET env var is omitted
let ephemeralSecret: string | null = null;
export function getSessionSecret(env: AppBindings): string {
  if (env.SESSION_SECRET && env.SESSION_SECRET.length >= 16) {
    return env.SESSION_SECRET;
  }
  if (!ephemeralSecret) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    ephemeralSecret = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return ephemeralSecret;
}

function isHttpsRequest(c: Context<AppHonoEnv>): boolean {
  const proto = c.req.header('x-forwarded-proto');
  if (proto) return proto.split(',')[0].trim() === 'https';
  if (c.req.url.startsWith('https://')) return true;
  const origin = c.req.header('origin');
  return Boolean(origin && origin.startsWith('https://'));
}

export function setSessionCookie(c: Context<AppHonoEnv>, rawToken: string): void {
  const https = isHttpsRequest(c);
  setCookie(c, SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: https,
    sameSite: https ? 'None' : 'Lax',
    partitioned: https ? true : undefined,
    path: '/',
    maxAge: 60 * 60 * 24 * 14, // 14 days
  });
}

export function clearSessionCookie(c: Context<AppHonoEnv>): void {
  const https = isHttpsRequest(c);
  deleteCookie(c, SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: https,
    sameSite: https ? 'None' : 'Lax',
    partitioned: https ? true : undefined,
    path: '/',
  });
}

export async function attachSession(c: Context<AppHonoEnv>, next: Next) {
  c.set('user', null);
  c.set('sessionId', null);

  let rawToken = getCookie(c, SESSION_COOKIE_NAME);
  if (!rawToken) {
    const authHeader = c.req.header('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      rawToken = authHeader.slice(7).trim();
    }
  }

  if (rawToken) {
    try {
      const tokenHash = await sha256Hex(rawToken);
      const now = new Date().toISOString();
      const row = await c.env.DB.prepare(
        `SELECT s.id AS session_id, u.id, u.full_name, u.email, u.phone_number, u.role, u.is_verified, u.status, u.created_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active'`
      )
        .bind(tokenHash, now)
        .first<AuthUser & { session_id: string }>();

      if (row) {
        c.set('sessionId', row.session_id);
        c.set('user', {
          id: row.id,
          full_name: row.full_name,
          email: row.email,
          phone_number: row.phone_number,
          role: row.role,
          is_verified: row.is_verified,
          status: row.status,
          created_at: row.created_at,
        });
      }
    } catch {
      // Ignore invalid/expired session lookup errors
    }
  }

  await next();
}

export async function csrfGuard(c: Context<AppHonoEnv>, next: Next) {
  const method = c.req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    await next();
    return;
  }

  // Webhook endpoints authenticate with provider signature instead of browser CSRF
  if (c.req.path.startsWith('/api/payments/webhook/')) {
    await next();
    return;
  }

  const customHeader = c.req.header('x-requested-with');
  if (customHeader === 'MamaCare') {
    await next();
    return;
  }

  const originHeader = c.req.header('origin') || c.req.header('referer');
  const rawHost = c.req.header('x-forwarded-host') || c.req.header('host');
  const host = rawHost?.split(',')[0].trim();

  if (originHeader && host) {
    try {
      const originHost = new URL(originHeader).host;
      if (originHost === host) {
        await next();
        return;
      }
    } catch {
      // fall through
    }
  }

  if (envOriginAllowed(originHeader, c.env.APP_URL)) {
    await next();
    return;
  }

  if (originHeader) {
    try {
      const parsed = new URL(originHeader);
      if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.run.app')) {
        await next();
        return;
      }
    } catch {
      // fall through
    }
  }

  return c.json({ error: 'CSRF check failed. Please refresh and try again.' }, 403);
}

function envOriginAllowed(origin: string | undefined, appUrl: string | undefined): boolean {
  if (!origin || !appUrl) return false;
  try {
    const parsedOrigin = new URL(origin).origin;
    for (const rawEntry of appUrl.split(',')) {
      const entry = rawEntry.trim();
      if (!entry) continue;
      try {
        if (parsedOrigin === new URL(entry).origin) {
          return true;
        }
      } catch {
        // ignore invalid entry
      }
    }
    return false;
  } catch {
    return false;
  }
}

export async function requireAuth(c: Context<AppHonoEnv>, next: Next) {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: 'Please sign in to continue.' }, 401);
  }
  await next();
}

export function requireRole(...roles: UserRole[]) {
  return async (c: Context<AppHonoEnv>, next: Next) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'Please sign in to continue.' }, 401);
    }
    if (!roles.includes(user.role)) {
      return c.json({ error: 'You do not have permission for this action.' }, 403);
    }
    await next();
  };
}

export async function enforceRateLimit(
  db: DbClient,
  key: string,
  maxAttempts: number,
  windowSeconds: number
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const nowSec = Math.floor(Date.now() / 1000);
  const existing = await db
    .prepare(`SELECT count, window_start FROM rate_limits WHERE key = ?`)
    .bind(key)
    .first<{ count: number; window_start: number }>();

  if (!existing || nowSec - existing.window_start >= windowSeconds) {
    await db
      .prepare(
        `INSERT INTO rate_limits (key, count, window_start)
         VALUES (?, 1, ?)
         ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start`
      )
      .bind(key, nowSec)
      .run();
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= maxAttempts) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, windowSeconds - (nowSec - existing.window_start)),
    };
  }

  await db
    .prepare(`UPDATE rate_limits SET count = count + 1 WHERE key = ?`)
    .bind(key)
    .run();
  return { allowed: true, retryAfterSeconds: 0 };
}

export function getClientIdentifier(c: Context<AppHonoEnv>): string {
  return (
    c.req.header('cf-connecting-ip') ||
    c.req.header('x-forwarded-for')?.split(',')[0].trim() ||
    'local'
  );
}
