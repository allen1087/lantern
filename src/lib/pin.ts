/** Local PIN handling. The PIN never leaves this browser. */

async function sha256(value: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(buffer))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  }
  // Non-secure-context fallback for older browsers.
  let hash = 5381;
  for (let i = 0; i < value.length; i += 1) hash = (hash * 33) ^ value.charCodeAt(i);
  return `fallback-${(hash >>> 0).toString(16)}`;
}

const SALT = 'lantern::journal';

export async function hashPin(pin: string): Promise<string> {
  return sha256(`${SALT}::${pin}`);
}

export async function verifyPin(pin: string, hash: string | null): Promise<boolean> {
  if (!hash) return true;
  const candidate = await hashPin(pin);
  return candidate === hash;
}

export function pinStrength(pin: string): { ok: boolean; message: string } {
  if (!/^\d{4,8}$/.test(pin)) return { ok: false, message: 'Use 4–8 digits.' };
  if (/^(\d)\1+$/.test(pin)) return { ok: false, message: 'Avoid a repeated digit.' };
  if (['1234', '0000', '1111', '123456', '12345678'].includes(pin)) {
    return { ok: false, message: 'Choose something less predictable.' };
  }
  return { ok: true, message: 'PIN looks fine. Store it somewhere safe — it cannot be recovered.' };
}
