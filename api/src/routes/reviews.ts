import { Hono } from 'hono';
import { z } from 'zod';
import type { AppHonoEnv } from '../types.js';
import { generateId } from '../lib/crypto.js';
import { createNotification } from '../lib/notifications.js';
import { requireRole } from '../lib/security.js';

export const reviewsRoutes = new Hono<AppHonoEnv>();

reviewsRoutes.post('/', requireRole('family'), async (c) => {
  const user = c.get('user')!;
  const raw = await c.req.json().catch(() => null);
  const schema = z.object({
    bookingId: z.string().min(1),
    rating: z.coerce.number().int().min(1).max(5),
    comment: z.string().trim().min(5, 'Write a brief review comment').max(1000),
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid review' }, 400);
  }

  const booking = await c.env.DB.prepare(
    `SELECT id, family_id, provider_id, status FROM bookings WHERE id = ? AND family_id = ?`
  )
    .bind(parsed.data.bookingId, user.id)
    .first<{ id: string; family_id: string; provider_id: string; status: string }>();

  if (!booking) return c.json({ error: 'Booking not found.' }, 404);
  if (booking.status !== 'completed') {
    return c.json({ error: 'You can only review a completed booking.' }, 400);
  }

  const existing = await c.env.DB.prepare(`SELECT id FROM reviews WHERE booking_id = ?`)
    .bind(booking.id)
    .first();
  if (existing) {
    return c.json({ error: 'You have already reviewed this booking.' }, 409);
  }

  const reviewId = generateId();
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO reviews (id, booking_id, family_id, provider_id, rating, comment, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(reviewId, booking.id, user.id, booking.provider_id, parsed.data.rating, parsed.data.comment, now)
    .run();

  const agg = await c.env.DB.prepare(
    `SELECT AVG(rating) AS avg_rating, COUNT(*) AS cnt FROM reviews WHERE provider_id = ?`
  )
    .bind(booking.provider_id)
    .first<{ avg_rating: number; cnt: number }>();

  const avgRating = Math.round((agg?.avg_rating || 0) * 100) / 100;
  const reviewCount = agg?.cnt || 0;

  await c.env.DB.prepare(
    `UPDATE provider_profiles SET average_rating = ?, review_count = ?, updated_at = ? WHERE user_id = ?`
  )
    .bind(avgRating, reviewCount, now, booking.provider_id)
    .run();

  const profileStats = await c.env.DB.prepare(
    `SELECT completed_bookings_count FROM provider_profiles WHERE user_id = ?`
  )
    .bind(booking.provider_id)
    .first<{ completed_bookings_count: number }>();

  if (avgRating >= 4.5 && (profileStats?.completed_bookings_count || 0) >= 10) {
    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO provider_badges (id, provider_id, badge_code, granted_by, granted_at)
       VALUES (?, ?, 'top_rated', 'system', ?)`
    )
      .bind(generateId(), booking.provider_id, now)
      .run();
  }

  await createNotification(c.env, {
    userId: booking.provider_id,
    title: 'New family review',
    body: `${user.full_name} rated your care ${parsed.data.rating}/5 stars.`,
    link: `/bookings/${booking.id}`,
  });

  return c.json({ id: reviewId, averageRating: avgRating, reviewCount }, 201);
});
