import { hash, verify } from '@node-rs/argon2';

// Argon2id (algorithm: 2) com parâmetros OWASP mínimos (19 MiB, 2 iterações, 1 via).
const OPTS = { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (pw: string): Promise<string> => hash(pw, OPTS);
export async function verifyPassword(stored: string, pw: string): Promise<boolean> {
  try { return await verify(stored, pw); } catch { return false; }
}
