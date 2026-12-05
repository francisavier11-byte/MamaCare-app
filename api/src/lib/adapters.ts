import type { AppBindings } from '../types.js';

export interface EmailPayload {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export async function sendEmail(
  env: AppBindings,
  payload: EmailPayload
): Promise<{ sent: boolean; configured: boolean; error?: string }> {
  if (!env.RESEND_API_KEY) {
    return { sent: false, configured: false };
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.RESEND_FROM_EMAIL || 'MamaCare Uganda <noreply@mamacare.ug>',
        to: [payload.to],
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
      }),
    });
    if (!res.ok) {
      return { sent: false, configured: true, error: `Email API status ${res.status}` };
    }
    return { sent: true, configured: true };
  } catch (err) {
    return { sent: false, configured: true, error: err instanceof Error ? err.message : 'Email send failed' };
  }
}

export interface SmsOtpAdapter {
  isConfigured(): boolean;
  sendOtp(phoneNumber: string, code: string): Promise<{ sent: boolean; skipped: boolean }>;
}

export function createSmsOtpAdapter(env: AppBindings): SmsOtpAdapter {
  return {
    isConfigured() {
      return Boolean(env.AFRICASTALKING_API_KEY && env.AFRICASTALKING_USERNAME);
    },
    async sendOtp(phoneNumber: string, code: string) {
      if (!env.AFRICASTALKING_API_KEY || !env.AFRICASTALKING_USERNAME) {
        return { sent: false, skipped: true };
      }
      const body = new URLSearchParams({
        username: env.AFRICASTALKING_USERNAME,
        to: phoneNumber,
        message: `Your MamaCare Uganda verification code is ${code}. Valid for 10 minutes.`,
      });
      const res = await fetch('https://api.africastalking.com/version1/messaging', {
        method: 'POST',
        headers: {
          apiKey: env.AFRICASTALKING_API_KEY,
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });
      return { sent: res.ok, skipped: false };
    },
  };
}

export interface MobileMoneyChargeRequest {
  txRef: string;
  amountUgx: number;
  phoneNumber: string;
  network: 'MTN' | 'AIRTEL';
  email: string;
  fullName: string;
  redirectUrl: string;
}

export interface MobileMoneyChargeResult {
  configured: boolean;
  initiated: boolean;
  message: string;
  externalRef?: string;
  redirectUrl?: string;
  rawPayload?: string;
}

export interface MobileMoneyAdapter {
  isConfigured(): boolean;
  initiateCharge(req: MobileMoneyChargeRequest): Promise<MobileMoneyChargeResult>;
  verifyWebhook(signatureHeader: string | undefined): boolean;
}

export function createMobileMoneyAdapter(env: AppBindings): MobileMoneyAdapter {
  return {
    isConfigured() {
      return Boolean(env.FLW_SECRET_KEY);
    },
    async initiateCharge(req) {
      if (!env.FLW_SECRET_KEY) {
        return {
          configured: false,
          initiated: false,
          message: 'Online payment not yet enabled — pay on confirmation',
        };
      }
      try {
        const res = await fetch('https://api.flutterwave.com/v3/charges?type=mobile_money_uganda', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.FLW_SECRET_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            tx_ref: req.txRef,
            amount: req.amountUgx,
            currency: 'UGX',
            network: req.network,
            email: req.email,
            phone_number: req.phoneNumber,
            fullname: req.fullName,
            redirect_url: req.redirectUrl,
          }),
        });
        const data = (await res.json()) as {
          status?: string;
          message?: string;
          data?: { id?: number; flw_ref?: string };
          meta?: { authorization?: { redirect?: string } };
        };
        if (!res.ok || data.status !== 'success') {
          return {
            configured: true,
            initiated: false,
            message: data.message || 'Mobile Money request could not be initiated.',
            rawPayload: JSON.stringify(data),
          };
        }
        return {
          configured: true,
          initiated: true,
          message: 'Approve the Mobile Money prompt on your phone to confirm payment.',
          externalRef: data.data?.flw_ref || String(data.data?.id || ''),
          redirectUrl: data.meta?.authorization?.redirect,
          rawPayload: JSON.stringify(data),
        };
      } catch (err) {
        return {
          configured: true,
          initiated: false,
          message: err instanceof Error ? err.message : 'Payment network error',
        };
      }
    },
    verifyWebhook(signatureHeader) {
      if (!env.FLW_WEBHOOK_HASH || !signatureHeader) return false;
      if (env.FLW_WEBHOOK_HASH.length !== signatureHeader.length) return false;
      let diff = 0;
      for (let i = 0; i < env.FLW_WEBHOOK_HASH.length; i++) {
        diff |= env.FLW_WEBHOOK_HASH.charCodeAt(i) ^ signatureHeader.charCodeAt(i);
      }
      return diff === 0;
    },
  };
}

export async function sendWhatsAppHook(
  env: AppBindings,
  _phoneNumber: string | null,
  _message: string
): Promise<void> {
  // Hook ready for WhatsApp Business Cloud API when WHATSAPP_API_TOKEN is configured.
  if (!env.WHATSAPP_API_TOKEN) return;
}
