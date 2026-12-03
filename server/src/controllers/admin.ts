import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db.ts';
import { env } from '../config/env.ts';
import { HttpError } from '../middleware/error.ts';
import { audit } from '../services/audit/audit.ts';
import { createBackup, restoreBackup } from '../services/backups/backup.ts';
import { planRollback } from '../services/rollback/rollback.ts';
import { verifyPassword } from '../services/authentication/password.ts';
import { verifyTotp } from '../services/authentication/totp.ts';

const started = Date.now();

// ── Auditoria ──
export async function auditList(req: Request, res: Response) {
  const q = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(200).default(50), action: z.string().optional(), userId: z.string().optional() }).parse(req.query);
  const where = { action: q.action, userId: q.userId };
  const [total, items] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ where, orderBy: { at: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize, include: { user: { select: { name: true, email: true } } } }),
  ]);
  res.json({ total, page: q.page, items });
}

// ── Estado da plataforma e limites ──
export async function status(_req: Request, res: Response) {
  const t0 = Date.now();
  const [[size], records, batches, lastBackup, lastImport] = await Promise.all([
    prisma.$queryRaw<{ bytes: bigint }[]>`SELECT pg_database_size(current_database())::bigint AS bytes`,
    prisma.communicationRecord.count(), prisma.importBatch.count(),
    prisma.backupRecord.findFirst({ where: { status: 'OK' }, orderBy: { at: 'desc' } }),
    prisma.importBatch.findFirst({ where: { status: { in: ['COMPLETED', 'COMPLETED_WITH_WARNINGS'] } }, orderBy: { createdAt: 'desc' } }),
  ]);
  const usedMb = Number(size!.bytes) / 1024 / 1024;
  const limitMb = env.DB_LIMIT_MB;
  const backupAgeDays = lastBackup ? (Date.now() - lastBackup.at.getTime()) / 86_400_000 : null;
  const alerts: string[] = [];
  if (usedMb >= limitMb * 0.95) alerts.push(`Armazenamento crítico: ${usedMb.toFixed(0)} de ${limitMb} MB`);
  else if (usedMb >= limitMb * 0.8) alerts.push(`Armazenamento a aproximar-se do limite: ${usedMb.toFixed(0)} de ${limitMb} MB`);
  if (backupAgeDays === null) alerts.push('Nunca foi feito um backup');
  else if (backupAgeDays > env.BACKUP_MAX_AGE_DAYS) alerts.push(`Último backup há ${backupAgeDays.toFixed(0)} dias`);
  const failed = await prisma.backupRecord.findFirst({ orderBy: { at: 'desc' } });
  if (failed?.status === 'FAILED') alerts.push('O último backup falhou');
  res.json({
    api: { ok: true, uptimeSeconds: Math.round((Date.now() - started) / 1000) },
    database: { ok: true, latencyMs: Date.now() - t0, usedMb: Number(usedMb.toFixed(1)), limitMb, usedPercent: Number(((usedMb / limitMb) * 100).toFixed(1)) },
    counts: { records, batches }, lastImportAt: lastImport?.createdAt ?? null,
    lastBackup: lastBackup ? { at: lastBackup.at, sizeBytes: lastBackup.sizeBytes, kind: lastBackup.kind } : null, alerts,
  });
}

// ── Backups ──
const passSchema = z.object({ passphrase: z.string().min(12) });
export async function backupCreate(req: Request, res: Response) {
  const { passphrase } = passSchema.parse(req.body);
  const { bytes, sha256 } = await createBackup(prisma, passphrase, 'MANUAL', req.user!.id);
  await audit(prisma, { action: 'BACKUP_CREATE', userId: req.user!.id, ip: req.ip, details: { sha256 } });
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="backup-${new Date().toISOString().slice(0, 10)}.enc.json"`);
  res.send(bytes);
}
export async function backupRestore(req: Request, res: Response) {
  if (!req.file) throw new HttpError(400, 'Envie o ficheiro de backup no campo "file"');
  const { passphrase } = passSchema.parse(req.body);
  try {
    const r = await restoreBackup(prisma, req.file.buffer, passphrase, req.user!.id);
    await audit(prisma, { action: 'BACKUP_RESTORE', userId: req.user!.id, ip: req.ip, entityId: r.batchId, details: { added: r.added } });
    res.json(r);
  } catch (e) { throw new HttpError(400, (e as Error).message); }
}
export async function backupList(_req: Request, res: Response) {
  res.json({ backups: await prisma.backupRecord.findMany({ orderBy: { at: 'desc' }, take: 50 }) });
}

// ── Reversão de lotes ──
async function loadPlan(batchId: string) {
  const batch = await prisma.importBatch.findUnique({ where: { id: batchId }, include: { user: { select: { name: true, email: true } } } });
  if (!batch) throw new HttpError(404, 'Lote não encontrado');
  const records = await prisma.communicationRecord.findMany({ where: { importBatchId: batchId }, select: { id: true, importBatchId: true, editedAt: true } });
  return { batch, plan: planRollback(batch, records) };
}
export async function revertPlan(req: Request, res: Response) {
  const { batch, plan } = await loadPlan(String(req.params.id));
  res.json({
    batchId: batch.id, filename: batch.filename, createdAt: batch.createdAt, responsible: batch.user, status: batch.status,
    recordsAdded: batch.importedRows, recordsAffected: plan.affectedIds.length, safe: plan.safe, blockers: plan.blockers,
  });
}
export async function revert(req: Request, res: Response) {
  z.object({ confirm: z.literal(true) }).parse(req.body);
  const id = String(req.params.id);
  const { batch, plan } = await loadPlan(id);
  if (!plan.safe) throw new HttpError(409, 'Reversão bloqueada: encaminhar para revisão', plan.blockers);
  await prisma.$transaction(async (tx) => {
    // só os registos deste lote e que nunca foram alterados; a contagem tem de coincidir, senão a transacção é anulada
    const del = await tx.communicationRecord.deleteMany({ where: { importBatchId: id, editedAt: null } });
    if (del.count !== batch.importedRows) throw new HttpError(409, 'A contagem mudou durante a reversão; operação anulada');
    await tx.importBatch.update({ where: { id }, data: { status: 'REVERTED', revertedAt: new Date(), revertedById: req.user!.id } });
    await audit(tx, { action: 'IMPORT_REVERT', userId: req.user!.id, entity: 'ImportBatch', entityId: id, ip: req.ip, details: { filename: batch.filename, removed: del.count } });
  });
  res.json({ ok: true, removed: batch.importedRows });
}

// ── Eliminação global (só administrador; exige palavra-passe, código MFA e confirmação escrita) ──
export async function purge(req: Request, res: Response) {
  const b = z.object({ confirmText: z.literal('ELIMINAR TUDO'), password: z.string(), code: z.string() }).parse(req.body);
  const u = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!u || !(await verifyPassword(u.passwordHash, b.password)) || !u.mfaSecret || !verifyTotp(u.mfaSecret, b.code)) throw new HttpError(403, 'Autenticação reforçada falhou');
  const n = await prisma.$transaction(async (tx) => {
    const del = await tx.communicationRecord.deleteMany({});
    await tx.importBatch.updateMany({ where: { status: { in: ['COMPLETED', 'COMPLETED_WITH_WARNINGS'] } }, data: { status: 'REVERTED', revertedAt: new Date(), revertedById: u.id } });
    await audit(tx, { action: 'DATA_PURGE', userId: u.id, ip: req.ip, details: { removed: del.count } });
    return del.count;
  });
  res.json({ ok: true, removed: n });
}
