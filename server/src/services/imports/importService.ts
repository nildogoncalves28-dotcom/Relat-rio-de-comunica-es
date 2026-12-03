import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/db.ts';
import { HttpError } from '../../middleware/error.ts';
import { isoToUtc } from '../../utils/dates.ts';
import { loadHeaderAliases } from '../settings.ts';
import { detectHeaders } from './headers.ts';
import type { DetectOptions } from './headers.ts';
import { markDuplicates, parseGrid, summarize } from './parse.ts';
import type { NewRecord, ParsedRow } from './parse.ts';
import { readGrid } from './readers.ts';
import type { FieldKey } from './fields.ts';

export interface PreviewInput {
  buffer: Buffer;
  filename: string;
  userId: string;
  sheet?: string;
  forcedMapping?: Partial<Record<FieldKey, number>>;
  headerRow?: number;
  headerLevels?: 1 | 2;
}

const chunk = <T>(a: T[], n: number): T[][] => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

async function existingKeys(keys: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  for (const part of chunk([...new Set(keys)], 5000)) {
    const rows = await prisma.communicationRecord.findMany({ where: { dedupKey: { in: part } }, select: { dedupKey: true } });
    rows.forEach((r) => found.add(r.dedupKey));
  }
  return found;
}

export async function previewImport(input: PreviewInput) {
  let read;
  try {
    read = await readGrid(input.buffer, input.filename, input.sheet);
  } catch (e) {
    throw new HttpError(400, (e as Error).message || 'Não foi possível ler o ficheiro');
  }
  const detectOpts: DetectOptions = {
    extraAliases: await loadHeaderAliases(),
    forcedMapping: input.forcedMapping,
    forcedHeaderRow: input.headerRow,
    forcedLevels: input.headerLevels,
  };
  const det = detectHeaders(read.grid, detectOpts);
  const preview = read.grid.slice(det.headerRow, det.headerRow + 8).map((r) => r.map((c) => (c instanceof Date ? c.toISOString().slice(0, 10) : c)));
  if (!det.ok) {
    // Sem lote: o ecrã mostra as colunas para mapeamento manual e volta a pedir a pré-visualização.
    return { needsMapping: true as const, detection: det, sheets: read.sheets, sheetName: read.sheetName, sample: preview };
  }

  const parsed = parseGrid(read.grid, det);
  markDuplicates(parsed.rows, await existingKeys(parsed.rows.flatMap((r) => (r.record ? [r.record.dedupKey] : []))));
  const summary = summarize(parsed.rows);

  const importable = parsed.rows.filter((r) => r.record && (r.status === 'valid' || r.status === 'suspected_duplicate'));
  const batch = await prisma.importBatch.create({
    data: {
      filename: input.filename,
      sheetName: read.sheetName,
      userId: input.userId,
      totalRows: summary.total,
      validRows: summary.valid,
      rejectedRows: summary.rejected,
      ignoredRows: summary.ignored,
      duplicateRows: summary.duplicates,
      suspectedRows: summary.suspected,
      headerRow: det.headerRow,
      headerLevels: det.levels,
      mapping: det.mapping as Prisma.InputJsonValue,
      payload: importable.map((r) => ({ row: r.row, status: r.status, record: r.record })) as unknown as Prisma.InputJsonValue,
    },
  });
  const issues = parsed.rows.flatMap((r) => r.issues);
  for (const part of chunk(issues, 2000)) {
    await prisma.importError.createMany({
      data: part.map((i) => ({
        batchId: batch.id, row: i.row, column: i.column, field: i.field,
        severity: i.severity === 'error' ? ('ERROR' as const) : ('WARNING' as const),
        message: i.message, rawValue: i.rawValue,
      })),
    });
  }
  return {
    needsMapping: false as const,
    batchId: batch.id,
    detection: det,
    sheets: read.sheets,
    sheetName: read.sheetName,
    summary,
    sample: parsed.rows.slice(0, 25).map(sampleRow),
    sampleHeader: preview,
  };
}

function sampleRow(r: ParsedRow) {
  return { row: r.row, status: r.status, record: r.record, issues: r.issues };
}

interface PayloadItem { row: number; status: 'valid' | 'suspected_duplicate'; record: NewRecord }

export async function confirmImport(batchId: string, includeSuspected: boolean) {
  const batch = await prisma.importBatch.findUnique({ where: { id: batchId } });
  if (!batch) throw new HttpError(404, 'Importação não encontrada');
  if (batch.status !== 'PENDING') throw new HttpError(409, 'Esta importação já foi processada');
  const items = (batch.payload ?? []) as unknown as PayloadItem[];

  const keys = await existingKeys(items.map((i) => i.record.dedupKey));
  const seen = new Set<string>();
  const toInsert: NewRecord[] = [];
  let skipped = 0;
  for (const it of items) {
    const k = it.record.dedupKey;
    const dup = keys.has(k) || seen.has(k);
    seen.add(k);
    if (dup && (k.startsWith('id:') || !includeSuspected)) { skipped++; continue; }
    toInsert.push(it.record);
  }

  await prisma.importBatch.update({ where: { id: batch.id }, data: { status: 'PROCESSING' } });
  try {
    const imported = await prisma.$transaction(async (tx) => {
      let n = 0;
      for (const part of chunk(toInsert, 1000)) {
        const res = await tx.communicationRecord.createMany({
          skipDuplicates: true,
          data: part.map((r) => ({
            sentDate: isoToUtc(r.sentDate),
            flightDate: r.flightDate ? isoToUtc(r.flightDate) : null,
            flightNo: r.flightNo, route: r.route, time: r.time,
            reason: r.reason, reasonRaw: r.reasonRaw,
            qtySms: r.qtySms, qtyEmail: r.qtyEmail, qtyIvr: r.qtyIvr, qtyWhatsapp: r.qtyWhatsapp, qtyOutbound: r.qtyOutbound,
            handlerSmsEmail: r.handlerSmsEmail, handlerIvr: r.handlerIvr, handlerWhatsapp: r.handlerWhatsapp,
            validator: r.validator, externalId: r.externalId, dedupKey: r.dedupKey,
            validationStatus: r.validationStatus, missingFields: r.missingFields,
            sourceRow: r.sourceRow, importBatchId: batch.id,
          })),
        });
        n += res.count;
      }
      const warn = batch.rejectedRows + batch.suspectedRows > 0;
      await tx.importBatch.update({
        where: { id: batch.id },
        data: { status: n === 0 ? 'REJECTED' : warn ? 'COMPLETED_WITH_WARNINGS' : 'COMPLETED', importedRows: n, confirmedAt: new Date(), payload: undefined },
      });
      return n;
    });
    return { batchId, imported, skipped };
  } catch (e) {
    await prisma.importBatch.update({ where: { id: batchId }, data: { status: 'FAILED' } });
    throw e;
  }
}
