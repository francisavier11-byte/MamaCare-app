import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { AppHonoEnv } from './types.js';
import { attachSession, csrfGuard } from './lib/security.js';
import { authRoutes } from './routes/auth.js';
import { lookupsRoutes } from './routes/lookups.js';
import { familyRoutes } from './routes/family.js';
import { providerPortalRoutes, providerPublicRoutes } from './routes/providers.js';
import { agencyRoutes } from './routes/agencies.js';
import { bookingsRoutes } from './routes/bookings.js';
import { paymentsRoutes } from './routes/payments.js';
import { reviewsRoutes } from './routes/reviews.js';
import { messagesRoutes } from './routes/messages.js';
import { reportsRoutes } from './routes/reports.js';
import { notificationsRoutes } from './routes/notifications.js';
import { filesRoutes } from './routes/files.js';
import { adminRoutes } from './routes/admin.js';

function isOriginAllowed(origin: string, envAppUrl: string | undefined, requestHost: string | undefined): boolean {
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }

  if (requestHost) {
    const cleanHost = requestHost.split(',')[0].trim();
    if (parsedOrigin.host === cleanHost) {
      return true;
    }
  }

  if (
    (parsedOrigin.protocol === 'https:' && parsedOrigin.hostname.endsWith('.run.app')) ||
    parsedOrigin.hostname === 'localhost' ||
    parsedOrigin.hostname === '127.0.0.1'
  ) {
    return true;
  }

  if (envAppUrl) {
    for (const rawEntry of envAppUrl.split(',')) {
      const entry = rawEntry.trim();
      if (!entry) continue;
      try {
        if (parsedOrigin.origin === new URL(entry).origin) {
          return true;
        }
      } catch {
        // ignore invalid URL
      }
    }
  }

  return false;
}

export function createApiApp() {
  const app = new Hono<AppHonoEnv>();

  app.use('/api/*', async (c, next) => {
    const requestHost = c.req.header('x-forwarded-host') || c.req.header('host');
    const mw = cors({
      origin: (origin) => (origin && isOriginAllowed(origin, c.env.APP_URL, requestHost) ? origin : ''),
      credentials: true,
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    });
    return mw(c, next);
  });

  app.use('/api/*', attachSession);
  app.use('/api/*', csrfGuard);

  app.get('/api/health', (c) => c.json({ status: 'ok' }));

  app.route('/api/auth', authRoutes);
  app.route('/api/lookups', lookupsRoutes);
  app.route('/api/family', familyRoutes);
  app.route('/api/providers', providerPublicRoutes);
  app.route('/api/provider', providerPortalRoutes);
  app.route('/api/agency', agencyRoutes);
  app.route('/api/bookings', bookingsRoutes);
  app.route('/api/payments', paymentsRoutes);
  app.route('/api/reviews', reviewsRoutes);
  app.route('/api/messages', messagesRoutes);
  app.route('/api/reports', reportsRoutes);
  app.route('/api/notifications', notificationsRoutes);
  app.route('/api/files', filesRoutes);
  app.route('/api/admin', adminRoutes);

  app.notFound((c) => c.json({ error: 'API endpoint not found' }, 404));

  app.onError((err, c) => {
    console.error('Unhandled API error:', err instanceof Error ? err.message : 'Unknown');
    return c.json({ error: 'An unexpected server error occurred.' }, 500);
  });

  return app;
}
