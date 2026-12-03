import type { Prisma, PrismaClient } from '@prisma/client';

export type AuditAction =
  | 'LOGIN' | 'LOGIN_FAILED' | 'LOGOUT' | 'IMPORT_PREVIEW' | 'IMPORT_CONFIRM' | 'IMPORT_CANCEL' | 'IMPORT_REVERT'
  | 'RECORD_UPDATE' | 'RECORD_DELETE' | 'EXPORT' | 'USER_CREATE' | 'USER_UPDATE' | 'PERMISSIONS_CHANGE'
  | 'SETTINGS_CHANGE' | 'BACKUP_CREATE' | 'BACKUP_RESTORE' | 'DATA_PURGE' | 'MFA_ENABLE' | 'PASSWORD_RESET';

const SECRET_KEYS = /pass|token|secret|hash|code/i;

/** Nunca guarda palavras-passe, tokens, segredos MFA ou códigos. */
export function sanitize(details: Record<string, unknown> = {}): Record<string, unknown> {
  return Object.fromEntries(Object.entries(details).filter(([k]) => !SECRET_KEYS.test(k)));
}

export async function audit(
  db: Pick<PrismaClient, 'auditLog'> | Prisma.TransactionClient,
  entry: { action: AuditAction; userId?: string | null; entity?: string; entityId?: string; ip?: string; details?: Record<string, unknown> },
) {
  await db.auditLog.create({
    data: { action: entry.action, userId: entry.userId ?? null, entity: entry.entity, entityId: entry.entityId, ip: entry.ip, details: sanitize(entry.details) as Prisma.InputJsonValue },
  });
}
