import { Hono } from 'hono';
import { z } from 'zod';
import type { AppHonoEnv, AuthUser, UserRole } from '../types.js';
import {
  generateId,
  hashPassword,
  randomNumericCode,
  randomToken,
  sha256Hex,
  verifyPassword,
} from '../lib/crypto.js';
import { normalizeUgPhone } from '../lib/phone.js';
import { createSmsOtpAdapter, sendEmail } from '../lib/adapters.js';
import {
  clearSessionCookie,
  enforceRateLimit,
  getClientIdentifier,
  requireAuth,
  setSessionCookie,
} from '../lib/security.js';

export const authRoutes = new Hono<AppHonoEnv>();

const signupSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Enter a valid email address').optional().or(z.literal('')),
  phoneNumber: z.string().trim().optional().or(z.literal('')),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  role: z.enum(['family', 'provider', 'agency']),
  acceptedTerms: z.boolean().refine((v) => v === true, 'You must accept the Terms and Privacy Policy'),
  acceptedSafetyRules: z.boolean().refine((v) => v === true, 'You must accept the safety and child protection rules'),
  acceptedIdentityConsent: z.boolean().refine((v) => v === true, 'You must consent to identity checks and document handling'),
});

authRoutes.post('/signup', async (c) => {
  const clientIp = getClientIdentifier(c);
  const limit = await enforceRateLimit(c.env.DB, `signup:${clientIp}`, 10, 900);
  if (!limit.allowed) {
    return c.json({ error: `Too many sign-up attempts. Please wait ${limit.retryAfterSeconds}s.` }, 429);
  }

  const rawBody = await c.req.json().catch(() => null);
  const parsed = signupSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid registration details' }, 400);
  }

  const { fullName, password } = parsed.data;
  const email = parsed.data.email ? parsed.data.email.toLowerCase() : null;
  let phoneNumber: string | null = null;
  if (parsed.data.phoneNumber) {
    phoneNumber = normalizeUgPhone(parsed.data.phoneNumber);
    if (!phoneNumber) {
      return c.json({ error: 'Enter a valid Ugandan phone number (e.g. +256772123456 or 0772123456)' }, 400);
    }
  }

  if (!email && !phoneNumber) {
    return c.json({ error: 'Please provide an email address or Ugandan phone number.' }, 400);
  }

  // Check duplicates
  if (email) {
    const existingEmail = await c.env.DB.prepare(`SELECT id FROM users WHERE lower(email) = ?`)
      .bind(email)
      .first();
    if (existingEmail) {
      return c.json({ error: 'An account with this email already exists.' }, 409);
    }
  }
  if (phoneNumber) {
    const existingPhone = await c.env.DB.prepare(`SELECT id FROM users WHERE phone_number = ?`)
      .bind(phoneNumber)
      .first();
    if (existingPhone) {
      return c.json({ error: 'An account with this phone number already exists.' }, 409);
    }
  }

  // Automatic first-admin rule: ADMIN_EMAIL env var grants admin role
  const adminEmail = c.env.ADMIN_EMAIL?.trim().toLowerCase();
  const assignedRole: UserRole = email && adminEmail && email === adminEmail ? 'admin' : parsed.data.role;
  const isVerified = assignedRole === 'admin' || assignedRole === 'family' ? 1 : 0;

  const userId = generateId();
  const now = new Date().toISOString();
  const passwordHash = await hashPassword(password);

  await c.env.DB.prepare(
    `INSERT INTO users (id, full_name, email, phone_number, password_hash, role, is_verified, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
  )
    .bind(userId, fullName, email, phoneNumber, passwordHash, assignedRole, isVerified, now, now)
    .run();

  // Record explicit consents
  const consentTypes = ['terms_and_privacy', 'safety_and_child_protection', 'identity_and_data_consent'];
  for (const consentType of consentTypes) {
    await c.env.DB.prepare(
      `INSERT INTO consents (id, user_id, consent_type, accepted_at) VALUES (?, ?, ?, ?)`
    )
      .bind(generateId(), userId, consentType, now)
      .run();
  }

  // Initialize role-specific profile
  if (assignedRole === 'family') {
    await c.env.DB.prepare(
      `INSERT INTO family_profiles (user_id, district, preferred_language, updated_at) VALUES (?, 'Kampala', 'English', ?)`
    )
      .bind(userId, now)
      .run();
  } else if (assignedRole === 'provider') {
    // Check if invited by an agency
    let invitedAgencyId: string | null = null;
    const invite = await c.env.DB.prepare(
      `SELECT id, agency_id FROM agency_staff
       WHERE status = 'invited' AND ((? IS NOT NULL AND lower(invited_email) = ?) OR (? IS NOT NULL AND invited_phone = ?))
       LIMIT 1`
    )
      .bind(email, email, phoneNumber, phoneNumber)
      .first<{ id: string; agency_id: string }>();

    if (invite) {
      invitedAgencyId = invite.agency_id;
      await c.env.DB.prepare(
        `UPDATE agency_staff SET provider_user_id = ?, status = 'active' WHERE id = ?`
      )
        .bind(userId, invite.id)
        .run();
    }

    await c.env.DB.prepare(
      `INSERT INTO provider_profiles (user_id, provider_type, district, languages, verification_status, agency_id, updated_at)
       VALUES (?, 'nanny', 'Kampala', 'English', 'incomplete', ?, ?)`
    )
      .bind(userId, invitedAgencyId, now)
      .run();
  } else if (assignedRole === 'agency') {
    await c.env.DB.prepare(
      `INSERT INTO agencies (id, owner_user_id, name, district, contact_person, contact_phone, verification_status, created_at, updated_at)
       VALUES (?, ?, ?, 'Kampala', ?, ?, 'pending', ?, ?)`
    )
      .bind(generateId(), userId, `${fullName} Care Agency`, fullName, phoneNumber || '', now, now)
      .run();
  }

  // Create session
  const rawToken = randomToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString();
  await c.env.DB.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(generateId(), userId, tokenHash, expiresAt, c.req.header('user-agent') || '', now)
    .run();

  setSessionCookie(c, rawToken);

  return c.json(
    {
      user: {
        id: userId,
        full_name: fullName,
        email,
        phone_number: phoneNumber,
        role: assignedRole,
        is_verified: isVerified,
        status: 'active',
        created_at: now,
      },
    },
    201
  );
});

const signinSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your email or Ugandan phone number'),
  password: z.string().min(1, 'Password is required'),
});

authRoutes.post('/signin', async (c) => {
  const clientIp = getClientIdentifier(c);
  const rawBody = await c.req.json().catch(() => null);
  const parsed = signinSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid credentials' }, 400);
  }

  const identifier = parsed.data.identifier.trim();
  const limit = await enforceRateLimit(c.env.DB, `signin:${clientIp}:${identifier.toLowerCase()}`, 10, 900);
  if (!limit.allowed) {
    return c.json({ error: `Too many sign-in attempts. Try again in ${limit.retryAfterSeconds}s.` }, 429);
  }

  const normalizedPhone = normalizeUgPhone(identifier);
  const lowerEmail = identifier.toLowerCase();

  const user = await c.env.DB.prepare(
    `SELECT id, full_name, email, phone_number, password_hash, role, is_verified, status, created_at
     FROM users
     WHERE lower(email) = ? OR (? IS NOT NULL AND phone_number = ?)
     LIMIT 1`
  )
    .bind(lowerEmail, normalizedPhone, normalizedPhone)
    .first<AuthUser & { password_hash: string }>();

  if (!user) {
    return c.json({ error: 'Invalid email/phone or password.' }, 401);
  }
  if (user.status === 'suspended') {
    return c.json({ error: 'This account has been suspended. Please contact MamaCare support.' }, 403);
  }
  if (user.status === 'removed') {
    return c.json({ error: 'This account is no longer active.' }, 403);
  }

  const valid = await verifyPassword(parsed.data.password, user.password_hash);
  if (!valid) {
    return c.json({ error: 'Invalid email/phone or password.' }, 401);
  }

  const rawToken = randomToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString();

  await c.env.DB.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(generateId(), user.id, tokenHash, expiresAt, c.req.header('user-agent') || '', now)
    .run();

  setSessionCookie(c, rawToken);

  return c.json({
    user: {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      phone_number: user.phone_number,
      role: user.role,
      is_verified: user.is_verified,
      status: user.status,
      created_at: user.created_at,
    },
  });
});

authRoutes.post('/signout', async (c) => {
  const sessionId = c.get('sessionId');
  if (sessionId) {
    await c.env.DB.prepare(`DELETE FROM sessions WHERE id = ?`).bind(sessionId).run();
  }
  clearSessionCookie(c);
  return c.json({ signedOut: true, message: 'You have signed out.' });
});

authRoutes.post('/signout-all', requireAuth, async (c) => {
  const user = c.get('user')!;
  await c.env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(user.id).run();
  clearSessionCookie(c);
  return c.json({ signedOut: true, message: 'Signed out from all devices.' });
});

authRoutes.get('/me', async (c) => {
  const user = c.get('user');
  if (!user) {
    return c.json({ user: null });
  }

  const unread = await c.env.DB.prepare(
    `SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0`
  )
    .bind(user.id)
    .first<{ count: number }>();

  let profileMeta: Record<string, unknown> | null = null;
  if (user.role === 'provider') {
    profileMeta = await c.env.DB.prepare(
      `SELECT provider_type, verification_status, photo_key, district, phone_verified FROM provider_profiles WHERE user_id = ?`
    )
      .bind(user.id)
      .first();
  } else if (user.role === 'family') {
    profileMeta = await c.env.DB.prepare(
      `SELECT district, service_area, preferred_language FROM family_profiles WHERE user_id = ?`
    )
      .bind(user.id)
      .first();
  } else if (user.role === 'agency') {
    profileMeta = await c.env.DB.prepare(
      `SELECT id, name, verification_status, district FROM agencies WHERE owner_user_id = ?`
    )
      .bind(user.id)
      .first();
  }

  return c.json({
    user,
    unreadNotifications: unread?.count || 0,
    profileMeta,
  });
});

authRoutes.post('/forgot-password', async (c) => {
  const clientIp = getClientIdentifier(c);
  const limit = await enforceRateLimit(c.env.DB, `forgot:${clientIp}`, 5, 900);
  if (!limit.allowed) {
    return c.json({ error: `Please wait ${limit.retryAfterSeconds}s before requesting another reset link.` }, 429);
  }

  const body = await c.req.json().catch(() => null);
  const schema = z.object({ email: z.string().trim().email('Enter a valid email address') });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Enter a valid email address' }, 400);
  }

  const email = parsed.data.email.toLowerCase();
  const user = await c.env.DB.prepare(
    `SELECT id, full_name, email FROM users WHERE lower(email) = ? AND status = 'active'`
  )
    .bind(email)
    .first<{ id: string; full_name: string; email: string }>();

  let emailConfigured = Boolean(c.env.RESEND_API_KEY);

  if (user) {
    const rawToken = randomToken(32);
    const tokenHash = await sha256Hex(rawToken);
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60).toISOString(); // 1 hour

    await c.env.DB.prepare(
      `INSERT INTO password_resets (id, user_id, token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
      .bind(generateId(), user.id, tokenHash, expiresAt, now)
      .run();

    const baseUrl = c.env.APP_URL || new URL(c.req.url).origin;
    const resetLink = `${baseUrl}/reset-password?token=${rawToken}`;
    const emailResult = await sendEmail(c.env, {
      to: user.email,
      subject: 'Reset your MamaCare Uganda password',
      text: `Hello ${user.full_name},\n\nUse this link to reset your MamaCare password (valid for 1 hour):\n${resetLink}\n\nIf you did not request this, you can safely ignore this email.`,
    });
    emailConfigured = emailResult.configured;
  }

  return c.json({
    ok: true,
    emailConfigured,
    message: emailConfigured
      ? 'If an account matches that email, a password reset link has been sent.'
      : 'Email service (RESEND_API_KEY) is not configured yet. Set RESEND_API_KEY in environment settings to send reset emails.',
  });
});

authRoutes.post('/reset-password', async (c) => {
  const clientIp = getClientIdentifier(c);
  const limit = await enforceRateLimit(c.env.DB, `reset:${clientIp}`, 10, 900);
  if (!limit.allowed) {
    return c.json({ error: 'Too many reset attempts. Please wait.' }, 429);
  }

  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    token: z.string().min(20, 'Invalid reset token'),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid input' }, 400);
  }

  const tokenHash = await sha256Hex(parsed.data.token);
  const now = new Date().toISOString();

  const resetRow = await c.env.DB.prepare(
    `SELECT id, user_id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?`
  )
    .bind(tokenHash, now)
    .first<{ id: string; user_id: string }>();

  if (!resetRow) {
    return c.json({ error: 'This reset link is invalid or has expired.' }, 400);
  }

  const passwordHash = await hashPassword(parsed.data.password);
  await c.env.DB.prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`)
    .bind(passwordHash, now, resetRow.user_id)
    .run();

  await c.env.DB.prepare(`UPDATE password_resets SET used_at = ? WHERE id = ?`)
    .bind(now, resetRow.id)
    .run();

  await c.env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(resetRow.user_id).run();

  return c.json({ ok: true, message: 'Password updated. You can now sign in with your new password.' });
});

authRoutes.post('/phone-otp/send', requireAuth, async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const schema = z.object({ phoneNumber: z.string().trim().min(9) });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Enter a valid Ugandan phone number.' }, 400);
  }

  const normalized = normalizeUgPhone(parsed.data.phoneNumber);
  if (!normalized) {
    return c.json({ error: 'Phone number must be a valid Ugandan number (+256...).' }, 400);
  }

  const sms = createSmsOtpAdapter(c.env);
  if (!sms.isConfigured()) {
    // As required: if SMS provider key is missing, skip OTP cleanly instead of failing
    await c.env.DB.prepare(`UPDATE users SET phone_number = ?, updated_at = ? WHERE id = ?`)
      .bind(normalized, new Date().toISOString(), user.id)
      .run();
    if (user.role === 'provider') {
      await c.env.DB.prepare(`UPDATE provider_profiles SET phone_verified = 1 WHERE user_id = ?`)
        .bind(user.id)
        .run();
    }
    return c.json({
      otpSkipped: true,
      verified: true,
      phoneNumber: normalized,
      message: 'SMS OTP provider not configured — phone number saved and OTP step skipped.',
    });
  }

  const code = randomNumericCode(6);
  const codeHash = await sha256Hex(code);
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 1000 * 60 * 10).toISOString();

  await c.env.DB.prepare(
    `INSERT INTO phone_otps (id, user_id, phone_number, code_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(generateId(), user.id, normalized, codeHash, expiresAt, now)
    .run();

  const result = await sms.sendOtp(normalized, code);
  if (!result.sent) {
    return c.json({ error: 'Could not send SMS code right now. Please try again.' }, 502);
  }

  return c.json({
    otpSkipped: false,
    sent: true,
    phoneNumber: normalized,
    message: `Verification code sent to ${normalized}.`,
  });
});

authRoutes.post('/phone-otp/verify', requireAuth, async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    phoneNumber: z.string().trim(),
    code: z.string().trim().length(6, 'Enter the 6-digit code'),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid code' }, 400);
  }

  const normalized = normalizeUgPhone(parsed.data.phoneNumber);
  if (!normalized) {
    return c.json({ error: 'Invalid phone number' }, 400);
  }

  const codeHash = await sha256Hex(parsed.data.code);
  const now = new Date().toISOString();

  const row = await c.env.DB.prepare(
    `SELECT id FROM phone_otps
     WHERE user_id = ? AND phone_number = ? AND code_hash = ? AND verified_at IS NULL AND expires_at > ?
     ORDER BY created_at DESC LIMIT 1`
  )
    .bind(user.id, normalized, codeHash, now)
    .first<{ id: string }>();

  if (!row) {
    return c.json({ error: 'Incorrect or expired verification code.' }, 400);
  }

  await c.env.DB.prepare(`UPDATE phone_otps SET verified_at = ? WHERE id = ?`).bind(now, row.id).run();
  await c.env.DB.prepare(`UPDATE users SET phone_number = ?, updated_at = ? WHERE id = ?`)
    .bind(normalized, now, user.id)
    .run();
  if (user.role === 'provider') {
    await c.env.DB.prepare(`UPDATE provider_profiles SET phone_verified = 1 WHERE user_id = ?`)
      .bind(user.id)
      .run();
  }

  return c.json({ verified: true, phoneNumber: normalized });
});

authRoutes.delete('/account', requireAuth, async (c) => {
  const user = c.get('user')!;
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `UPDATE users SET status = 'removed', full_name = 'Deleted Account', email = NULL, phone_number = NULL, updated_at = ? WHERE id = ?`
  )
    .bind(now, user.id)
    .run();
  await c.env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(user.id).run();
  clearSessionCookie(c);

  return c.json({ deleted: true, message: 'Your account has been removed and active sessions ended.' });
});
