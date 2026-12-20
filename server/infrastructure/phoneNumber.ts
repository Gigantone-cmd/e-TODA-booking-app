export function normalizePhMobileNumber(raw: string): string | null {
  const cleaned = raw.replace(/[\s()-]/g, '').trim();
  if (!/^(\+?63|0)9\d{9}$/.test(cleaned)) {
    return null;
  }
  if (cleaned.startsWith('+63')) {
    return `0${cleaned.slice(3)}`;
  }
  if (cleaned.startsWith('63')) {
    return `0${cleaned.slice(2)}`;
  }
  return cleaned;
}

export function toE164PhoneNumber(raw: string): string | null {
  const cleaned = raw.replace(/[\s()-]/g, '').trim();
  const normalizedPh = normalizePhMobileNumber(cleaned);
  if (normalizedPh) {
    return `+63${normalizedPh.slice(1)}`;
  }
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export function formatVerifiedPhoneNumber(e164OrRaw: string): string {
  const normalizedPh = normalizePhMobileNumber(e164OrRaw);
  if (normalizedPh) return normalizedPh;
  return e164OrRaw.replace(/[\s()-]/g, '').trim();
}
