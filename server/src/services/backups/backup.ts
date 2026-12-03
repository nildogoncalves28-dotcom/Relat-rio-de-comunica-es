import { createHash } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { decryptBackup, encryptBackup } from './crypto.ts';
import type { EncryptedBackup } from './crypto.ts';

/** Exporta os dados operacionais e de configuração (sem palavras-passe, segredos MFA nem auditoria interna). */
export async function dumpData(prisma: PrismaClient) {
  const [records, batches, airports, overrides, aliases, headers, settings] = await Promise.all([
    prisma.communicationRecord.findMany(),
    prisma.importBatch.findMany({ select: { id: true, filename: true, sheetName: true, status: true, userId: true, totalRows: true, validRows: true, rejectedRows: true, ignoredRows: true, duplicateRows: true, suspectedRows: true, importedRows: true, createdAt: true, confirmedAt: true, revertedAt: true, revertedById: true } }),
    prisma.airport.findMany(), prisma.routeOverride.findMany(), prisma.assistantAlias.findMany(), prisma.headerConfig.findMany(), prisma.appSetting.findMany(),
  ]);
  return { version: 1, createdAt: new Date().toISOString(), counts: { records: records.length, batches: batches.length }, records, batches, airports, overrides, aliases, headers, settings };
}

export async function createBackup(prisma: PrismaClient, passphrase: string, kind = 'MANUAL', userId?: string) {
  try {
    const enc = encryptBackup(JSON.stringify(await dumpData(prisma)), passphrase);
    const bytes = Buffer.from(JSON.stringify(enc));
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    await prisma.backupRecord.create({ data: { kind, sizeBytes: bytes.length, sha256, status: 'OK', userId } });
    return { bytes, sha256 };
  } catch (e) {
    await prisma.backupRecord.create({ data: { kind, sizeBytes: 0, sha256: '', status: 'FAILED', error: String((e as Error).message).slice(0, 300), userId } });
    throw e;
  }
}

/** Restauro aditivo: só junta registos cuja chave de deduplicação ainda não existe. Nunca apaga nada. */
export async function restoreBackup(prisma: PrismaClient, file: Buffer, passphrase: string, userId: string) {
  let data: Awaited<ReturnType<typeof dumpData>>;
  try { data = JSON.parse(decryptBackup(JSON.parse(file.toString()) as EncryptedBackup, passphrase).toString()); }
  catch { throw new Error('Palavra-passe errada ou ficheiro alterado'); }
  return prisma.$transaction(async (tx) => {
    const batch = await tx.importBatch.create({ data: { filename: 'Restauro de backup', userId, status: 'COMPLETED', mapping: {}, totalRows: data.records.length } });
    const keys = new Set((await tx.communicationRecord.findMany({ select: { dedupKey: true } })).map((r) => r.dedupKey));
    const fresh = data.records.filter((r) => !keys.has(r.dedupKey));
    for (let i = 0; i < fresh.length; i += 1000) {
      await tx.communicationRecord.createMany({
        skipDuplicates: true,
        data: fresh.slice(i, i + 1000).map((r) => ({ ...r, id: undefined, sentDate: new Date(r.sentDate), flightDate: r.flightDate ? new Date(r.flightDate) : null, createdAt: undefined, importBatchId: batch.id })) as Prisma.CommunicationRecordCreateManyInput[],
      });
    }
    await tx.importBatch.update({ where: { id: batch.id }, data: { importedRows: fresh.length, validRows: fresh.length, duplicateRows: data.records.length - fresh.length, confirmedAt: new Date() } });
    return { batchId: batch.id, added: fresh.length, alreadyPresent: data.records.length - fresh.length };
  });
}
