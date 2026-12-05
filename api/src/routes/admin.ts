import { Hono } from 'hono';
import { z } from 'zod';
import type { AppHonoEnv } from '../types.js';
import { generateId, signHmac } from '../lib/crypto.js';
import { createNotification } from '../lib/notifications.js';
import { getSessionSecret, requireRole } from '../lib/security.js';

export const adminRoutes = new Hono<AppHonoEnv>();

adminRoutes.use('*', requireRole('admin'));

async function writeAuditLog(
  c: { env: AppHonoEnv['Bindings'] },
  adminId: string,
  action: string,
  targetType: string,
  targetId: string,
  details?: string
) {
  await c.env.DB.prepare(
    `INSERT INTO audit_log (id, admin_id, action, target_type, target_id, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(generateId(), adminId, action, targetType, targetId, details || null, new Date().toISOString())
    .run();
}

async function evaluateProviderVerification(
  c: { env: AppHonoEnv['Bindings'] },
  providerId: string,
  adminId: string
): Promise<{ verified: boolean }> {
  const profile = await c.env.DB.prepare(
    `SELECT p.provider_type, p.agency_id, sc.requires_cpr, sc.requires_license
     FROM provider_profiles p
     JOIN service_categories sc ON sc.code = p.provider_type
     WHERE p.user_id = ?`
  )
    .bind(providerId)
    .first<{ provider_type: string; agency_id: string | null; requires_cpr: number; requires_license: number }>();

  if (!profile) return { verified: false };

  const docs = await c.env.DB.prepare(
    `SELECT document_type, verification_status FROM provider_documents WHERE provider_id = ?`
  )
    .bind(providerId)
    .all<{ document_type: string; verification_status: string }>();

  const approvedDocTypes = new Set(
    docs.results.filter((d) => d.verification_status === 'approved').map((d) => d.document_type)
  );

  const refs = await c.env.DB.prepare(
    `SELECT COUNT(*) AS count FROM provider_references WHERE provider_id = ? AND verification_status = 'approved'`
  )
    .bind(providerId)
    .first<{ count: number }>();

  const now = new Date().toISOString();

  // Grant granular badges automatically as checks pass
  if (approvedDocTypes.has('government_id') && approvedDocTypes.has('selfie')) {
    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO provider_badges (id, provider_id, badge_code, granted_by, granted_at)
       VALUES (?, ?, 'id_verified', ?, ?)`
    )
      .bind(generateId(), providerId, adminId, now)
      .run();
  }
  if ((refs?.count || 0) >= 2) {
    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO provider_badges (id, provider_id, badge_code, granted_by, granted_at)
       VALUES (?, ?, 'references_checked', ?, ?)`
    )
      .bind(generateId(), providerId, adminId, now)
      .run();
  }
  if (approvedDocTypes.has('cpr_cert')) {
    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO provider_badges (id, provider_id, badge_code, granted_by, granted_at)
       VALUES (?, ?, 'cpr_trained', ?, ?)`
    )
      .bind(generateId(), providerId, adminId, now)
      .run();
  }
  if (approvedDocTypes.has('professional_license')) {
    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO provider_badges (id, provider_id, badge_code, granted_by, granted_at)
       VALUES (?, ?, 'licensed_professional', ?, ?)`
    )
      .bind(generateId(), providerId, adminId, now)
      .run();
  }

  const hasId = approvedDocTypes.has('government_id');
  const hasSelfie = approvedDocTypes.has('selfie');
  const hasRefs = (refs?.count || 0) >= 2;
  const hasCpr = !profile.requires_cpr || approvedDocTypes.has('cpr_cert');
  const hasLicense = !profile.requires_license || approvedDocTypes.has('professional_license');

  const ready = hasId && hasSelfie && hasRefs && hasCpr && hasLicense;
  if (ready) {
    await c.env.DB.prepare(`UPDATE users SET is_verified = 1, updated_at = ? WHERE id = ?`).bind(now, providerId).run();
    await c.env.DB.prepare(
      `UPDATE provider_profiles SET verification_status = 'approved', updated_at = ? WHERE user_id = ?`
    )
      .bind(now, providerId)
      .run();

    if (profile.agency_id) {
      const ag = await c.env.DB.prepare(`SELECT verification_status FROM agencies WHERE id = ?`)
        .bind(profile.agency_id)
        .first<{ verification_status: string }>();
      if (ag?.verification_status === 'approved') {
        await c.env.DB.prepare(
          `INSERT OR IGNORE INTO provider_badges (id, provider_id, badge_code, granted_by, granted_at)
           VALUES (?, ?, 'agency_verified', ?, ?)`
        )
          .bind(generateId(), providerId, adminId, now)
          .run();
      }
    }
  }
  return { verified: ready };
}

adminRoutes.get('/dashboard', async (c) => {
  const roleCounts = await c.env.DB.prepare(
    `SELECT role, COUNT(*) AS count FROM users WHERE status != 'removed' GROUP BY role`
  ).all<{ role: string; count: number }>();

  const pendingProviders = await c.env.DB.prepare(
    `SELECT COUNT(*) AS count FROM provider_profiles p JOIN users u ON u.id = p.user_id
     WHERE u.status = 'active' AND p.verification_status IN ('pending', 'incomplete')`
  ).first<{ count: number }>();

  const pendingAgencies = await c.env.DB.prepare(
    `SELECT COUNT(*) AS count FROM agencies WHERE verification_status = 'pending'`
  ).first<{ count: number }>();

  const activeBookings = await c.env.DB.prepare(
    `SELECT COUNT(*) AS count FROM bookings WHERE status IN ('requested', 'accepted', 'awaiting_payment', 'confirmed', 'in_progress')`
  ).first<{ count: number }>();

  const openReports = await c.env.DB.prepare(
    `SELECT COUNT(*) AS count FROM reports WHERE status IN ('open', 'investigating')`
  ).first<{ count: number }>();

  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthRevenue = await c.env.DB.prepare(
    `SELECT COALESCE(SUM(platform_fee), 0) AS commission
     FROM bookings WHERE status = 'completed' AND substr(updated_at, 1, 7) = ?`
  )
    .bind(currentMonth)
    .first<{ commission: number }>();

  return c.json({
    roleCounts: roleCounts.results,
    pendingProviderVerifications: pendingProviders?.count || 0,
    pendingAgencyVerifications: pendingAgencies?.count || 0,
    activeBookings: activeBookings?.count || 0,
    openReports: openReports?.count || 0,
    revenueThisMonthUgx: monthRevenue?.commission || 0,
  });
});

adminRoutes.get('/verifications/providers', async (c) => {
  const providers = await c.env.DB.prepare(
    `SELECT u.id, u.full_name, u.email, u.phone_number, u.is_verified, u.status, u.created_at,
            p.provider_type, p.district, p.years_experience, p.verification_status, p.photo_key,
            sc.requires_cpr, sc.requires_license
     FROM users u
     JOIN provider_profiles p ON p.user_id = u.id
     LEFT JOIN service_categories sc ON sc.code = p.provider_type
     WHERE u.role = 'provider' AND u.status != 'removed'
     ORDER BY CASE p.verification_status WHEN 'pending' THEN 0 WHEN 'incomplete' THEN 1 ELSE 2 END, u.created_at DESC`
  ).all<Record<string, unknown>>();

  const docs = await c.env.DB.prepare(`SELECT * FROM provider_documents ORDER BY created_at DESC`).all<{ provider_id: string } & Record<string, unknown>>();
  const refs = await c.env.DB.prepare(`SELECT * FROM provider_references ORDER BY created_at DESC`).all<{ provider_id: string } & Record<string, unknown>>();
  const badges = await c.env.DB.prepare(`SELECT provider_id, badge_code FROM provider_badges`).all<{ provider_id: string; badge_code: string }>();

  const result = providers.results.map((p) => ({
    ...p,
    photo_url: p.photo_key ? `/api/files/public/${p.photo_key}` : null,
    documents: docs.results.filter((d) => d.provider_id === p.id),
    references: refs.results.filter((r) => r.provider_id === p.id),
    badges: badges.results.filter((b) => b.provider_id === p.id).map((b) => b.badge_code),
  }));

  return c.json({ providers: result });
});

adminRoutes.get('/files/signed-url/:docId', async (c) => {
  const docId = c.req.param('docId');
  const scope = c.req.query('scope') === 'agency' ? 'agency' : 'provider';
  const exp = Date.now() + 1000 * 60 * 5;
  const sig = await signHmac(getSessionSecret(c.env), `${scope}:${docId}:${exp}`);
  return c.json({ url: `/api/files/private/${docId}?scope=${scope}&exp=${exp}&sig=${sig}` });
});

adminRoutes.post('/verifications/providers/:providerId/document/:docId', async (c) => {
  const admin = c.get('user')!;
  const providerId = c.req.param('providerId');
  const docId = c.req.param('docId');
  const raw = await c.req.json().catch(() => null);
  const schema = z.object({
    decision: z.enum(['approved', 'rejected']),
    reason: z.string().trim().max(500).optional().default(''),
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Invalid decision' }, 400);
  if (parsed.data.decision === 'rejected' && !parsed.data.reason) {
    return c.json({ error: 'Provide a reason when rejecting a document.' }, 400);
  }

  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE provider_documents SET verification_status = ?, rejection_reason = ?, verified_by = ?, verified_at = ?
     WHERE id = ? AND provider_id = ?`
  )
    .bind(parsed.data.decision, parsed.data.reason || null, admin.id, now, docId, providerId)
    .run();

  await writeAuditLog(c, admin.id, `doc_${parsed.data.decision}`, 'provider_document', docId, parsed.data.reason);

  const evalRes = await evaluateProviderVerification(c, providerId, admin.id);

  await createNotification(c.env, {
    userId: providerId,
    title: parsed.data.decision === 'approved' ? 'Document approved' : 'Document needs attention',
    body:
      parsed.data.decision === 'approved'
        ? evalRes.verified
          ? 'Your document was approved and your profile is now verified to receive bookings!'
          : 'Your verification document was approved.'
        : `A verification document was rejected: ${parsed.data.reason}`,
    link: '/provider',
  });

  return c.json({ ok: true, providerVerified: evalRes.verified });
});

adminRoutes.post('/verifications/providers/:providerId/reference/:refId', async (c) => {
  const admin = c.get('user')!;
  const providerId = c.req.param('providerId');
  const refId = c.req.param('refId');
  const raw = await c.req.json().catch(() => null);
  const schema = z.object({
    decision: z.enum(['approved', 'rejected']),
    notes: z.string().trim().max(500).optional().default(''),
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Invalid decision' }, 400);

  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE provider_references SET verification_status = ?, notes = ?, verified_by = ?, verified_at = ?
     WHERE id = ? AND provider_id = ?`
  )
    .bind(parsed.data.decision, parsed.data.notes || null, admin.id, now, refId, providerId)
    .run();

  await writeAuditLog(c, admin.id, `ref_${parsed.data.decision}`, 'provider_reference', refId, parsed.data.notes);
  const evalRes = await evaluateProviderVerification(c, providerId, admin.id);

  return c.json({ ok: true, providerVerified: evalRes.verified });
});

adminRoutes.post('/verifications/providers/:providerId/status', async (c) => {
  const admin = c.get('user')!;
  const providerId = c.req.param('providerId');
  const raw = await c.req.json().catch(() => null);
  const schema = z.object({
    decision: z.enum(['approved', 'rejected']),
    reason: z.string().trim().max(500).optional().default(''),
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Invalid status decision' }, 400);

  const now = new Date().toISOString();
  if (parsed.data.decision === 'approved') {
    const profile = await c.env.DB.prepare(
      `SELECT p.provider_type, sc.requires_cpr, sc.requires_license
       FROM provider_profiles p JOIN service_categories sc ON sc.code = p.provider_type
       WHERE p.user_id = ?`
    )
      .bind(providerId)
      .first<{ requires_cpr: number; requires_license: number }>();

    const docs = await c.env.DB.prepare(
      `SELECT document_type FROM provider_documents WHERE provider_id = ? AND verification_status = 'approved'`
    )
      .bind(providerId)
      .all<{ document_type: string }>();
    const docSet = new Set(docs.results.map((d) => d.document_type));
    const refs = await c.env.DB.prepare(
      `SELECT COUNT(*) AS count FROM provider_references WHERE provider_id = ? AND verification_status = 'approved'`
    )
      .bind(providerId)
      .first<{ count: number }>();

    if (!docSet.has('government_id') || !docSet.has('selfie') || (refs?.count || 0) < 2) {
      return c.json({ error: 'Approve Government ID, Selfie, and 2 References before verifying this provider.' }, 400);
    }
    if (profile?.requires_cpr && !docSet.has('cpr_cert')) {
      return c.json({ error: 'This provider category requires an approved CPR / First Aid certificate.' }, 400);
    }
    if (profile?.requires_license && !docSet.has('professional_license')) {
      return c.json({ error: 'Nurses and midwives require an approved professional license.' }, 400);
    }

    await c.env.DB.prepare(`UPDATE users SET is_verified = 1, updated_at = ? WHERE id = ?`).bind(now, providerId).run();
    await c.env.DB.prepare(`UPDATE provider_profiles SET verification_status = 'approved', updated_at = ? WHERE user_id = ?`)
      .bind(now, providerId)
      .run();
  } else {
    await c.env.DB.prepare(`UPDATE users SET is_verified = 0, updated_at = ? WHERE id = ?`).bind(now, providerId).run();
    await c.env.DB.prepare(`UPDATE provider_profiles SET verification_status = 'rejected', updated_at = ? WHERE user_id = ?`)
      .bind(now, providerId)
      .run();
  }

  await writeAuditLog(c, admin.id, `provider_verify_${parsed.data.decision}`, 'user', providerId, parsed.data.reason);
  return c.json({ ok: true });
});

adminRoutes.post('/verifications/providers/:providerId/badge', async (c) => {
  const admin = c.get('user')!;
  const providerId = c.req.param('providerId');
  const raw = await c.req.json().catch(() => null);
  const schema = z.object({
    badgeCode: z.enum(['id_verified', 'references_checked', 'cpr_trained', 'licensed_professional', 'agency_verified', 'top_rated']),
    grant: z.boolean(),
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Invalid badge request' }, 400);

  if (parsed.data.grant) {
    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO provider_badges (id, provider_id, badge_code, granted_by, granted_at)
       VALUES (?, ?, ?, ?, ?)`
    )
      .bind(generateId(), providerId, parsed.data.badgeCode, admin.id, new Date().toISOString())
      .run();
  } else {
    await c.env.DB.prepare(`DELETE FROM provider_badges WHERE provider_id = ? AND badge_code = ?`)
      .bind(providerId, parsed.data.badgeCode)
      .run();
  }

  await writeAuditLog(c, admin.id, parsed.data.grant ? 'grant_badge' : 'revoke_badge', 'provider', providerId, parsed.data.badgeCode);
  return c.json({ ok: true });
});

adminRoutes.get('/verifications/agencies', async (c) => {
  const agencies = await c.env.DB.prepare(
    `SELECT a.*, u.full_name AS owner_name, u.email AS owner_email
     FROM agencies a JOIN users u ON u.id = a.owner_user_id
     ORDER BY CASE a.verification_status WHEN 'pending' THEN 0 ELSE 1 END, a.created_at DESC`
  ).all<Record<string, unknown>>();
  const docs = await c.env.DB.prepare(`SELECT * FROM agency_documents ORDER BY created_at DESC`).all<{ agency_id: string } & Record<string, unknown>>();
  return c.json({
    agencies: agencies.results.map((a) => ({
      ...a,
      documents: docs.results.filter((d) => d.agency_id === a.id),
    })),
  });
});

adminRoutes.post('/verifications/agencies/:agencyId/verify', async (c) => {
  const admin = c.get('user')!;
  const agencyId = c.req.param('agencyId');
  const raw = await c.req.json().catch(() => null);
  const schema = z.object({
    decision: z.enum(['approved', 'rejected']),
    reason: z.string().trim().max(500).optional().default(''),
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Invalid decision' }, 400);

  const now = new Date().toISOString();
  const agency = await c.env.DB.prepare(`SELECT id, owner_user_id, name FROM agencies WHERE id = ?`)
    .bind(agencyId)
    .first<{ id: string; owner_user_id: string; name: string }>();
  if (!agency) return c.json({ error: 'Agency not found' }, 404);

  await c.env.DB.prepare(
    `UPDATE agencies SET verification_status = ?, rejection_reason = ?, verified_by = ?, verified_at = ?, updated_at = ?
     WHERE id = ?`
  )
    .bind(parsed.data.decision, parsed.data.reason || null, admin.id, now, now, agencyId)
    .run();

  if (parsed.data.decision === 'approved') {
    await c.env.DB.prepare(`UPDATE users SET is_verified = 1, updated_at = ? WHERE id = ?`)
      .bind(now, agency.owner_user_id)
      .run();
    const staff = await c.env.DB.prepare(
      `SELECT provider_user_id FROM agency_staff WHERE agency_id = ? AND provider_user_id IS NOT NULL`
    )
      .bind(agencyId)
      .all<{ provider_user_id: string }>();
    for (const s of staff.results) {
      await c.env.DB.prepare(
        `INSERT OR IGNORE INTO provider_badges (id, provider_id, badge_code, granted_by, granted_at)
         VALUES (?, ?, 'agency_verified', ?, ?)`
      )
        .bind(generateId(), s.provider_user_id, admin.id, now)
        .run();
    }
  }

  await writeAuditLog(c, admin.id, `agency_${parsed.data.decision}`, 'agency', agencyId, parsed.data.reason);
  await createNotification(c.env, {
    userId: agency.owner_user_id,
    title: parsed.data.decision === 'approved' ? 'Agency verified' : 'Agency verification update',
    body:
      parsed.data.decision === 'approved'
        ? `${agency.name} is now verified on MamaCare Uganda.`
        : `Agency verification was rejected: ${parsed.data.reason}`,
    link: '/agency',
  });

  return c.json({ ok: true });
});

adminRoutes.get('/bookings', async (c) => {
  const status = c.req.query('status') || '';
  let query = `
    SELECT b.*, s.title AS service_title, fam.full_name AS family_name, prov.full_name AS provider_name,
           (SELECT p.status FROM payments p WHERE p.booking_id = b.id ORDER BY p.created_at DESC LIMIT 1) AS payment_status,
           (SELECT p.transaction_reference FROM payments p WHERE p.booking_id = b.id ORDER BY p.created_at DESC LIMIT 1) AS payment_ref
    FROM bookings b
    JOIN services s ON s.id = b.service_id
    JOIN users fam ON fam.id = b.family_id
    JOIN users prov ON prov.id = b.provider_id
  `;
  const params: unknown[] = [];
  if (status) {
    query += ` WHERE b.status = ?`;
    params.push(status);
  }
  query += ` ORDER BY b.created_at DESC LIMIT 100`;

  const rows = await c.env.DB.prepare(query).bind(...params).all();
  return c.json({ bookings: rows.results });
});

adminRoutes.post('/bookings/:bookingId/manual-payment', async (c) => {
  const admin = c.get('user')!;
  const bookingId = c.req.param('bookingId');
  const raw = await c.req.json().catch(() => null);
  const schema = z.object({
    referenceNumber: z.string().trim().min(3, 'Reference number is required').max(100),
    amountUgx: z.coerce.number().int().min(1000).optional(),
    method: z.enum(['mtn_momo', 'airtel_money', 'manual_admin']).default('manual_admin'),
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message || 'Invalid payment record' }, 400);

  const booking = await c.env.DB.prepare(
    `SELECT id, family_id, provider_id, total_amount, status FROM bookings WHERE id = ?`
  )
    .bind(bookingId)
    .first<{ id: string; family_id: string; provider_id: string; total_amount: number; status: string }>();
  if (!booking) return c.json({ error: 'Booking not found' }, 404);

  const now = new Date().toISOString();
  const amount = parsed.data.amountUgx || booking.total_amount;
  const paymentId = generateId();

  await c.env.DB.prepare(
    `INSERT INTO payments (
       id, booking_id, payer_user_id, payment_type, method, amount_ugx,
       status, transaction_reference, recorded_by, created_at, updated_at
     ) VALUES (?, ?, ?, 'booking', ?, ?, 'confirmed', ?, ?, ?, ?)`
  )
    .bind(paymentId, booking.id, booking.family_id, parsed.data.method, amount, parsed.data.referenceNumber, admin.id, now, now)
    .run();

  if (['requested', 'accepted', 'awaiting_payment'].includes(booking.status)) {
    await c.env.DB.prepare(`UPDATE bookings SET status = 'confirmed', updated_at = ? WHERE id = ?`)
      .bind(now, booking.id)
      .run();
    await c.env.DB.prepare(
      `INSERT INTO booking_status_history (id, booking_id, from_status, to_status, changed_by, note, created_at)
       VALUES (?, ?, ?, 'confirmed', ?, ?, ?)`
    )
      .bind(generateId(), booking.id, booking.status, admin.id, `Manual payment recorded (${parsed.data.referenceNumber})`, now)
      .run();
  }

  await writeAuditLog(c, admin.id, 'manual_payment_recorded', 'booking', bookingId, parsed.data.referenceNumber);
  await createNotification(c.env, {
    userId: booking.family_id,
    title: 'Payment recorded & booking confirmed',
    body: `Admin recorded payment ${parsed.data.referenceNumber}. Your booking is confirmed.`,
    link: `/bookings/${booking.id}`,
  });
  await createNotification(c.env, {
    userId: booking.provider_id,
    title: 'Booking confirmed',
    body: `Payment (${parsed.data.referenceNumber}) confirmed for booking #${booking.id.slice(0, 8)}.`,
    link: `/bookings/${booking.id}`,
  });

  return c.json({ ok: true, paymentId });
});

adminRoutes.post('/bookings/:bookingId/refund', async (c) => {
  const admin = c.get('user')!;
  const bookingId = c.req.param('bookingId');
  const raw = await c.req.json().catch(() => null);
  const reason = String(raw?.reason || 'Refund processed by admin').slice(0, 300);

  const booking = await c.env.DB.prepare(`SELECT id, status, family_id, total_amount FROM bookings WHERE id = ?`)
    .bind(bookingId)
    .first<{ id: string; status: string; family_id: string; total_amount: number }>();
  if (!booking) return c.json({ error: 'Booking not found' }, 404);

  const now = new Date().toISOString();
  await c.env.DB.prepare(`UPDATE bookings SET status = 'refunded', updated_at = ? WHERE id = ?`).bind(now, bookingId).run();
  await c.env.DB.prepare(`UPDATE payments SET status = 'refunded', updated_at = ? WHERE booking_id = ? AND status = 'confirmed'`)
    .bind(now, bookingId)
    .run();
  await c.env.DB.prepare(
    `INSERT INTO booking_status_history (id, booking_id, from_status, to_status, changed_by, note, created_at)
     VALUES (?, ?, ?, 'refunded', ?, ?, ?)`
  )
    .bind(generateId(), bookingId, booking.status, admin.id, reason, now)
    .run();

  await writeAuditLog(c, admin.id, 'booking_refunded', 'booking', bookingId, reason);
  await createNotification(c.env, {
    userId: booking.family_id,
    title: 'Booking refunded',
    body: `Your booking #${bookingId.slice(0, 8)} was marked refunded. ${reason}`,
    link: `/bookings/${bookingId}`,
  });
  return c.json({ ok: true });
});

adminRoutes.get('/reports', async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT r.*, rep.full_name AS reporter_name, tgt.full_name AS target_name, tgt.status AS target_status
     FROM reports r
     JOIN users rep ON rep.id = r.reporter_id
     LEFT JOIN users tgt ON tgt.id = r.target_user_id
     ORDER BY r.is_emergency DESC, CASE r.status WHEN 'open' THEN 0 WHEN 'investigating' THEN 1 ELSE 2 END, r.created_at DESC`
  ).all();
  return c.json({ reports: rows.results });
});

adminRoutes.patch('/reports/:reportId', async (c) => {
  const admin = c.get('user')!;
  const reportId = c.req.param('reportId');
  const raw = await c.req.json().catch(() => null);
  const schema = z.object({
    status: z.enum(['open', 'investigating', 'resolved']),
    adminNotes: z.string().trim().max(1500).optional().default(''),
    suspendTarget: z.boolean().optional().default(false),
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Invalid report update' }, 400);

  const report = await c.env.DB.prepare(`SELECT id, target_user_id FROM reports WHERE id = ?`)
    .bind(reportId)
    .first<{ id: string; target_user_id: string | null }>();
  if (!report) return c.json({ error: 'Report not found' }, 404);

  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE reports SET status = ?, admin_notes = ?, resolved_by = ?, resolved_at = ?, updated_at = ? WHERE id = ?`
  )
    .bind(
      parsed.data.status,
      parsed.data.adminNotes || null,
      parsed.data.status === 'resolved' ? admin.id : null,
      parsed.data.status === 'resolved' ? now : null,
      now,
      reportId
    )
    .run();

  if (parsed.data.suspendTarget && report.target_user_id) {
    await c.env.DB.prepare(`UPDATE users SET status = 'suspended', updated_at = ? WHERE id = ?`)
      .bind(now, report.target_user_id)
      .run();
    await c.env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(report.target_user_id).run();
    await writeAuditLog(c, admin.id, 'suspend_from_report', 'user', report.target_user_id, parsed.data.adminNotes);
  }

  await writeAuditLog(c, admin.id, `report_${parsed.data.status}`, 'report', reportId, parsed.data.adminNotes);
  return c.json({ ok: true });
});

adminRoutes.get('/users', async (c) => {
  const q = c.req.query('q')?.trim().toLowerCase() || '';
  const rows = await c.env.DB.prepare(
    `SELECT id, full_name, email, phone_number, role, is_verified, status, created_at
     FROM users ORDER BY created_at DESC LIMIT 200`
  ).all<{
    id: string;
    full_name: string;
    email: string | null;
    phone_number: string | null;
    role: string;
    is_verified: number;
    status: string;
    created_at: string;
  }>();

  const filtered = q
    ? rows.results.filter((u) =>
        `${u.full_name} ${u.email || ''} ${u.phone_number || ''} ${u.role}`.toLowerCase().includes(q)
      )
    : rows.results;

  return c.json({ users: filtered });
});

adminRoutes.patch('/users/:userId', async (c) => {
  const admin = c.get('user')!;
  const targetId = c.req.param('userId');
  const raw = await c.req.json().catch(() => null);
  const schema = z.object({
    action: z.enum(['suspend', 'reactivate', 'remove', 'promote_admin']),
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Invalid user action' }, 400);

  if (targetId === admin.id && parsed.data.action !== 'reactivate') {
    return c.json({ error: 'You cannot suspend or remove your own admin account.' }, 400);
  }

  const now = new Date().toISOString();
  if (parsed.data.action === 'suspend') {
    await c.env.DB.prepare(`UPDATE users SET status = 'suspended', updated_at = ? WHERE id = ?`).bind(now, targetId).run();
    await c.env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(targetId).run();
  } else if (parsed.data.action === 'reactivate') {
    await c.env.DB.prepare(`UPDATE users SET status = 'active', updated_at = ? WHERE id = ?`).bind(now, targetId).run();
  } else if (parsed.data.action === 'remove') {
    await c.env.DB.prepare(`UPDATE users SET status = 'removed', updated_at = ? WHERE id = ?`).bind(now, targetId).run();
    await c.env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(targetId).run();
  } else if (parsed.data.action === 'promote_admin') {
    await c.env.DB.prepare(`UPDATE users SET role = 'admin', is_verified = 1, updated_at = ? WHERE id = ?`).bind(now, targetId).run();
  }

  await writeAuditLog(c, admin.id, `user_${parsed.data.action}`, 'user', targetId);
  return c.json({ ok: true });
});

adminRoutes.get('/revenue', async (c) => {
  const commissionByMonth = await c.env.DB.prepare(
    `SELECT substr(updated_at, 1, 7) AS month,
            COALESCE(SUM(platform_fee), 0) AS commission_ugx,
            COALESCE(SUM(total_amount), 0) AS gross_ugx,
            COUNT(*) AS completed_bookings
     FROM bookings
     WHERE status = 'completed'
     GROUP BY substr(updated_at, 1, 7)
     ORDER BY month DESC`
  ).all();

  const otherFeesByMonth = await c.env.DB.prepare(
    `SELECT substr(created_at, 1, 7) AS month,
            COALESCE(SUM(CASE WHEN payment_type = 'verification_fee' THEN amount_ugx ELSE 0 END), 0) AS verification_fees_ugx,
            COALESCE(SUM(CASE WHEN payment_type = 'subscription' THEN amount_ugx ELSE 0 END), 0) AS subscriptions_ugx
     FROM payments
     WHERE status = 'confirmed'
     GROUP BY substr(created_at, 1, 7)
     ORDER BY month DESC`
  ).all();

  return c.json({
    commissionByMonth: commissionByMonth.results,
    otherFeesByMonth: otherFeesByMonth.results,
  });
});

adminRoutes.get('/settings', async (c) => {
  const rows = await c.env.DB.prepare(`SELECT key, value FROM platform_settings`).all<{ key: string; value: string }>();
  const map: Record<string, string> = {};
  for (const r of rows.results) map[r.key] = r.value;
  return c.json({
    commissionRatePercent: Number(map.commission_rate_percent || '15'),
    verificationFeeUgx: Number(map.verification_fee_ugx || '30000'),
    verificationFeeEnabled: map.verification_fee_enabled === '1',
  });
});

adminRoutes.patch('/settings', async (c) => {
  const admin = c.get('user')!;
  const raw = await c.req.json().catch(() => null);
  const schema = z.object({
    commissionRatePercent: z.coerce.number().int().min(0).max(40),
    verificationFeeUgx: z.coerce.number().int().min(0).max(1000000),
    verificationFeeEnabled: z.boolean(),
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Invalid settings' }, 400);

  const now = new Date().toISOString();
  const pairs: [string, string][] = [
    ['commission_rate_percent', String(parsed.data.commissionRatePercent)],
    ['verification_fee_ugx', String(parsed.data.verificationFeeUgx)],
    ['verification_fee_enabled', parsed.data.verificationFeeEnabled ? '1' : '0'],
  ];
  for (const [k, v] of pairs) {
    await c.env.DB.prepare(
      `INSERT INTO platform_settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
      .bind(k, v, now)
      .run();
  }

  await writeAuditLog(c, admin.id, 'update_platform_settings', 'platform_settings', 'global', JSON.stringify(parsed.data));
  return c.json({ ok: true });
});

adminRoutes.get('/audit-log', async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT a.*, u.full_name AS admin_name
     FROM audit_log a
     JOIN users u ON u.id = a.admin_id
     ORDER BY a.created_at DESC LIMIT 100`
  ).all();
  return c.json({ logs: rows.results });
});
