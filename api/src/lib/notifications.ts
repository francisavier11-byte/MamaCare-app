import type { AppBindings } from '../types.js';
import { generateId } from './crypto.js';
import { sendEmail, sendWhatsAppHook } from './adapters.js';

export async function createNotification(
  env: AppBindings,
  params: {
    userId: string;
    title: string;
    body: string;
    link?: string;
    email?: string | null;
    phone?: string | null;
  }
): Promise<void> {
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO notifications (id, user_id, title, body, link, is_read, channel, created_at)
     VALUES (?, ?, ?, ?, ?, 0, 'in_app', ?)`
  )
    .bind(generateId(), params.userId, params.title, params.body, params.link || null, now)
    .run();

  if (params.email) {
    await sendEmail(env, {
      to: params.email,
      subject: `MamaCare Uganda: ${params.title}`,
      text: `${params.body}${params.link ? `\n\nOpen in MamaCare: ${(env.APP_URL || '') + params.link}` : ''}`,
    });
  }

  if (params.phone) {
    await sendWhatsAppHook(env, params.phone, `${params.title}: ${params.body}`);
  }
}

export async function notifyAllAdmins(
  env: AppBindings,
  params: { title: string; body: string; link?: string }
): Promise<void> {
  const admins = await env.DB.prepare(
    `SELECT id, email, phone_number FROM users WHERE role = 'admin' AND status = 'active'`
  ).all<{ id: string; email: string | null; phone_number: string | null }>();

  for (const admin of admins.results) {
    await createNotification(env, {
      userId: admin.id,
      title: params.title,
      body: params.body,
      link: params.link,
      email: admin.email,
      phone: admin.phone_number,
    });
  }
}
