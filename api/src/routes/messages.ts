import { Hono } from 'hono';
import { z } from 'zod';
import type { AppHonoEnv } from '../types.js';
import { generateId } from '../lib/crypto.js';
import { maskPhoneNumbersInText } from '../lib/phone.js';
import { createNotification } from '../lib/notifications.js';
import { enforceRateLimit, requireAuth } from '../lib/security.js';

export const messagesRoutes = new Hono<AppHonoEnv>();

messagesRoutes.use('*', requireAuth);

messagesRoutes.get('/booking/:bookingId', async (c) => {
  const user = c.get('user')!;
  const bookingId = c.req.param('bookingId');

  const booking = await c.env.DB.prepare(
    `SELECT id, family_id, provider_id, status FROM bookings WHERE id = ?`
  )
    .bind(bookingId)
    .first<{ id: string; family_id: string; provider_id: string; status: string }>();

  if (!booking) return c.json({ error: 'Booking not found.' }, 404);
  if (booking.family_id !== user.id && booking.provider_id !== user.id && user.role !== 'admin') {
    return c.json({ error: 'Unauthorized.' }, 403);
  }

  const rows = await c.env.DB.prepare(
    `SELECT m.id, m.booking_id, m.sender_id, m.body, m.created_at, u.full_name AS sender_name, u.role AS sender_role
     FROM messages m
     JOIN users u ON u.id = m.sender_id
     WHERE m.booking_id = ?
     ORDER BY m.created_at ASC`
  )
    .bind(bookingId)
    .all();

  return c.json({ messages: rows.results, bookingStatus: booking.status });
});

messagesRoutes.post('/booking/:bookingId', async (c) => {
  const user = c.get('user')!;
  const bookingId = c.req.param('bookingId');

  const limit = await enforceRateLimit(c.env.DB, `msg:${user.id}`, 30, 60);
  if (!limit.allowed) {
    return c.json({ error: 'Sending messages too quickly. Please wait a moment.' }, 429);
  }

  const raw = await c.req.json().catch(() => null);
  const schema = z.object({ body: z.string().trim().min(1).max(2000) });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Message cannot be empty.' }, 400);

  const booking = await c.env.DB.prepare(
    `SELECT id, family_id, provider_id, status FROM bookings WHERE id = ?`
  )
    .bind(bookingId)
    .first<{ id: string; family_id: string; provider_id: string; status: string }>();

  if (!booking) return c.json({ error: 'Booking not found.' }, 404);
  if (booking.family_id !== user.id && booking.provider_id !== user.id) {
    return c.json({ error: 'Only booking participants can chat here.' }, 403);
  }

  const isConfirmed = ['confirmed', 'in_progress', 'completed'].includes(booking.status);
  const storedBody = isConfirmed ? parsed.data.body : maskPhoneNumbersInText(parsed.data.body);

  const id = generateId();
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO messages (id, booking_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?)`
  )
    .bind(id, bookingId, user.id, storedBody, now)
    .run();

  const recipientId = user.id === booking.family_id ? booking.provider_id : booking.family_id;
  await createNotification(c.env, {
    userId: recipientId,
    title: `New message from ${user.full_name}`,
    body: storedBody.slice(0, 120),
    link: `/bookings/${bookingId}`,
  });

  return c.json({
    message: {
      id,
      booking_id: bookingId,
      sender_id: user.id,
      sender_name: user.full_name,
      sender_role: user.role,
      body: storedBody,
      created_at: now,
    },
  }, 201);
});
