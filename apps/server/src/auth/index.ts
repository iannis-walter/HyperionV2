import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { base32Decode, base32Encode, verifyTotp } from './totp.js';

/**
 * Auth minimaliste mais réelle : mot de passe + 2FA TOTP, puis jeton de session
 * signé (HMAC) à durée de vie limitée. Aucune dépendance externe.
 *
 * Démo : si HYPERION_TOTP_SECRET n'est pas fourni, un secret est généré et son
 * URI otpauth:// est affiché au démarrage (à scanner dans Google Authenticator).
 */
export class AuthService {
  private readonly password: string;
  private readonly totpKey: Buffer;
  private readonly secretB32: string;
  private readonly signingKey: Buffer;
  private readonly ttlMs = 8 * 60 * 60 * 1000; // 8 h

  constructor() {
    this.password = process.env.HYPERION_PASSWORD ?? 'hyperion';
    this.secretB32 = process.env.HYPERION_TOTP_SECRET ?? base32Encode(randomBytes(20));
    this.totpKey = base32Decode(this.secretB32);
    this.signingKey = randomBytes(32); // session invalidée à chaque redémarrage
  }

  /** URI otpauth:// à scanner pour configurer le 2FA. */
  otpauthUri(account = 'admin', issuer = 'Hyperion'): string {
    const label = encodeURIComponent(`${issuer}:${account}`);
    return `otpauth://totp/${label}?secret=${this.secretB32}&issuer=${encodeURIComponent(issuer)}`;
  }

  /** Vérifie identifiants + code 2FA. Retourne un jeton de session ou null. */
  login(password: string, code: string): string | null {
    const okPwd = safeEqual(password, this.password);
    const okTotp = verifyTotp(this.totpKey, code);
    if (!okPwd || !okTotp) return null;
    return this.issueToken();
  }

  /** Vérifie un jeton de session (signature + expiration). */
  verify(token: string | undefined): boolean {
    if (!token) return false;
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return false;
    const expected = this.sign(payload);
    if (!safeEqual(sig, expected)) return false;
    const exp = Number(Buffer.from(payload, 'base64url').toString());
    return Number.isFinite(exp) && exp > Date.now();
  }

  private issueToken(): string {
    const payload = Buffer.from(String(Date.now() + this.ttlMs)).toString('base64url');
    return `${payload}.${this.sign(payload)}`;
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.signingKey).update(payload).digest('base64url');
  }
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}
