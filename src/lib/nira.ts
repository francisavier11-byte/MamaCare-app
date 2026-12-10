// TODO: NIRA API details go here (server side only)
// Set VITE_NIRA_VERIFY_URL (or NIRA_VERIFY_URL in your build/server environment)
// to point to your backend endpoint that talks to NIRA.

const NIRA_VERIFY_URL = (
  (import.meta.env.VITE_NIRA_VERIFY_URL as string | undefined) ||
  (import.meta.env.NIRA_VERIFY_URL as string | undefined) ||
  ''
).trim();

const NIRA_TIMEOUT_MS = 15_000;

export function isNiraApiConfigured(): boolean {
  return Boolean(NIRA_VERIFY_URL);
}

export type NinVerificationStatus =
  | 'not_verified'
  | 'verifying'
  | 'verified'
  | 'pending_verification'
  | 'failed';

export interface NiraVerifyResponse {
  verified: boolean;
  pending: boolean;
  status: 'verified' | 'pending_verification' | 'failed';
  fullName: string | null;
  message: string;
  maskedNin: string;
}

export function normalizeNin(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase().slice(0, 14);
}

export function isValidNin(nin: string): boolean {
  return /^[A-Z0-9]{14}$/.test(nin.trim());
}

export function maskNin(nin: string): string {
  const clean = normalizeNin(nin);
  if (!clean) return '';
  if (clean.length <= 4) return '•'.repeat(clean.length);
  return `${'•'.repeat(Math.max(10, clean.length - 4))}${clean.slice(-4)}`;
}

export async function verifyNIN(nin: string): Promise<NiraVerifyResponse> {
  const cleanNin = normalizeNin(nin);
  if (!isValidNin(cleanNin)) {
    throw new Error('Please enter a valid 14-character NIN using only letters and numbers (no spaces).');
  }

  const maskedNin = maskNin(cleanNin);

  // Placeholder pending mode until NIRA_VERIFY_URL is configured
  if (!NIRA_VERIFY_URL) {
    return {
      verified: false,
      pending: true,
      status: 'pending_verification',
      fullName: null,
      message: "We'll verify your NIN shortly",
      maskedNin,
    };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), NIRA_TIMEOUT_MS);

  try {
    const res = await fetch(NIRA_VERIFY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ nin: cleanNin }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error('Verification failed — could not reach the verification service. Please try again.');
    }

    const data = (await res.json()) as {
      verified?: boolean;
      fullName?: string | null;
      message?: string;
    };

    const fullName = data.fullName ? String(data.fullName).trim().slice(0, 160) : null;
    if (data.verified === true) {
      return {
        verified: true,
        pending: false,
        status: 'verified',
        fullName,
        message: data.message ? String(data.message).trim() : 'NIN verified ✓',
        maskedNin,
      };
    }

    return {
      verified: false,
      pending: false,
      status: 'failed',
      fullName,
      message: data.message
        ? String(data.message).trim()
        : 'Verification failed — check your NIN and try again',
      maskedNin,
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Verification timed out after 15 seconds. Please check your connection and try again.');
    }
    if (err instanceof Error && err.message.startsWith('Verification failed')) {
      throw err;
    }
    throw new Error('Could not complete NIN verification right now. Please check your connection and try again.');
  } finally {
    window.clearTimeout(timeoutId);
  }
}
