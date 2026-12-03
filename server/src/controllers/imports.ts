import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db.ts';
import { audit } from '../services/audit/audit.ts';
import { HttpError } from '../middleware/error.ts';
import { confirmImport, previewImport } from '../services/imports/importService.ts';
import { FIELD_LABELS } from '../services/imports/fields.ts';
import type { FieldKey } from '../services/imports/fields.ts';

const fieldKeys = Object.keys(FIELD_LABELS) as [FieldKey, ...FieldKey[]];
const optsSchema = z.object({
  sheet: z.string().optional(),
  headerRow: z.coerce.number().int().min(0).optional(),
  headerLevels: z.coerce.number().int().min(1).max(2).optional(),
  mapping: z.string().optional(), // JSON { campo: índiceDaColuna }
});

export async function preview(req: Request, res: Response) {
  if (!req.file) throw new HttpError(400, 'Envie um ficheiro .xlsx ou .csv no campo "file"');
  const o = optsSchema.parse(req.body);
  let forcedMapping: Partial<Record<FieldKey, number>> | undefined;
  if (o.mapping) {
    const parsed = z.record(z.enum(fieldKeys), z.number().int().min(0)).safeParse(JSON.parse(o.mapping));
    if (!parsed.success) throw new HttpError(400, 'Mapeamento de colunas inválido');
    forcedMapping = parsed.data;
  }
  const result = await previewImport({
    buffer: req.file.buffer,
    filename: req.file.originalname,
    userId: req.user!.id,
    sheet: o.sheet,
    forcedMapping,
    headerRow: o.headerRow ?? (forcedMapping ? 0 : undefined),
    headerLevels: (o.headerLevels as 1 | 2 | undefined) ?? (forcedMapping ? 1 : undefined),
  });
  await audit(prisma, { action: 'IMPORT_PREVIEW', userId: req.user!.id, ip: req.ip, details: { filename: req.file.originalname } });
  res.json(result);
}

export async function confirm(req: Request, res: Response) {
  const { includeSuspected } = z.object({ includeSuspected: z.boolean().default(false) }).parse(req.body ?? {});
  const r = await confirmImport(String(req.params.id), includeSuspected);
  await audit(prisma, { action: 'IMPORT_CONFIRM', userId: req.user!.id, entity: 'ImportBatch', entityId: r.batchId, ip: req.ip, details: { imported: r.imported, skipped: r.skipped } });
  res.json(r);
}

export async function cancel(req: Request, res: Response) {
  const r = await prisma.importBatch.updateMany({ where: { id: String(req.params.id), status: 'PENDING' }, data: { status: 'CANCELLED', payload: undefined } });
  if (!r.count) throw new HttpError(404, 'Importação pendente não encontrada');
  await audit(prisma, { action: 'IMPORT_CANCEL', userId: req.user!.id, entityId: String(req.params.id), ip: req.ip });
  res.json({ ok: true });
}

export async function history(_req: Request, res: Response) {
  const batches = await prisma.importBatch.findMany({
    orderBy: { createdAt: 'desc' }, take: 200,
    select: { id: true, filename: true, sheetName: true, status: true, totalRows: true, validRows: true, rejectedRows: true, ignoredRows: true, duplicateRows: true, suspectedRows: true, importedRows: true, createdAt: true, confirmedAt: true, user: { select: { name: true } } },
  });
  res.json({ batches });
}

export async function errors(req: Request, res: Response) {
  const q = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(200).default(50), severity: z.enum(['ERROR', 'WARNING']).optional() }).parse(req.query);
  const where = { batchId: String(req.params.id), ...(q.severity ? { severity: q.severity } : {}) };
  const [total, items] = await Promise.all([
    prisma.importError.count({ where }),
    prisma.importError.findMany({ where, orderBy: [{ row: 'asc' }], skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
  ]);
  res.json({ total, page: q.page, pageSize: q.pageSize, items });
}
