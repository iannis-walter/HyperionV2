import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from './index.js';
import { base32Encode, totp } from './totp.js';

const SECRET = base32Encode(Buffer.from('12345678901234567890'));

describe('AuthService', () => {
  const prev = { ...process.env };
  beforeEach(() => {
    process.env.HYPERION_PASSWORD = 'secret-pass';
    process.env.HYPERION_TOTP_SECRET = SECRET;
  });
  afterEach(() => {
    process.env = { ...prev };
  });

  it('refuse un mauvais mot de passe', () => {
    const auth = new AuthService();
    const code = totp(Buffer.from('12345678901234567890'));
    expect(auth.login('mauvais', code)).toBeNull();
  });

  it('refuse un mauvais code 2FA', () => {
    const auth = new AuthService();
    expect(auth.login('secret-pass', '000000')).toBeNull();
  });

  it('accepte mot de passe + code valides et émet un jeton vérifiable', () => {
    const auth = new AuthService();
    const code = totp(Buffer.from('12345678901234567890'));
    const token = auth.login('secret-pass', code);
    expect(token).toBeTypeOf('string');
    expect(auth.verify(token!)).toBe(true);
  });

  it('rejette un jeton falsifié ou absent', () => {
    const auth = new AuthService();
    expect(auth.verify(undefined)).toBe(false);
    expect(auth.verify('bidon.signature')).toBe(false);
  });

  it('expose un URI otpauth contenant le secret', () => {
    const auth = new AuthService();
    expect(auth.otpauthUri()).toContain(`secret=${SECRET}`);
  });
});
