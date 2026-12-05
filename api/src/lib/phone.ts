export function normalizeUgPhone(input: string): string | null {
  const cleaned = input.replace(/[\s\-()]/g, '');
  if (/^\+256[37]\d{8}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^256[37]\d{8}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  if (/^0[37]\d{8}$/.test(cleaned)) {
    return `+256${cleaned.slice(1)}`;
  }
  return null;
}

export function maskPhoneNumber(phone: string | null | undefined): string {
  if (!phone) return 'Hidden until confirmed';
  if (phone.length < 7) return 'Hidden until confirmed';
  return `${phone.slice(0, 5)} *** **${phone.slice(-2)}`;
}

export function maskPhoneNumbersInText(text: string): string {
  return text.replace(/(?:\+?256|0)\s*[37]\d[\s\-]?\d{3}[\s\-]?\d{3,4}|\b\d{9,12}\b/g, '[contact hidden until booking confirmed]');
}
