import { Hono } from 'hono';
import { z } from 'zod';
import type { AppHonoEnv } from '../types.js';
import { generateId } from '../lib/crypto.js';
import { normalizeUgPhone } from '../lib/phone.js';
import { createMobileMoneyAdapter } from '../lib/adapters.js';
import { createNotification } from '../lib/notifications.js';
import { requireRole } from '../lib/security.js';

export const paymentsRoutes = new Hono<AppHonoEnv>();

paymentsRoutes.get('/config', (c) => {
  const adapter = createMobileMoneyAdapter(c.env);
  const enabled = adapter.isConfigured();
  return c.json({
    onlineEnabled: enabled,
    message: enabled
      ? 'Mobile Money (MTN MoMo & Airtel Money) is ready.'
      : 'Online payment not yet enabled — pay on confirmation',
  });
});

paymentsRoutes.post('/initiate', requireRole('family'), async (c) => {
  const user = c.get('user')!;
  const adapter = createMobileMoneyAdapter(c.env);
  if (!adapter.isConfigured()) {
    return c.json({
      onlineEnabled: false,
      initiated: false,
      message: 'Online payment not yet enabled — pay on confirmation',
    });
  }

  const raw = await c.req.json().catch(() => null);
  const schema = z.object({
    bookingId: z.string().min(1),
    method: z.enum(['mtn_momo', 'airtel_money']),
    phoneNumber: z.string().min(9),
    payOption: z.enum(['full', 'deposit']).default('full'),
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid payment request' }, 400);
  }

  const phone = normalizeUgPhone(parsed.data.phoneNumber);
  if (!phone) {
    return c.json({ error: 'Enter a valid Ugandan Mobile Money number (+256...).' }, 400);
  }

  const booking = await c.env.DB.prepare(
    `SELECT id, family_id, total_amount, deposit_amount, status FROM bookings WHERE id = ? AND family_id = ?`
  )
    .bind(parsed.data.bookingId, user.id)
    .first<{ id: string; family_id: string; total_amount: number; deposit_amount: number; status: string }>();

  if (!booking) return c.json({ error: 'Booking not found.' }, 404);
  if (!['accepted', 'awaiting_payment'].includes(booking.status)) {
    return c.json({ error: 'This booking is not awaiting payment.' }, 400);
  }

  const amountUgx =
    parsed.data.payOption === 'deposit' && booking.deposit_amount > 0
      ? booking.deposit_amount
      : booking.total_amount;

  const paymentId = generateId();
  const txRef = `MC-${Date.now()}-${paymentId.slice(0, 6).toUpperCase()}`;
  const now = new Date().toISOString();
  const baseUrl = c.env.APP_URL || new URL(c.req.url).origin;

  const result = await adapter.initiateCharge({
    txRef,
    amountUgx,
    phoneNumber: phone,
    network: parsed.data.method === 'mtn_momo' ? 'MTN' : 'AIRTEL',
    email: user.email || `${user.id}@mamacare.ug`,
    fullName: user.full_name,
    redirectUrl: `${baseUrl}/bookings/${booking.id}`,
  });

  await c.env.DB.prepare(
    `INSERT INTO payments (
       id, booking_id, payer_user_id, payment_type, method, phone_number,
       amount_ugx, status, transaction_reference, external_ref, provider_payload, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)`
  )
    .bind(
      paymentId,
      booking.id,
      user.id,
      parsed.data.payOption === 'deposit' ? 'deposit' : 'booking',
      parsed.data.method,
      phone,
      amountUgx,
      txRef,
      result.externalRef || null,
      result.rawPayload || null,
      now,
      now
    )
    .run();

  return c.json({
    onlineEnabled: true,
    initiated: result.initiated,
    paymentId,
    txRef,
    message: result.message,
    redirectUrl: result.redirectUrl || null,
  });
});

// Flutterwave webhook confirms payment & updates booking status to confirmed
paymentsRoutes.post('/webhook/flutterwave', async (c) => {
  const adapter = createMobileMoneyAdapter(c.env);
  const sigHeader = c.req.header('verif-hash');
  if (!adapter.verifyWebhook(sigHeader)) {
    return c.json({ error: 'Invalid webhook signature' }, 401);
  }

  const payload = (await c.req.json().catch(() => null)) as {
    event?: string;
    data?: { tx_ref?: string; status?: string; amount?: number; flw_ref?: string };
  } | null;

  const txRef = payload?.data?.tx_ref;
  const status = payload?.data?.status?.toLowerCase();
  if (!txRef) return c.json({ ok: true });

  const payment = await c.env.DB.prepare(
    `SELECT id, booking_id, amount_ugx, status FROM payments WHERE transaction_reference = ?`
  )
    .bind(txRef)
    .first<{ id: string; booking_id: string; amount_ugx: number; status: string }>();

  if (!payment || payment.status === 'confirmed') {
    return c.json({ ok: true });
  }

  const now = new Date().toISOString();
  if (status === 'successful' && Number(payload?.data?.amount || 0) >= payment.amount_ugx) {
    await c.env.DB.prepare(
      `UPDATE payments SET status = 'confirmed', external_ref = ?, provider_payload = ?, updated_at = ? WHERE id = ?`
    )
      .bind(payload?.data?.flw_ref || null, JSON.stringify(payload), now, payment.id)
      .run();

    const booking = await c.env.DB.prepare(
      `SELECT id, status, family_id, provider_id FROM bookings WHERE id = ?`
    )
      .bind(payment.booking_id)
      .first<{ id: string; status: string; family_id: string; provider_id: string }>();

    if (booking && booking.status !== 'confirmed') {
      await c.env.DB.prepare(`UPDATE bookings SET status = 'confirmed', updated_at = ? WHERE id = ?`)
        .bind(now, booking.id)
        .run();

      await c.env.DB.prepare(
        `INSERT INTO booking_status_history (id, booking_id, from_status, to_status, changed_by, note, created_at)
         VALUES (?, ?, ?, 'confirmed', 'payment_webhook', ?, ?)`
      )
        .bind(generateId(), booking.id, booking.status, `Mobile Money confirmed (${txRef})`, now)
        .run();

      await createNotification(c.env, {
        userId: booking.provider_id,
        title: 'Booking confirmed and paid',
        body: `Payment received (${txRef}). Contact details and family address are now unlocked.`,
        link: `/bookings/${booking.id}`,
      });
      await createNotification(c.env, {
        userId: booking.family_id,
        title: 'Payment confirmed',
        body: `Your Mobile Money payment (${txRef}) succeeded and your booking is confirmed.`,
        link: `/bookings/${booking.id}`,
      });
    }
  } else if (status === 'failed') {
    await c.env.DB.prepare(
      `UPDATE payments SET status = 'failed', provider_payload = ?, updated_at = ? WHERE id = ?`
    )
      .bind(JSON.stringify(payload), now, payment.id)
      .run();
  }

  return c.json({ ok: true });
});
