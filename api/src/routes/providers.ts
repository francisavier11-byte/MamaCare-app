import { Hono } from 'hono';
import { z } from 'zod';
import type { AppHonoEnv } from '../types.js';
import { generateId, signHmac } from '../lib/crypto.js';
import { scoreProviderMatch } from '../lib/matching.js';
import { normalizeUgPhone } from '../lib/phone.js';
import { getSessionSecret, requireRole } from '../lib/security.js';
import { notifyAllAdmins } from '../lib/notifications.js';
import { validateUploadFile } from './files.js';

export const providerPublicRoutes = new Hono<AppHonoEnv>();
export const providerPortalRoutes = new Hono<AppHonoEnv>();

// Public provider search — strictly verified & active providers only
providerPublicRoutes.get('/', async (c) => {
  const serviceType = c.req.query('serviceType')?.trim() || undefined;
  const district = c.req.query('district')?.trim() || undefined;
  const area = c.req.query('area')?.trim() || undefined;
  const date = c.req.query('date')?.trim() || undefined;
  const budgetMax = Number(c.req.query('budgetMax') || '0') || undefined;
  const language = c.req.query('language')?.trim() || undefined;
  const babyAge = c.req.query('babyAge')?.trim() || undefined;
  const capability = c.req.query('capability') as 'overnight' | 'live_in' | 'emergency' | undefined;
  const badge = c.req.query('badge')?.trim() || undefined;
  const minRating = Number(c.req.query('minRating') || '0') || 0;
  const sort = c.req.query('sort') || 'best_match';
  const q = c.req.query('q')?.trim().toLowerCase() || '';

  const rows = await c.env.DB.prepare(
    `SELECT u.id AS user_id, u.full_name, p.provider_type, p.bio, p.years_experience,
            p.languages, p.district, p.service_areas, p.photo_key,
            p.hourly_rate_ugx, p.daily_rate_ugx, p.overnight_rate_ugx, p.live_in_rate_ugx,
            p.baby_ages_served, p.overnight_capable, p.live_in_capable, p.emergency_capable,
            p.average_rating, p.review_count, p.completed_bookings_count, p.agency_id,
            a.name AS agency_name
     FROM users u
     JOIN provider_profiles p ON p.user_id = u.id
     LEFT JOIN agencies a ON a.id = p.agency_id AND a.verification_status = 'approved'
     WHERE u.role = 'provider' AND u.is_verified = 1 AND u.status = 'active' AND p.verification_status = 'approved'`
  ).all<{
    user_id: string;
    full_name: string;
    provider_type: string;
    bio: string | null;
    years_experience: number;
    languages: string;
    district: string;
    service_areas: string;
    photo_key: string | null;
    hourly_rate_ugx: number;
    daily_rate_ugx: number;
    overnight_rate_ugx: number;
    live_in_rate_ugx: number;
    baby_ages_served: string;
    overnight_capable: number;
    live_in_capable: number;
    emergency_capable: number;
    average_rating: number;
    review_count: number;
    completed_bookings_count: number;
    agency_id: string | null;
    agency_name: string | null;
  }>();

  if (rows.results.length === 0) {
    return c.json({ providers: [] });
  }

  const badgesRows = await c.env.DB.prepare(
    `SELECT pb.provider_id, pb.badge_code, bt.name, bt.description
     FROM provider_badges pb
     JOIN badge_types bt ON bt.code = pb.badge_code`
  ).all<{ provider_id: string; badge_code: string; name: string; description: string }>();

  const servicesRows = await c.env.DB.prepare(
    `SELECT id, provider_id, category_code, title, rate_ugx, rate_unit
     FROM services WHERE is_active = 1`
  ).all<{
    id: string;
    provider_id: string;
    category_code: string;
    title: string;
    rate_ugx: number;
    rate_unit: string;
  }>();

  let availSet = new Set<string>();
  if (date) {
    const availRows = await c.env.DB.prepare(
      `SELECT DISTINCT provider_id FROM availability_slots WHERE slot_date = ? AND is_booked = 0`
    )
      .bind(date)
      .all<{ provider_id: string }>();
    availSet = new Set(availRows.results.map((r) => r.provider_id));
  }

  const badgesByProvider = new Map<string, { code: string; name: string; description: string }[]>();
  for (const b of badgesRows.results) {
    const list = badgesByProvider.get(b.provider_id) || [];
    list.push({ code: b.badge_code, name: b.name, description: b.description });
    badgesByProvider.set(b.provider_id, list);
  }

  const servicesByProvider = new Map<
    string,
    { id: string; category_code: string; title: string; rate_ugx: number; rate_unit: string }[]
  >();
  for (const s of servicesRows.results) {
    const list = servicesByProvider.get(s.provider_id) || [];
    list.push(s);
    servicesByProvider.set(s.provider_id, list);
  }

  const results = rows.results
    .map((p) => {
      const badges = badgesByProvider.get(p.user_id) || [];
      const services = servicesByProvider.get(p.user_id) || [];
      const match = scoreProviderMatch(
        {
          ...p,
          badges: badges.map((b) => b.code),
          badgeNames: badges.map((b) => b.name),
          hasAvailabilityOnDate: date ? availSet.has(p.user_id) : false,
          serviceCategories: services.map((s) => s.category_code),
        },
        {
          serviceType,
          district,
          area,
          date,
          budgetMax,
          language,
          babyAge,
          bookingCapability: capability,
          badge,
          minRating,
        }
      );

      return {
        id: p.user_id,
        full_name: p.full_name,
        provider_type: p.provider_type,
        bio: p.bio,
        years_experience: p.years_experience,
        languages: p.languages,
        district: p.district,
        service_areas: p.service_areas,
        photo_url: p.photo_key ? `/api/files/public/${p.photo_key}` : null,
        hourly_rate_ugx: p.hourly_rate_ugx,
        daily_rate_ugx: p.daily_rate_ugx,
        overnight_rate_ugx: p.overnight_rate_ugx,
        live_in_rate_ugx: p.live_in_rate_ugx,
        baby_ages_served: p.baby_ages_served,
        overnight_capable: Boolean(p.overnight_capable),
        live_in_capable: Boolean(p.live_in_capable),
        emergency_capable: Boolean(p.emergency_capable),
        average_rating: p.average_rating,
        review_count: p.review_count,
        completed_bookings_count: p.completed_bookings_count,
        agency_name: p.agency_name,
        badges,
        services,
        has_availability_on_date: date ? availSet.has(p.user_id) : null,
        match_score: match.score,
        why_match: match.whyLine,
      };
    })
    .filter((p) => {
      if (district && p.district.toLowerCase() !== district.toLowerCase() && !p.service_areas.toLowerCase().includes(district.toLowerCase())) {
        return false;
      }
      if (area && !p.service_areas.toLowerCase().includes(area.toLowerCase())) {
        return false;
      }
      if (serviceType && p.provider_type !== serviceType && !p.services.some((s) => s.category_code === serviceType)) {
        return false;
      }
      if (language && !p.languages.toLowerCase().includes(language.toLowerCase())) {
        return false;
      }
      if (babyAge && !p.baby_ages_served.toLowerCase().includes(babyAge.toLowerCase())) {
        return false;
      }
      if (capability === 'overnight' && !p.overnight_capable) return false;
      if (capability === 'live_in' && !p.live_in_capable) return false;
      if (capability === 'emergency' && !p.emergency_capable) return false;
      if (badge && !p.badges.some((b) => b.code === badge)) return false;
      if (minRating > 0 && p.average_rating < minRating) return false;
      if (budgetMax && budgetMax > 0) {
        const rate = p.daily_rate_ugx || p.hourly_rate_ugx || p.overnight_rate_ugx;
        if (rate > 0 && rate > budgetMax) return false;
      }
      if (date && !p.has_availability_on_date) return false;
      if (q) {
        const haystack = `${p.full_name} ${p.bio || ''} ${p.district} ${p.service_areas} ${p.languages} ${p.provider_type}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

  results.sort((a, b) => {
    if (sort === 'rating') return b.average_rating - a.average_rating || b.review_count - a.review_count;
    if (sort === 'price_asc') return (a.daily_rate_ugx || a.hourly_rate_ugx || 0) - (b.daily_rate_ugx || b.hourly_rate_ugx || 0);
    if (sort === 'price_desc') return (b.daily_rate_ugx || b.hourly_rate_ugx || 0) - (a.daily_rate_ugx || a.hourly_rate_ugx || 0);
    if (sort === 'experience') return b.years_experience - a.years_experience;
    return b.match_score - a.match_score || b.average_rating - a.average_rating;
  });

  return c.json({ providers: results });
});

// Public provider detail (contact info hidden)
providerPublicRoutes.get('/:id', async (c) => {
  const providerId = c.req.param('id');
  const viewer = c.get('user');

  const row = await c.env.DB.prepare(
    `SELECT u.id AS user_id, u.full_name, u.is_verified, u.status,
            p.provider_type, p.bio, p.years_experience, p.languages, p.district,
            p.service_areas, p.photo_key, p.hourly_rate_ugx, p.daily_rate_ugx,
            p.overnight_rate_ugx, p.live_in_rate_ugx, p.baby_ages_served,
            p.overnight_capable, p.live_in_capable, p.emergency_capable,
            p.average_rating, p.review_count, p.completed_bookings_count,
            p.verification_status, p.agency_id, a.name AS agency_name
     FROM users u
     JOIN provider_profiles p ON p.user_id = u.id
     LEFT JOIN agencies a ON a.id = p.agency_id AND a.verification_status = 'approved'
     WHERE u.id = ? AND u.role = 'provider'`
  )
    .bind(providerId)
    .first<Record<string, unknown>>();

  if (!row || row.status !== 'active') {
    return c.json({ error: 'Provider not found.' }, 404);
  }

  const canViewUnverified = viewer && (viewer.role === 'admin' || viewer.id === providerId);
  if (row.is_verified !== 1 && !canViewUnverified) {
    return c.json({ error: 'Provider profile is pending verification.' }, 404);
  }

  const badges = await c.env.DB.prepare(
    `SELECT bt.code, bt.name, bt.description, pb.granted_at
     FROM provider_badges pb
     JOIN badge_types bt ON bt.code = pb.badge_code
     WHERE pb.provider_id = ?`
  )
    .bind(providerId)
    .all();

  const services = await c.env.DB.prepare(
    `SELECT s.*, sc.name AS category_name, sc.scope_of_practice
     FROM services s
     JOIN service_categories sc ON sc.code = s.category_code
     WHERE s.provider_id = ? AND s.is_active = 1
     ORDER BY s.created_at DESC`
  )
    .bind(providerId)
    .all();

  const today = new Date().toISOString().slice(0, 10);
  const availability = await c.env.DB.prepare(
    `SELECT id, slot_date, start_time, end_time
     FROM availability_slots
     WHERE provider_id = ? AND is_booked = 0 AND slot_date >= ?
     ORDER BY slot_date ASC, start_time ASC
     LIMIT 20`
  )
    .bind(providerId, today)
    .all();

  const reviews = await c.env.DB.prepare(
    `SELECT r.id, r.rating, r.comment, r.created_at, u.full_name AS family_name
     FROM reviews r
     JOIN users u ON u.id = r.family_id
     WHERE r.provider_id = ?
     ORDER BY r.created_at DESC
     LIMIT 30`
  )
    .bind(providerId)
    .all();

  const category = await c.env.DB.prepare(
    `SELECT code, name, scope_of_practice, requires_cpr, requires_license FROM service_categories WHERE code = ?`
  )
    .bind(row.provider_type)
    .first();

  return c.json({
    provider: {
      id: row.user_id,
      full_name: row.full_name,
      is_verified: Boolean(row.is_verified),
      verification_status: row.verification_status,
      provider_type: row.provider_type,
      category,
      bio: row.bio,
      years_experience: row.years_experience,
      languages: row.languages,
      district: row.district,
      service_areas: row.service_areas,
      photo_url: row.photo_key ? `/api/files/public/${row.photo_key}` : null,
      hourly_rate_ugx: row.hourly_rate_ugx,
      daily_rate_ugx: row.daily_rate_ugx,
      overnight_rate_ugx: row.overnight_rate_ugx,
      live_in_rate_ugx: row.live_in_rate_ugx,
      baby_ages_served: row.baby_ages_served,
      overnight_capable: Boolean(row.overnight_capable),
      live_in_capable: Boolean(row.live_in_capable),
      emergency_capable: Boolean(row.emergency_capable),
      average_rating: row.average_rating,
      review_count: row.review_count,
      completed_bookings_count: row.completed_bookings_count,
      agency_name: row.agency_name,
      badges: badges.results,
      services: services.results,
      availability: availability.results,
      reviews: reviews.results,
    },
  });
});

// Authenticated Provider Portal routes
providerPortalRoutes.use('*', requireRole('provider'));

providerPortalRoutes.get('/me', async (c) => {
  const user = c.get('user')!;
  const profile = await c.env.DB.prepare(
    `SELECT p.*, a.name AS agency_name
     FROM provider_profiles p
     LEFT JOIN agencies a ON a.id = p.agency_id
     WHERE p.user_id = ?`
  )
    .bind(user.id)
    .first();

  const documents = await c.env.DB.prepare(
    `SELECT id, document_type, file_name, mime_type, file_size, verification_status, rejection_reason, verified_at, created_at
     FROM provider_documents WHERE provider_id = ? ORDER BY created_at DESC`
  )
    .bind(user.id)
    .all();

  const references = await c.env.DB.prepare(
    `SELECT * FROM provider_references WHERE provider_id = ? ORDER BY created_at DESC`
  )
    .bind(user.id)
    .all();

  const badges = await c.env.DB.prepare(
    `SELECT bt.code, bt.name, bt.description, pb.granted_at
     FROM provider_badges pb JOIN badge_types bt ON bt.code = pb.badge_code
     WHERE pb.provider_id = ?`
  )
    .bind(user.id)
    .all();

  const services = await c.env.DB.prepare(
    `SELECT * FROM services WHERE provider_id = ? ORDER BY created_at DESC`
  )
    .bind(user.id)
    .all();

  const availability = await c.env.DB.prepare(
    `SELECT * FROM availability_slots WHERE provider_id = ? ORDER BY slot_date ASC, start_time ASC`
  )
    .bind(user.id)
    .all();

  const reviews = await c.env.DB.prepare(
    `SELECT r.*, u.full_name AS family_name
     FROM reviews r JOIN users u ON u.id = r.family_id
     WHERE r.provider_id = ? ORDER BY r.created_at DESC`
  )
    .bind(user.id)
    .all();

  return c.json({
    profile,
    documents: documents.results,
    references: references.results,
    badges: badges.results,
    services: services.results,
    availability: availability.results,
    reviews: reviews.results,
  });
});

const providerProfileSchema = z.object({
  providerType: z.enum(['nanny', 'newborn_specialist', 'postpartum_doula', 'night_nurse', 'mothers_helper', 'emergency_cover']),
  bio: z.string().trim().min(20, 'Write at least 20 characters about your care experience').max(1500),
  yearsExperience: z.coerce.number().int().min(0).max(50),
  languages: z.string().trim().min(2).max(200),
  district: z.enum(['Kampala', 'Wakiso', 'Mukono']),
  serviceAreas: z.string().trim().min(2, 'List the areas you serve').max(300),
  hourlyRateUgx: z.coerce.number().int().min(0).max(5000000),
  dailyRateUgx: z.coerce.number().int().min(0).max(10000000),
  overnightRateUgx: z.coerce.number().int().min(0).max(10000000),
  liveInRateUgx: z.coerce.number().int().min(0).max(20000000),
  babyAgesServed: z.string().trim().min(2).max(200),
  overnightCapable: z.boolean(),
  liveInCapable: z.boolean(),
  emergencyCapable: z.boolean(),
  addressConfirmed: z.boolean().optional().default(true),
  submitForVerification: z.boolean().optional().default(false),
});

providerPortalRoutes.put('/profile', async (c) => {
  const user = c.get('user')!;
  const raw = await c.req.json().catch(() => null);
  const parsed = providerProfileSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid profile fields' }, 400);
  }
  const d = parsed.data;
  const now = new Date().toISOString();

  const current = await c.env.DB.prepare(
    `SELECT verification_status FROM provider_profiles WHERE user_id = ?`
  )
    .bind(user.id)
    .first<{ verification_status: string }>();

  let nextStatus = current?.verification_status || 'incomplete';
  if (d.submitForVerification && nextStatus !== 'approved') {
    nextStatus = 'pending';
  }

  await c.env.DB.prepare(
    `UPDATE provider_profiles SET
       provider_type = ?, bio = ?, years_experience = ?, languages = ?,
       district = ?, service_areas = ?, hourly_rate_ugx = ?, daily_rate_ugx = ?,
       overnight_rate_ugx = ?, live_in_rate_ugx = ?, baby_ages_served = ?,
       overnight_capable = ?, live_in_capable = ?, emergency_capable = ?,
       address_confirmed = ?, verification_status = ?, updated_at = ?
     WHERE user_id = ?`
  )
    .bind(
      d.providerType,
      d.bio,
      d.yearsExperience,
      d.languages,
      d.district,
      d.serviceAreas,
      d.hourlyRateUgx,
      d.dailyRateUgx,
      d.overnightRateUgx,
      d.liveInRateUgx,
      d.babyAgesServed,
      d.overnightCapable ? 1 : 0,
      d.liveInCapable ? 1 : 0,
      d.emergencyCapable ? 1 : 0,
      d.addressConfirmed ? 1 : 0,
      nextStatus,
      now,
      user.id
    )
    .run();

  if (d.submitForVerification && nextStatus === 'pending') {
    await notifyAllAdmins(c.env, {
      title: 'Provider ready for verification',
      body: `${user.full_name} submitted their profile for verification.`,
      link: '/admin?tab=verifications',
    });
  }

  return c.json({ ok: true, verificationStatus: nextStatus, message: 'Provider profile updated.' });
});

providerPortalRoutes.post('/photo', async (c) => {
  const user = c.get('user')!;
  const form = await c.req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) {
    return c.json({ error: 'Select an image file to upload.' }, 400);
  }
  const check = validateUploadFile(file, ['image/jpeg', 'image/png', 'image/webp']);
  if (!check.ok) {
    return c.json({ error: check.error }, 400);
  }

  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const key = `providers/${user.id}/avatar-${Date.now()}.${ext}`;
  const buffer = await file.arrayBuffer();
  await c.env.PUBLIC_BUCKET.put(key, buffer, { contentType: file.type });

  await c.env.DB.prepare(`UPDATE provider_profiles SET photo_key = ?, updated_at = ? WHERE user_id = ?`)
    .bind(key, new Date().toISOString(), user.id)
    .run();

  return c.json({ photoUrl: `/api/files/public/${key}`, photoKey: key });
});

providerPortalRoutes.post('/documents', async (c) => {
  const user = c.get('user')!;
  const form = await c.req.formData().catch(() => null);
  const file = form?.get('file');
  const documentType = String(form?.get('documentType') || '');

  const allowedTypes = [
    'government_id',
    'selfie',
    'training_cert',
    'cpr_cert',
    'professional_license',
    'police_check',
    'address_proof',
  ];
  if (!allowedTypes.includes(documentType)) {
    return c.json({ error: 'Invalid document type.' }, 400);
  }
  if (!(file instanceof File)) {
    return c.json({ error: 'Please select a document file (PDF, JPG, or PNG).' }, 400);
  }
  const check = validateUploadFile(file, ['application/pdf', 'image/jpeg', 'image/png']);
  if (!check.ok) {
    return c.json({ error: check.error }, 400);
  }

  const safeExt = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : 'jpg';
  const docId = generateId();
  const key = `provider-docs/${user.id}/${documentType}-${docId}.${safeExt}`;
  const buffer = await file.arrayBuffer();
  await c.env.PRIVATE_BUCKET.put(key, buffer, { contentType: file.type });

  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO provider_documents (id, provider_id, document_type, file_key, file_name, mime_type, file_size, verification_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  )
    .bind(docId, user.id, documentType, key, file.name.slice(0, 120), file.type, file.size, now)
    .run();

  await c.env.DB.prepare(
    `UPDATE provider_profiles SET verification_status = CASE WHEN verification_status = 'incomplete' THEN 'pending' ELSE verification_status END, updated_at = ? WHERE user_id = ?`
  )
    .bind(now, user.id)
    .run();

  return c.json({
    document: {
      id: docId,
      document_type: documentType,
      file_name: file.name,
      verification_status: 'pending',
      created_at: now,
    },
  }, 201);
});

providerPortalRoutes.get('/documents/:docId/signed-url', async (c) => {
  const user = c.get('user')!;
  const docId = c.req.param('docId');
  const doc = await c.env.DB.prepare(
    `SELECT id FROM provider_documents WHERE id = ? AND provider_id = ?`
  )
    .bind(docId, user.id)
    .first<{ id: string }>();

  if (!doc) return c.json({ error: 'Document not found' }, 404);
  const exp = Date.now() + 1000 * 60 * 5;
  const sig = await signHmac(getSessionSecret(c.env), `provider:${docId}:${exp}`);
  return c.json({ url: `/api/files/private/${docId}?scope=provider&exp=${exp}&sig=${sig}` });
});

providerPortalRoutes.post('/references', async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    referenceName: z.string().trim().min(2).max(120),
    phoneNumber: z.string().trim().min(9),
    relationship: z.string().trim().min(2).max(100),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid reference' }, 400);
  }
  const phone = normalizeUgPhone(parsed.data.phoneNumber);
  if (!phone) {
    return c.json({ error: 'Enter a valid Ugandan phone number for your reference.' }, 400);
  }

  const id = generateId();
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO provider_references (id, provider_id, reference_name, phone_number, relationship, verification_status, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?)`
  )
    .bind(id, user.id, parsed.data.referenceName, phone, parsed.data.relationship, now)
    .run();

  return c.json({ id, reference_name: parsed.data.referenceName, phone_number: phone, relationship: parsed.data.relationship, verification_status: 'pending' }, 201);
});

providerPortalRoutes.delete('/references/:refId', async (c) => {
  const user = c.get('user')!;
  const refId = c.req.param('refId');
  await c.env.DB.prepare(`DELETE FROM provider_references WHERE id = ? AND provider_id = ?`)
    .bind(refId, user.id)
    .run();
  return c.json({ ok: true });
});

providerPortalRoutes.post('/services', async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    categoryCode: z.enum(['nanny', 'newborn_specialist', 'postpartum_doula', 'night_nurse', 'mothers_helper', 'emergency_cover']),
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().max(500).optional().default(''),
    rateUgx: z.coerce.number().int().min(5000).max(20000000),
    rateUnit: z.enum(['hourly', 'daily', 'overnight', 'live_in']),
    overnightAvailable: z.boolean().optional().default(false),
    liveInAvailable: z.boolean().optional().default(false),
    emergencyAvailable: z.boolean().optional().default(false),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid service details' }, 400);
  }

  const id = generateId();
  const now = new Date().toISOString();
  const d = parsed.data;
  await c.env.DB.prepare(
    `INSERT INTO services (id, provider_id, category_code, title, description, rate_ugx, rate_unit, overnight_available, live_in_available, emergency_available, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  )
    .bind(
      id,
      user.id,
      d.categoryCode,
      d.title,
      d.description,
      d.rateUgx,
      d.rateUnit,
      d.overnightAvailable ? 1 : 0,
      d.liveInAvailable ? 1 : 0,
      d.emergencyAvailable ? 1 : 0,
      now
    )
    .run();

  return c.json({ id, ...d }, 201);
});

providerPortalRoutes.delete('/services/:serviceId', async (c) => {
  const user = c.get('user')!;
  const serviceId = c.req.param('serviceId');
  await c.env.DB.prepare(`UPDATE services SET is_active = 0 WHERE id = ? AND provider_id = ?`)
    .bind(serviceId, user.id)
    .run();
  return c.json({ ok: true });
});

providerPortalRoutes.post('/availability', async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    slotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
    startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
    endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid availability slot' }, 400);
  }

  const id = generateId();
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO availability_slots (id, provider_id, slot_date, start_time, end_time, is_booked, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  )
    .bind(id, user.id, parsed.data.slotDate, parsed.data.startTime, parsed.data.endTime, now)
    .run();

  return c.json({ id, ...parsed.data, is_booked: 0 }, 201);
});

providerPortalRoutes.delete('/availability/:slotId', async (c) => {
  const user = c.get('user')!;
  const slotId = c.req.param('slotId');
  await c.env.DB.prepare(`DELETE FROM availability_slots WHERE id = ? AND provider_id = ? AND is_booked = 0`)
    .bind(slotId, user.id)
    .run();
  return c.json({ ok: true });
});

providerPortalRoutes.get('/earnings', async (c) => {
  const user = c.get('user')!;
  const rows = await c.env.DB.prepare(
    `SELECT b.id, b.start_at, b.end_at, b.booking_type, b.total_amount, b.platform_fee,
            b.provider_earnings, b.status, u.full_name AS family_name,
            (SELECT p.status FROM payments p WHERE p.booking_id = b.id ORDER BY p.created_at DESC LIMIT 1) AS payment_status
     FROM bookings b
     JOIN users u ON u.id = b.family_id
     WHERE b.provider_id = ? AND b.status IN ('confirmed', 'in_progress', 'completed')
     ORDER BY b.created_at DESC`
  )
    .bind(user.id)
    .all<{
      id: string;
      start_at: string;
      end_at: string;
      booking_type: string;
      total_amount: number;
      platform_fee: number;
      provider_earnings: number;
      status: string;
      family_name: string;
      payment_status: string | null;
    }>();

  let completedGross = 0;
  let totalFees = 0;
  let netEarnings = 0;
  let completedCount = 0;

  for (const r of rows.results) {
    if (r.status === 'completed') {
      completedCount++;
      completedGross += r.total_amount;
      totalFees += r.platform_fee;
      netEarnings += r.provider_earnings;
    }
  }

  return c.json({
    summary: {
      completedCount,
      completedGross,
      totalFees,
      netEarnings,
    },
    items: rows.results,
  });
});
