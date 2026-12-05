import { Hono } from 'hono';
import { z } from 'zod';
import type { AppHonoEnv } from '../types.js';
import { generateId } from '../lib/crypto.js';
import { maskPhoneNumber } from '../lib/phone.js';
import { createNotification, notifyAllAdmins } from '../lib/notifications.js';
import { requireAuth, requireRole } from '../lib/security.js';

export const bookingsRoutes = new Hono<AppHonoEnv>();

bookingsRoutes.use('*', requireAuth);

function isAddressVisible(status: string): boolean {
  return status === 'confirmed' || status === 'in_progress' || status === 'completed';
}

function calculateBookingTotal(
  rateUgx: number,
  rateUnit: string,
  startAt: string,
  endAt: string
): number {
  const startMs = Date.parse(startAt);
  const endMs = Date.parse(endAt);
  const diffHours = Math.max(1, Math.ceil((endMs - startMs) / (1000 * 60 * 60)));
  const diffDays = Math.max(1, Math.ceil(diffHours / 24));

  if (rateUnit === 'hourly') return rateUgx * diffHours;
  if (rateUnit === 'daily' || rateUnit === 'overnight') return rateUgx * diffDays;
  if (rateUnit === 'live_in') {
    const months = Math.max(1, Math.ceil(diffDays / 30));
    return rateUgx * months;
  }
  return rateUgx;
}

bookingsRoutes.post('/', requireRole('family'), async (c) => {
  const user = c.get('user')!;
  const raw = await c.req.json().catch(() => null);
  const schema = z.object({
    providerId: z.string().min(1),
    serviceId: z.string().min(1),
    startAt: z.string().min(10),
    endAt: z.string().min(10),
    bookingType: z.enum(['daytime', 'overnight', 'live_in', 'emergency']),
    notes: z.string().trim().max(1000).optional().default(''),
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid booking request' }, 400);
  }
  const d = parsed.data;

  if (Date.parse(d.endAt) <= Date.parse(d.startAt)) {
    return c.json({ error: 'End date/time must be after start date/time.' }, 400);
  }

  // Enforce hard rule: unverified providers cannot receive bookings
  const provider = await c.env.DB.prepare(
    `SELECT u.id, u.full_name, u.email, u.phone_number, u.is_verified, u.status,
            p.verification_status, p.agency_id
     FROM users u
     JOIN provider_profiles p ON p.user_id = u.id
     WHERE u.id = ? AND u.role = 'provider'`
  )
    .bind(d.providerId)
    .first<{
      id: string;
      full_name: string;
      email: string | null;
      phone_number: string | null;
      is_verified: number;
      status: string;
      verification_status: string;
      agency_id: string | null;
    }>();

  if (!provider || provider.status !== 'active' || provider.is_verified !== 1 || provider.verification_status !== 'approved') {
    return c.json({ error: 'This provider is not verified for bookings.' }, 400);
  }

  const service = await c.env.DB.prepare(
    `SELECT id, rate_ugx, rate_unit, title FROM services WHERE id = ? AND provider_id = ? AND is_active = 1`
  )
    .bind(d.serviceId, d.providerId)
    .first<{ id: string; rate_ugx: number; rate_unit: string; title: string }>();

  if (!service) {
    return c.json({ error: 'Selected service is unavailable.' }, 404);
  }

  const feeSetting = await c.env.DB.prepare(
    `SELECT value FROM platform_settings WHERE key = 'commission_rate_percent'`
  ).first<{ value: string }>();
  const commissionPct = Math.min(50, Math.max(0, Number(feeSetting?.value || '15')));

  const totalAmount = calculateBookingTotal(service.rate_ugx, service.rate_unit, d.startAt, d.endAt);
  const platformFee = Math.round((totalAmount * commissionPct) / 100);
  const providerEarnings = totalAmount - platformFee;
  const depositAmount = Math.round(totalAmount * 0.3);

  const bookingId = generateId();
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO bookings (
       id, family_id, provider_id, agency_id, service_id, start_at, end_at,
       booking_type, notes, total_amount, platform_fee, provider_earnings, deposit_amount,
       status, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested', ?, ?)`
  )
    .bind(
      bookingId,
      user.id,
      provider.id,
      provider.agency_id,
      service.id,
      d.startAt,
      d.endAt,
      d.bookingType,
      d.notes,
      totalAmount,
      platformFee,
      providerEarnings,
      depositAmount,
      now,
      now
    )
    .run();

  await c.env.DB.prepare(
    `INSERT INTO booking_status_history (id, booking_id, from_status, to_status, changed_by, note, created_at)
     VALUES (?, ?, NULL, 'requested', ?, 'Booking requested by family', ?)`
  )
    .bind(generateId(), bookingId, user.id, now)
    .run();

  await createNotification(c.env, {
    userId: provider.id,
    title: 'New booking request',
    body: `${user.full_name} requested ${service.title} (${d.bookingType}).`,
    link: `/bookings/${bookingId}`,
    email: provider.email,
    phone: provider.phone_number,
  });

  return c.json({ id: bookingId, status: 'requested', totalAmount, platformFee, providerEarnings }, 201);
});

bookingsRoutes.get('/', async (c) => {
  const user = c.get('user')!;
  const tab = c.req.query('tab') || 'all';

  let whereClause = '';
  const params: unknown[] = [];

  if (user.role === 'family') {
    whereClause = `b.family_id = ?`;
    params.push(user.id);
  } else if (user.role === 'provider') {
    whereClause = `b.provider_id = ?`;
    params.push(user.id);
  } else if (user.role === 'agency') {
    whereClause = `b.agency_id = (SELECT id FROM agencies WHERE owner_user_id = ?)`;
    params.push(user.id);
  } else {
    whereClause = `1 = 1`;
  }

  if (tab === 'upcoming') {
    whereClause += ` AND b.status IN ('confirmed', 'in_progress')`;
  } else if (tab === 'pending') {
    whereClause += ` AND b.status IN ('requested', 'accepted', 'awaiting_payment')`;
  } else if (tab === 'past') {
    whereClause += ` AND b.status = 'completed'`;
  } else if (tab === 'cancelled') {
    whereClause += ` AND b.status IN ('declined', 'cancelled', 'refunded', 'disputed')`;
  }

  const rows = await c.env.DB.prepare(
    `SELECT b.*, s.title AS service_title, s.category_code,
            fam.full_name AS family_name, fam.phone_number AS family_phone,
            prov.full_name AS provider_name, prov.phone_number AS provider_phone,
            pp.district AS provider_district, pp.photo_key AS provider_photo_key,
            fp.district AS family_district, fp.private_address AS family_private_address,
            (SELECT p.status FROM payments p WHERE p.booking_id = b.id ORDER BY p.created_at DESC LIMIT 1) AS latest_payment_status,
            (SELECT r.id FROM reviews r WHERE r.booking_id = b.id LIMIT 1) AS review_id
     FROM bookings b
     JOIN services s ON s.id = b.service_id
     JOIN users fam ON fam.id = b.family_id
     JOIN users prov ON prov.id = b.provider_id
     LEFT JOIN provider_profiles pp ON pp.user_id = prov.id
     LEFT JOIN family_profiles fp ON fp.user_id = fam.id
     WHERE ${whereClause}
     ORDER BY b.created_at DESC`
  )
    .bind(...params)
    .all<Record<string, unknown>>();

  const sanitized = rows.results.map((r) => {
    const visible = isAddressVisible(String(r.status)) || user.role === 'admin';
    return {
      ...r,
      provider_photo_url: r.provider_photo_key ? `/api/files/public/${r.provider_photo_key}` : null,
      family_phone: visible ? r.family_phone : maskPhoneNumber(r.family_phone as string | null),
      provider_phone: visible ? r.provider_phone : maskPhoneNumber(r.provider_phone as string | null),
      family_private_address: visible ? r.family_private_address : 'Hidden until booking is confirmed',
    };
  });

  return c.json({ bookings: sanitized });
});

bookingsRoutes.get('/:id', async (c) => {
  const user = c.get('user')!;
  const bookingId = c.req.param('id');

  const booking = await c.env.DB.prepare(
    `SELECT b.*, s.title AS service_title, s.category_code, sc.name AS category_name, sc.scope_of_practice,
            fam.full_name AS family_name, fam.phone_number AS family_phone, fam.email AS family_email,
            prov.full_name AS provider_name, prov.phone_number AS provider_phone, prov.email AS provider_email,
            pp.district AS provider_district, pp.photo_key AS provider_photo_key, pp.provider_type,
            fp.district AS family_district, fp.service_area AS family_service_area, fp.private_address AS family_private_address
     FROM bookings b
     JOIN services s ON s.id = b.service_id
     JOIN service_categories sc ON sc.code = s.category_code
     JOIN users fam ON fam.id = b.family_id
     JOIN users prov ON prov.id = b.provider_id
     LEFT JOIN provider_profiles pp ON pp.user_id = prov.id
     LEFT JOIN family_profiles fp ON fp.user_id = fam.id
     WHERE b.id = ?`
  )
    .bind(bookingId)
    .first<Record<string, unknown>>();

  if (!booking) return c.json({ error: 'Booking not found.' }, 404);

  const isParticipant =
    user.role === 'admin' ||
    booking.family_id === user.id ||
    booking.provider_id === user.id;

  let isAgencyOwner = false;
  if (user.role === 'agency' && booking.agency_id) {
    const ag = await c.env.DB.prepare(`SELECT id FROM agencies WHERE id = ? AND owner_user_id = ?`)
      .bind(booking.agency_id, user.id)
      .first();
    isAgencyOwner = Boolean(ag);
  }

  if (!isParticipant && !isAgencyOwner) {
    return c.json({ error: 'You do not have access to this booking.' }, 403);
  }

  const history = await c.env.DB.prepare(
    `SELECT h.*, u.full_name AS changed_by_name
     FROM booking_status_history h
     LEFT JOIN users u ON u.id = h.changed_by
     WHERE h.booking_id = ?
     ORDER BY h.created_at ASC`
  )
    .bind(bookingId)
    .all();

  const payments = await c.env.DB.prepare(
    `SELECT id, payment_type, method, amount_ugx, status, transaction_reference, created_at
     FROM payments WHERE booking_id = ? ORDER BY created_at DESC`
  )
    .bind(bookingId)
    .all();

  const review = await c.env.DB.prepare(`SELECT * FROM reviews WHERE booking_id = ?`)
    .bind(bookingId)
    .first();

  const visible = isAddressVisible(String(booking.status)) || user.role === 'admin';

  return c.json({
    booking: {
      ...booking,
      provider_photo_url: booking.provider_photo_key ? `/api/files/public/${booking.provider_photo_key}` : null,
      family_phone: visible ? booking.family_phone : maskPhoneNumber(booking.family_phone as string | null),
      provider_phone: visible ? booking.provider_phone : maskPhoneNumber(booking.provider_phone as string | null),
      family_email: visible ? booking.family_email : null,
      provider_email: visible ? booking.provider_email : null,
      family_private_address: visible ? booking.family_private_address : 'Hidden until booking is confirmed',
      contact_unlocked: visible,
    },
    history: history.results,
    payments: payments.results,
    review,
  });
});

bookingsRoutes.post('/:id/status', async (c) => {
  const user = c.get('user')!;
  const bookingId = c.req.param('id');
  const raw = await c.req.json().catch(() => null);
  const schema = z.object({
    action: z.enum(['accept', 'decline', 'start', 'complete', 'cancel']),
    reason: z.string().trim().max(500).optional().default(''),
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Invalid status action.' }, 400);

  const booking = await c.env.DB.prepare(
    `SELECT b.*, fam.email AS family_email, fam.phone_number AS family_phone, fam.full_name AS family_name,
            prov.email AS provider_email, prov.phone_number AS provider_phone, prov.full_name AS provider_name
     FROM bookings b
     JOIN users fam ON fam.id = b.family_id
     JOIN users prov ON prov.id = b.provider_id
     WHERE b.id = ?`
  )
    .bind(bookingId)
    .first<Record<string, unknown>>();

  if (!booking) return c.json({ error: 'Booking not found.' }, 404);

  const now = new Date().toISOString();
  const { action, reason } = parsed.data;
  const curStatus = String(booking.status);

  if (action === 'accept') {
    if (booking.provider_id !== user.id && user.role !== 'admin') {
      return c.json({ error: 'Only the provider can accept this booking.' }, 403);
    }
    if (curStatus !== 'requested') {
      return c.json({ error: 'Only requested bookings can be accepted.' }, 400);
    }
    await c.env.DB.prepare(`UPDATE bookings SET status = 'awaiting_payment', updated_at = ? WHERE id = ?`)
      .bind(now, bookingId)
      .run();
    await c.env.DB.prepare(
      `INSERT INTO booking_status_history (id, booking_id, from_status, to_status, changed_by, note, created_at)
       VALUES (?, ?, 'requested', 'accepted', ?, 'Provider accepted booking', ?)`
    )
      .bind(generateId(), bookingId, user.id, now)
      .run();
    await c.env.DB.prepare(
      `INSERT INTO booking_status_history (id, booking_id, from_status, to_status, changed_by, note, created_at)
       VALUES (?, ?, 'accepted', 'awaiting_payment', ?, 'Ready for family payment', ?)`
    )
      .bind(generateId(), bookingId, user.id, now)
      .run();

    await createNotification(c.env, {
      userId: String(booking.family_id),
      title: 'Booking accepted',
      body: `${booking.provider_name} accepted your booking request. Proceed to payment to confirm.`,
      link: `/bookings/${bookingId}`,
      email: booking.family_email as string | null,
      phone: booking.family_phone as string | null,
    });
    return c.json({ status: 'awaiting_payment' });
  }

  if (action === 'decline') {
    if (booking.provider_id !== user.id && user.role !== 'admin') {
      return c.json({ error: 'Only the provider can decline this booking.' }, 403);
    }
    if (curStatus !== 'requested') {
      return c.json({ error: 'Only requested bookings can be declined.' }, 400);
    }
    await c.env.DB.prepare(
      `UPDATE bookings SET status = 'declined', decline_reason = ?, updated_at = ? WHERE id = ?`
    )
      .bind(reason || null, now, bookingId)
      .run();
    await c.env.DB.prepare(
      `INSERT INTO booking_status_history (id, booking_id, from_status, to_status, changed_by, note, created_at)
       VALUES (?, ?, ?, 'declined', ?, ?, ?)`
    )
      .bind(generateId(), bookingId, curStatus, user.id, reason || 'Declined by provider', now)
      .run();

    await createNotification(c.env, {
      userId: String(booking.family_id),
      title: 'Booking declined',
      body: `${booking.provider_name} declined your booking request.${reason ? ` Reason: ${reason}` : ''}`,
      link: `/bookings/${bookingId}`,
      email: booking.family_email as string | null,
    });
    return c.json({ status: 'declined' });
  }

  if (action === 'start') {
    if (booking.provider_id !== user.id && user.role !== 'admin') {
      return c.json({ error: 'Only the provider can start care.' }, 403);
    }
    if (curStatus !== 'confirmed') {
      return c.json({ error: 'Booking must be confirmed before starting.' }, 400);
    }
    await c.env.DB.prepare(`UPDATE bookings SET status = 'in_progress', updated_at = ? WHERE id = ?`)
      .bind(now, bookingId)
      .run();
    await c.env.DB.prepare(
      `INSERT INTO booking_status_history (id, booking_id, from_status, to_status, changed_by, note, created_at)
       VALUES (?, ?, 'confirmed', 'in_progress', ?, 'Care session started', ?)`
    )
      .bind(generateId(), bookingId, user.id, now)
      .run();

    await createNotification(c.env, {
      userId: String(booking.family_id),
      title: 'Care in progress',
      body: `${booking.provider_name} marked your booking as in progress.`,
      link: `/bookings/${bookingId}`,
    });
    return c.json({ status: 'in_progress' });
  }

  if (action === 'complete') {
    if (booking.provider_id !== user.id && booking.family_id !== user.id && user.role !== 'admin') {
      return c.json({ error: 'Unauthorized.' }, 403);
    }
    if (curStatus !== 'in_progress' && curStatus !== 'confirmed') {
      return c.json({ error: 'Only confirmed or in-progress bookings can be completed.' }, 400);
    }
    await c.env.DB.prepare(`UPDATE bookings SET status = 'completed', updated_at = ? WHERE id = ?`)
      .bind(now, bookingId)
      .run();
    await c.env.DB.prepare(
      `INSERT INTO booking_status_history (id, booking_id, from_status, to_status, changed_by, note, created_at)
       VALUES (?, ?, ?, 'completed', ?, 'Booking completed', ?)`
    )
      .bind(generateId(), bookingId, curStatus, user.id, now)
      .run();

    // Update completed count & evaluate Top Rated badge
    await c.env.DB.prepare(
      `UPDATE provider_profiles SET completed_bookings_count = completed_bookings_count + 1, updated_at = ? WHERE user_id = ?`
    )
      .bind(now, booking.provider_id)
      .run();

    const stats = await c.env.DB.prepare(
      `SELECT average_rating, completed_bookings_count FROM provider_profiles WHERE user_id = ?`
    )
      .bind(booking.provider_id)
      .first<{ average_rating: number; completed_bookings_count: number }>();

    if (stats && stats.average_rating >= 4.5 && stats.completed_bookings_count >= 10) {
      await c.env.DB.prepare(
        `INSERT OR IGNORE INTO provider_badges (id, provider_id, badge_code, granted_by, granted_at)
         VALUES (?, ?, 'top_rated', 'system', ?)`
      )
        .bind(generateId(), booking.provider_id, now)
        .run();
    }

    await createNotification(c.env, {
      userId: String(booking.family_id),
      title: 'Care completed — leave a review',
      body: `Your booking with ${booking.provider_name} is complete. Please leave a rating and review.`,
      link: `/bookings/${bookingId}`,
      email: booking.family_email as string | null,
    });
    return c.json({ status: 'completed' });
  }

  // Cancel
  if (booking.family_id !== user.id && booking.provider_id !== user.id && user.role !== 'admin') {
    return c.json({ error: 'Unauthorized.' }, 403);
  }
  if (!['requested', 'accepted', 'awaiting_payment', 'confirmed'].includes(curStatus)) {
    return c.json({ error: 'This booking can no longer be cancelled.' }, 400);
  }
  await c.env.DB.prepare(`UPDATE bookings SET status = 'cancelled', decline_reason = ?, updated_at = ? WHERE id = ?`)
    .bind(reason || null, now, bookingId)
    .run();
  await c.env.DB.prepare(
    `INSERT INTO booking_status_history (id, booking_id, from_status, to_status, changed_by, note, created_at)
     VALUES (?, ?, ?, 'cancelled', ?, ?, ?)`
  )
    .bind(generateId(), bookingId, curStatus, user.id, reason || 'Cancelled', now)
    .run();

  const notifyUserId = user.id === booking.family_id ? String(booking.provider_id) : String(booking.family_id);
  await createNotification(c.env, {
    userId: notifyUserId,
    title: 'Booking cancelled',
    body: `Booking #${bookingId.slice(0, 8)} was cancelled.${reason ? ` Reason: ${reason}` : ''}`,
    link: `/bookings/${bookingId}`,
  });

  return c.json({ status: 'cancelled' });
});

bookingsRoutes.post('/:id/emergency', async (c) => {
  const user = c.get('user')!;
  const bookingId = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const details = String(body?.details || 'Emergency button triggered on active booking.').slice(0, 1000);

  const booking = await c.env.DB.prepare(
    `SELECT id, family_id, provider_id, status FROM bookings WHERE id = ?`
  )
    .bind(bookingId)
    .first<{ id: string; family_id: string; provider_id: string; status: string }>();

  if (!booking) return c.json({ error: 'Booking not found.' }, 404);
  if (booking.family_id !== user.id && booking.provider_id !== user.id && user.role !== 'admin') {
    return c.json({ error: 'Unauthorized.' }, 403);
  }

  const targetUserId = user.id === booking.family_id ? booking.provider_id : booking.family_id;
  const reportId = generateId();
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO reports (id, reporter_id, target_user_id, booking_id, reason, details, is_emergency, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'EMERGENCY ALERT', ?, 1, 'open', ?, ?)`
  )
    .bind(reportId, user.id, targetUserId, bookingId, details, now, now)
    .run();

  await notifyAllAdmins(c.env, {
    title: 'URGENT: Emergency Alert Triggered',
    body: `${user.full_name} triggered an emergency alert on booking ${bookingId.slice(0, 8)}.`,
    link: `/admin?tab=reports`,
  });

  return c.json({
    reportId,
    emergencyNumbers: [
      { label: 'Uganda Police / National Emergency', number: '999' },
      { label: 'Toll-Free Emergency', number: '112' },
    ],
    message: 'Emergency alert sent to MamaCare admins and incident report opened.',
  }, 201);
});
