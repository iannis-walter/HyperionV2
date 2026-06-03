import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * TOTP (RFC 6238) / HOTP (RFC 4226) implémenté à la main avec node:crypto.
 * Zéro dépendance, testable contre les vecteurs officiels du RFC.
 */

/** HOTP : mot de passe à usage unique basé sur un compteur. */
export function hotp(key: Buffer, counter: number, digits = 6): string {
  const buf = Buffer.alloc(8);
  let c = counter;
  for (let i = 7; i >= 0; i--) {
    buf[i] = c & 0xff;
    c = Math.floor(c / 256);
  }
  const hmac = createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return (bin % 10 ** digits).toString().padStart(digits, '0');
}

/** TOTP : HOTP indexé par le temps (pas de 30 s par défaut). */
export function totp(key: Buffer, timeMs = Date.now(), step = 30, digits = 6): string {
  return hotp(key, Math.floor(timeMs / 1000 / step), digits);
}

/** Vérifie un code en tolérant `window` pas de part et d'autre (dérive d'horloge). */
export function verifyTotp(
  key: Buffer,
  token: string,
  timeMs = Date.now(),
  window = 1,
  step = 30,
  digits = 6,
): boolean {
  const counter = Math.floor(timeMs / 1000 / step);
  for (let w = -window; w <= window; w++) {
    if (safeEqual(hotp(key, counter + w, digits), token)) return true;
  }
  return false;
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

// ── Base32 (RFC 4648) pour les secrets façon Google Authenticator ────────────

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Decode(input: string): Buffer {
  const clean = input.replace(/=+$/, '').toUpperCase().replace(/\s/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 0x1f];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 0x1f];
  return out;
}
