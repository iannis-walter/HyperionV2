import { describe, expect, it } from 'vitest';
import { base32Decode, base32Encode, totp, verifyTotp } from './totp.js';

// Clé de test du RFC 6238 (ASCII "12345678901234567890").
const RFC_KEY = Buffer.from('12345678901234567890');

describe('TOTP (RFC 6238)', () => {
  it('reproduit les vecteurs officiels du RFC (8 chiffres, SHA-1)', () => {
    expect(totp(RFC_KEY, 59_000, 30, 8)).toBe('94287082');
    expect(totp(RFC_KEY, 1_111_111_109_000, 30, 8)).toBe('07081804');
    expect(totp(RFC_KEY, 1_234_567_890_000, 30, 8)).toBe('89005924');
  });

  it('génère un code vérifiable au même instant', () => {
    const code = totp(RFC_KEY, 1_000_000);
    expect(verifyTotp(RFC_KEY, code, 1_000_000)).toBe(true);
  });

  it('tolère la dérive d’un pas mais rejette un code trop ancien', () => {
    const code = totp(RFC_KEY, 1_000_000);
    expect(verifyTotp(RFC_KEY, code, 1_000_000 + 30_000)).toBe(true); // +1 pas
    expect(verifyTotp(RFC_KEY, code, 1_000_000 + 120_000)).toBe(false); // +4 pas
  });

  it('rejette un mauvais code', () => {
    expect(verifyTotp(RFC_KEY, '000000', 1_000_000)).toBe(false);
  });
});

describe('Base32', () => {
  it('encode puis décode en round-trip', () => {
    const buf = Buffer.from([1, 2, 3, 4, 5, 250, 255, 0]);
    expect(base32Decode(base32Encode(buf))).toEqual(buf);
  });
});
