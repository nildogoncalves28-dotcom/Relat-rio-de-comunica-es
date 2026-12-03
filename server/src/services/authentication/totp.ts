import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = '';
  for (const b of buf) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of s.replace(/=+$/, '').toUpperCase()) {
    const i = ALPHABET.indexOf(ch);
    if (i < 0) throw new Error('Base32 inválido');
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export function hotp(secret: Buffer, counter: number, digits = 6): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac('sha1', secret).update(msg).digest();
  const o = h[h.length - 1]! & 15;
  const code = (((h[o]! & 127) << 24) | (h[o + 1]! << 16) | (h[o + 2]! << 8) | h[o + 3]!) % 10 ** digits;
  return String(code).padStart(digits, '0');
}

export function totp(secret: Buffer, timeMs = Date.now(), step = 30, digits = 6): string {
  return hotp(secret, Math.floor(timeMs / 1000 / step), digits);
}

/** Aceita a janela actual ± `window` passos (tolerância a relógios desfasados). */
export function verifyTotp(secretB32: string, token: string, opts: { timeMs?: number; window?: number; digits?: number } = {}): boolean {
  const { timeMs = Date.now(), window = 1, digits = 6 } = opts;
  if (!new RegExp(`^\\d{${digits}}$`).test(token)) return false;
  const secret = base32Decode(secretB32);
  const counter = Math.floor(timeMs / 1000 / 30);
  let ok = false;
  for (let w = -window; w <= window; w++) {
    const a = Buffer.from(hotp(secret, counter + w, digits));
    const b = Buffer.from(token);
    if (a.length === b.length && timingSafeEqual(a, b)) ok = true; // sem saída antecipada
  }
  return ok;
}

export const generateSecret = (): string => base32Encode(randomBytes(20));
export const otpauthUrl = (account: string, issuer: string, secret: string): string =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
