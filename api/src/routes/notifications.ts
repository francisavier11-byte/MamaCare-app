import { Hono } from 'hono';
import type { AppHonoEnv } from '../types.js';
import { requireAuth } from '../lib/security.js';

export const notificationsRoutes = new Hono<AppHonoEnv>();

notificationsRoutes.use('*', requireAuth);

notificationsRoutes.get('/', async (c) => {
  const user = c.get('user')!;
  const rows = await c.env.DB.prepare(
    `SELECT id, title, body, link, is_read, created_at
     FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 60`
  )
    .bind(user.id)
    .all();
  return c.json({ notifications: rows.results });
});

notificationsRoutes.post('/:id/read', async (c) => {
  const user = c.get('user')!;
  const id = c.req.param('id');
  await c.env.DB.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`)
    .bind(id, user.id)
    .run();
  return c.json({ ok: true });
});

notificationsRoutes.post('/read-all', async (c) => {
  const user = c.get('user')!;
  await c.env.DB.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).bind(user.id).run();
  return c.json({ ok: true });
});
