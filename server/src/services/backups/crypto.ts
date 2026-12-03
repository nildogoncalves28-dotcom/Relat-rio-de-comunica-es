import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

/** Backups cifrados com AES-256-GCM; chave derivada da palavra-passe com scrypt. */
export interface EncryptedBackup { v: 1; alg: 'AES-256-GCM'; kdf: 'scrypt'; salt: string; iv: string; tag: string; ct: string }

const KDF = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const key = (pw: string, salt: Buffer) => scryptSync(pw, salt, 32, KDF);

export function encryptBackup(plain: Buffer | string, passphrase: string): EncryptedBackup {
  if (passphrase.length < 12) throw new Error('A palavra-passe do backup deve ter pelo menos 12 caracteres');
  const salt = randomBytes(16), iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(passphrase, salt), iv);
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return { v: 1, alg: 'AES-256-GCM', kdf: 'scrypt', salt: salt.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), ct: ct.toString('base64') };
}

/** Lança erro se a palavra-passe estiver errada ou o ficheiro tiver sido alterado (GCM autentica). */
export function decryptBackup(b: EncryptedBackup, passphrase: string): Buffer {
  const d = createDecipheriv('aes-256-gcm', key(passphrase, Buffer.from(b.salt, 'base64')), Buffer.from(b.iv, 'base64'));
  d.setAuthTag(Buffer.from(b.tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(b.ct, 'base64')), d.final()]);
}
