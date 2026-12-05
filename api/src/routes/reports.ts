import { Hono } from 'hono';
import { z } from 'zod';
import type { AppHonoEnv } from '../types.js';
import { generateId } from '../lib/crypto.js';
import { notifyAllAdmins } from '../lib/notifications.js';
import { requireAuth } from '../lib/security.js';

export const reportsRoutes = new Hono<AppHonoEnv>();

reportsRoutes.use('*', requireAuth);

reportsRoutes.post('/', async (c) => {
  const user = c.get('user')!;
  const raw = await c.req.json().catch(() => null);
  const schema = z.object({
    targetUserId: z.string().optional().nullable(),
    bookingId: z.string().optional().nullable(),
    reason: z.string().trim().min(3).max(150),
    details: z.string().trim().min(10, 'Describe the concern in at least 10 characters').max(2000),
    isEmergency: z.boolean().optional().default(false),
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid safety report' }, 400);
  }

  const id = generateId();
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO reports (id, reporter_id, target_user_id, booking_id, reason, details, is_emergency, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`
  )
    .bind(
      id,
      user.id,
      parsed.data.targetUserId || null,
      parsed.data.bookingId || null,
      parsed.data.reason,
      parsed.data.details,
      parsed.data.isEmergency ? 1 : 0,
      now,
      now
    )
    .run();

  await notifyAllAdmins(c.env, {
    title: parsed.data.isEmergency ? 'URGENT Safety Report' : 'New safety report submitted',
    body: `${user.full_name} reported: ${parsed.data.reason}`,
    link: '/admin?tab=reports',
  });

  return c.json({ id, status: 'open', message: 'Safety report submitted to the MamaCare safety team.' }, 201);
});

reportsRoutes.get('/mine', async (c) => {
  const user = c.get('user')!;
  const rows = await c.env.DB.prepare(
    `SELECT r.*, u.full_name AS target_name
     FROM reports r
     LEFT JOIN users u ON u.id = r.target_user_id
     WHERE r.reporter_id = ?
     ORDER BY r.created_at DESC`
  )
    .bind(user.id)
    .all();

  return c.json({ reports: rows.results });
});
