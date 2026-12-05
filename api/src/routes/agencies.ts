import { Hono } from 'hono';
import { z } from 'zod';
import type { AppHonoEnv } from '../types.js';
import { generateId, hashPassword, randomToken, signHmac } from '../lib/crypto.js';
import { normalizeUgPhone } from '../lib/phone.js';
import { getSessionSecret, requireRole } from '../lib/security.js';
import { notifyAllAdmins } from '../lib/notifications.js';
import { validateUploadFile } from './files.js';

export const agencyRoutes = new Hono<AppHonoEnv>();

agencyRoutes.use('*', requireRole('agency'));

agencyRoutes.get('/me', async (c) => {
  const user = c.get('user')!;
  const agency = await c.env.DB.prepare(`SELECT * FROM agencies WHERE owner_user_id = ?`)
    .bind(user.id)
    .first<{ id: string } & Record<string, unknown>>();

  if (!agency) {
    return c.json({ agency: null, documents: [], staff: [], bookings: [] });
  }

  const documents = await c.env.DB.prepare(
    `SELECT * FROM agency_documents WHERE agency_id = ? ORDER BY created_at DESC`
  )
    .bind(agency.id)
    .all();

  const staff = await c.env.DB.prepare(
    `SELECT s.*, u.full_name AS linked_name, u.is_verified AS provider_verified,
            p.provider_type, p.verification_status AS provider_verification_status, p.average_rating, p.review_count
     FROM agency_staff s
     LEFT JOIN users u ON u.id = s.provider_user_id
     LEFT JOIN provider_profiles p ON p.user_id = s.provider_user_id
     WHERE s.agency_id = ? AND s.status != 'removed'
     ORDER BY s.added_at DESC`
  )
    .bind(agency.id)
    .all();

  const bookings = await c.env.DB.prepare(
    `SELECT b.*, fam.full_name AS family_name, prov.full_name AS provider_name
     FROM bookings b
     JOIN users fam ON fam.id = b.family_id
     JOIN users prov ON prov.id = b.provider_id
     JOIN agency_staff ast ON ast.provider_user_id = b.provider_id AND ast.agency_id = ?
     ORDER BY b.created_at DESC
     LIMIT 50`
  )
    .bind(agency.id)
    .all<{
      total_amount: number;
      platform_fee: number;
      provider_earnings: number;
      status: string;
    } & Record<string, unknown>>();

  let completedRevenue = 0;
  for (const b of bookings.results) {
    if (b.status === 'completed') completedRevenue += b.provider_earnings;
  }

  return c.json({
    agency,
    documents: documents.results,
    staff: staff.results,
    bookings: bookings.results,
    analytics: {
      staffCount: staff.results.length,
      bookingCount: bookings.results.length,
      completedRevenue,
    },
  });
});

agencyRoutes.put('/profile', async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    name: z.string().trim().min(2).max(150),
    registrationNumber: z.string().trim().min(2).max(80),
    district: z.enum(['Kampala', 'Wakiso', 'Mukono']),
    address: z.string().trim().min(3).max(250),
    contactPerson: z.string().trim().min(2).max(120),
    contactPhone: z.string().trim().min(9),
    description: z.string().trim().max(1000).optional().default(''),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid agency details' }, 400);
  }
  const phone = normalizeUgPhone(parsed.data.contactPhone);
  if (!phone) {
    return c.json({ error: 'Enter a valid Ugandan contact phone number.' }, 400);
  }

  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE agencies SET
       name = ?, registration_number = ?, district = ?, address = ?,
       contact_person = ?, contact_phone = ?, description = ?, updated_at = ?
     WHERE owner_user_id = ?`
  )
    .bind(
      parsed.data.name,
      parsed.data.registrationNumber,
      parsed.data.district,
      parsed.data.address,
      parsed.data.contactPerson,
      phone,
      parsed.data.description,
      now,
      user.id
    )
    .run();

  await notifyAllAdmins(c.env, {
    title: 'Agency verification update',
    body: `${parsed.data.name} updated its agency verification profile.`,
    link: '/admin?tab=agencies',
  });

  return c.json({ ok: true, message: 'Agency profile updated.' });
});

agencyRoutes.post('/documents', async (c) => {
  const user = c.get('user')!;
  const agency = await c.env.DB.prepare(`SELECT id FROM agencies WHERE owner_user_id = ?`)
    .bind(user.id)
    .first<{ id: string }>();
  if (!agency) return c.json({ error: 'Agency not found' }, 404);

  const form = await c.req.formData().catch(() => null);
  const file = form?.get('file');
  const documentType = String(form?.get('documentType') || 'registration_certificate');
  if (!(file instanceof File)) {
    return c.json({ error: 'Select a PDF, JPG, or PNG document.' }, 400);
  }
  const check = validateUploadFile(file, ['application/pdf', 'image/jpeg', 'image/png']);
  if (!check.ok) return c.json({ error: check.error }, 400);

  const docId = generateId();
  const ext = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : 'jpg';
  const key = `agency-docs/${agency.id}/${documentType}-${docId}.${ext}`;
  await c.env.PRIVATE_BUCKET.put(key, await file.arrayBuffer(), { contentType: file.type });

  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO agency_documents (id, agency_id, document_type, file_key, file_name, mime_type, file_size, verification_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  )
    .bind(docId, agency.id, documentType, key, file.name.slice(0, 120), file.type, file.size, now)
    .run();

  return c.json({ id: docId, file_name: file.name, verification_status: 'pending' }, 201);
});

agencyRoutes.get('/documents/:docId/signed-url', async (c) => {
  const user = c.get('user')!;
  const docId = c.req.param('docId');
  const owned = await c.env.DB.prepare(
    `SELECT ad.id FROM agency_documents ad
     JOIN agencies a ON a.id = ad.agency_id
     WHERE ad.id = ? AND a.owner_user_id = ?`
  )
    .bind(docId, user.id)
    .first();
  if (!owned) return c.json({ error: 'Document not found' }, 404);
  const exp = Date.now() + 1000 * 60 * 5;
  const sig = await signHmac(getSessionSecret(c.env), `agency:${docId}:${exp}`);
  return c.json({ url: `/api/files/private/${docId}?scope=agency&exp=${exp}&sig=${sig}` });
});

agencyRoutes.post('/staff', async (c) => {
  const user = c.get('user')!;
  const agency = await c.env.DB.prepare(`SELECT id, district, verification_status FROM agencies WHERE owner_user_id = ?`)
    .bind(user.id)
    .first<{ id: string; district: string; verification_status: string }>();
  if (!agency) return c.json({ error: 'Agency not found' }, 404);

  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().optional().or(z.literal('')),
    phoneNumber: z.string().trim().min(9),
    providerType: z.enum(['nanny', 'newborn_specialist', 'postpartum_doula', 'night_nurse', 'mothers_helper', 'emergency_cover']),
    temporaryPassword: z.string().min(8).max(128).optional().or(z.literal('')),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid staff details' }, 400);
  }

  const phone = normalizeUgPhone(parsed.data.phoneNumber);
  if (!phone) return c.json({ error: 'Enter a valid Ugandan phone number.' }, 400);
  const email = parsed.data.email ? parsed.data.email.toLowerCase() : null;
  const now = new Date().toISOString();

  // Check if provider already exists
  const existingUser = await c.env.DB.prepare(
    `SELECT id, role FROM users WHERE (? IS NOT NULL AND lower(email) = ?) OR phone_number = ? LIMIT 1`
  )
    .bind(email, email, phone)
    .first<{ id: string; role: string }>();

  let providerUserId: string | null = null;
  if (existingUser) {
    if (existingUser.role !== 'provider') {
      return c.json({ error: 'That email/phone belongs to a non-provider account.' }, 409);
    }
    providerUserId = existingUser.id;
    await c.env.DB.prepare(`UPDATE provider_profiles SET agency_id = ?, updated_at = ? WHERE user_id = ?`)
      .bind(agency.id, now, providerUserId)
      .run();
  } else {
    providerUserId = generateId();
    const passwordToSet = parsed.data.temporaryPassword || randomToken(12);
    const passwordHash = await hashPassword(passwordToSet);
    await c.env.DB.prepare(
      `INSERT INTO users (id, full_name, email, phone_number, password_hash, role, is_verified, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'provider', 0, 'active', ?, ?)`
    )
      .bind(providerUserId, parsed.data.fullName, email, phone, passwordHash, now, now)
      .run();

    await c.env.DB.prepare(
      `INSERT INTO provider_profiles (user_id, provider_type, district, languages, verification_status, agency_id, updated_at)
       VALUES (?, ?, ?, 'English', 'incomplete', ?, ?)`
    )
      .bind(providerUserId, parsed.data.providerType, agency.district || 'Kampala', agency.id, now)
      .run();
  }

  if (agency.verification_status === 'approved') {
    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO provider_badges (id, provider_id, badge_code, granted_by, granted_at)
       VALUES (?, ?, 'agency_verified', ?, ?)`
    )
      .bind(generateId(), providerUserId, user.id, now)
      .run();
  }

  const staffId = generateId();
  await c.env.DB.prepare(
    `INSERT INTO agency_staff (id, agency_id, provider_user_id, invited_email, invited_name, invited_phone, role_title, status, added_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`
  )
    .bind(staffId, agency.id, providerUserId, email, parsed.data.fullName, phone, parsed.data.providerType, now)
    .run();

  return c.json({
    id: staffId,
    providerUserId,
    message: 'Staff caregiver added. They must complete ID and document verification before receiving bookings.',
  }, 201);
});
