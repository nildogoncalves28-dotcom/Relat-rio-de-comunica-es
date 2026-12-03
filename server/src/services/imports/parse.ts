import { createHash } from 'node:crypto';
import { collapseSpaces } from '../../utils/text.ts';
import { dateObjectToIso, excelSerialToIso, parseDateText } from '../../utils/dates.ts';
import { canonicalReason } from '../analytics/compute.ts';
import { NO_REASON, REASONS } from '../analytics/types.ts';
import { QTY_FIELDS, FIELD_LABELS } from './fields.ts';
import type { FieldKey } from './fields.ts';
import type { Grid, HeaderDetection, RawCell } from './headers.ts';

export interface Issue {
  row: number; // número da linha na folha (1-based)
  column: string | null;
  field: FieldKey | null;
  severity: 'error' | 'warning';
  message: string;
  rawValue: string | null;
}

export interface NewRecord {
  sentDate: string;
  flightDate: string | null;
  flightNo: string | null;
  route: string | null;
  time: string | null;
  reason: string;
  reasonRaw: string;
  qtySms: number;
  qtyEmail: number;
  qtyIvr: number;
  qtyWhatsapp: number;
  qtyOutbound: number;
  handlerSmsEmail: string | null;
  handlerIvr: string | null;
  handlerWhatsapp: string | null;
  validator: string | null;
  externalId: string | null;
  dedupKey: string;
  /** campos em falta (informação mantida mesmo quando a quantidade é tratada como zero) */
  missingFields: FieldKey[];
  validationStatus: 'COMPLETE' | 'INCOMPLETE';
  sourceRow: number;
}

export type RowStatus = 'valid' | 'rejected' | 'ignored' | 'duplicate' | 'suspected_duplicate';

export interface ParsedRow {
  row: number;
  status: RowStatus;
  record?: NewRecord;
  issues: Issue[];
}

export interface ParseSummary {
  total: number;
  valid: number;
  rejected: number;
  ignored: number;
  duplicates: number;
  suspected: number;
  warnings: number;
}

const isBlank = (c: RawCell | undefined): boolean =>
  c === null || c === undefined || (typeof c === 'string' && c.trim() === '');

function cellText(c: RawCell | undefined): string {
  if (isBlank(c)) return '';
  if (c instanceof Date) return c.toISOString();
  return collapseSpaces(c);
}

export function parseDateCell(c: RawCell | undefined): { iso: string | null; blank: boolean } {
  if (isBlank(c)) return { iso: null, blank: true };
  if (c instanceof Date) return { iso: dateObjectToIso(c), blank: false };
  if (typeof c === 'number') return { iso: excelSerialToIso(c), blank: false };
  return { iso: parseDateText(String(c)), blank: false };
}

export function parseTimeCell(c: RawCell | undefined): { value: string | null; blank: boolean } {
  if (isBlank(c)) return { value: null, blank: true };
  const pad = (n: number) => String(n).padStart(2, '0');
  if (c instanceof Date) return { value: `${pad(c.getUTCHours())}:${pad(c.getUTCMinutes())}`, blank: false };
  if (typeof c === 'number' && c >= 0 && c < 1) {
    const mins = Math.round(c * 1440);
    return { value: `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`, blank: false };
  }
  const m = /^(\d{1,2})\s*[:hH]\s*(\d{2})(?:\s*:\s*\d{2})?$/.exec(String(c).trim());
  if (m && Number(m[1]) < 24 && Number(m[2]) < 60) return { value: `${pad(Number(m[1]))}:${m[2]}`, blank: false };
  return { value: null, blank: false };
}

export function parseQty(c: RawCell | undefined): { value: number; missing: boolean; invalid: boolean } {
  if (isBlank(c)) return { value: 0, missing: true, invalid: false };
  if (typeof c === 'number') {
    return Number.isInteger(c) && c >= 0 ? { value: c, missing: false, invalid: false } : { value: 0, missing: false, invalid: true };
  }
  const s = String(c).trim();
  if (/^\d+([.,]0+)?$/.test(s)) return { value: parseInt(s, 10), missing: false, invalid: false };
  return { value: 0, missing: false, invalid: true };
}

export const normalizeFlightNo = (s: string): string | null => s.replace(/\s+/g, '').toUpperCase() || null;
export const normalizeRouteCode = (s: string): string | null => s.replace(/[^A-Za-z]/g, '').toUpperCase() || null;

/** Campos que compõem a chave de negócio (configurável). */
export const DEFAULT_BUSINESS_KEY: (keyof NewRecord)[] = [
  'sentDate', 'flightDate', 'flightNo', 'route', 'time', 'reason',
  'qtySms', 'qtyEmail', 'qtyIvr', 'qtyWhatsapp', 'qtyOutbound',
  'handlerSmsEmail', 'handlerIvr', 'handlerWhatsapp', 'validator',
];

export function computeDedupKey(r: Omit<NewRecord, 'dedupKey'>, fields: (keyof NewRecord)[] = DEFAULT_BUSINESS_KEY): string {
  if (r.externalId) return `id:${r.externalId}`;
  const raw = fields.map((f) => String((r as Record<string, unknown>)[f] ?? '').toLowerCase()).join('|');
  return `bk:${createHash('sha1').update(raw).digest('hex')}`;
}

export interface ParseOptions {
  businessKey?: (keyof NewRecord)[];
}

export function parseGrid(grid: Grid, det: HeaderDetection, opts: ParseOptions = {}): { rows: ParsedRow[]; summary: ParseSummary } {
  const rows: ParsedRow[] = [];
  const m = det.mapping;
  const get = (r: RawCell[], f: FieldKey): RawCell | undefined => (m[f] === undefined ? undefined : r[m[f]!]);
  const colName = (f: FieldKey): string => det.columns.find((c) => c.index === m[f])?.label || FIELD_LABELS[f];

  for (let i = det.dataStartRow; i < grid.length; i++) {
    const r = grid[i] ?? [];
    const rowNo = i + 1;
    if (r.every(isBlank)) {
      rows.push({ row: rowNo, status: 'ignored', issues: [] });
      continue;
    }
    const issues: Issue[] = [];
    const missing: FieldKey[] = [];
    const err = (field: FieldKey, message: string, raw: RawCell | undefined) =>
      issues.push({ row: rowNo, column: colName(field), field, severity: 'error', message, rawValue: cellText(raw) || null });
    const warn = (field: FieldKey, message: string, raw?: RawCell | undefined) =>
      issues.push({ row: rowNo, column: colName(field), field, severity: 'warning', message, rawValue: cellText(raw) || null });

    // datas
    const sent = parseDateCell(get(r, 'sentDate'));
    if (sent.blank) err('sentDate', 'Data de envio em falta', undefined);
    else if (!sent.iso) err('sentDate', 'Data de envio inválida (esperado DD/MM/AAAA)', get(r, 'sentDate'));
    let flightDate: string | null = null;
    if (m.flightDate !== undefined) {
      const fd = parseDateCell(get(r, 'flightDate'));
      if (fd.blank) missing.push('flightDate');
      else if (!fd.iso) { warn('flightDate', 'Data de voo inválida (esperado DD/MM/AAAA)', get(r, 'flightDate')); missing.push('flightDate'); }
      else flightDate = fd.iso;
    }

    // motivo: ausente ou inválido → «Sem motivo identificado» (nunca se atribui um motivo por palpite)
    const reasonRaw = cellText(get(r, 'reason'));
    const reasonCanon = canonicalReason(reasonRaw);
    const reasonOk = (REASONS as readonly string[]).includes(reasonCanon);
    if (!reasonOk) warn('reason', reasonRaw ? 'Motivo não reconhecido — registo mantido em «Sem motivo identificado» para validação' : 'Motivo em falta — registo mantido em «Sem motivo identificado» para validação', get(r, 'reason'));

    // quantidades
    const qty: Record<string, number> = {};
    let anyQtyProvided = false;
    for (const f of QTY_FIELDS) {
      if (m[f] === undefined) { qty[f] = 0; continue; }
      const q = parseQty(get(r, f));
      if (q.invalid) err(f, 'Quantidade inválida (esperado inteiro ≥ 0)', get(r, f));
      if (q.missing) { missing.push(f); warn(f, 'Quantidade vazia — tratada como 0 no cálculo', undefined); }
      else anyQtyProvided = true;
      qty[f] = q.value;
    }
    if (!anyQtyProvided && !issues.some((x) => x.severity === 'error')) {
      issues.push({ row: rowNo, column: null, field: null, severity: 'warning', message: 'Nenhuma quantidade preenchida nesta linha', rawValue: null });
    }

    // texto
    const flightNoTxt = cellText(get(r, 'flightNo'));
    const flightNo = flightNoTxt ? normalizeFlightNo(flightNoTxt) : null;
    if (!flightNo) missing.push('flightNo');
    const routeTxt = cellText(get(r, 'route'));
    const route = routeTxt ? normalizeRouteCode(routeTxt) : null;
    if (!route) { missing.push('route'); }
    const t = parseTimeCell(get(r, 'time'));
    if (t.blank) missing.push('time');
    else if (!t.value) { warn('time', 'Horário inválido', get(r, 'time')); missing.push('time'); }
    const name = (f: FieldKey): string | null => cellText(get(r, f)) || null;
    const handlerSmsEmail = name('handlerSmsEmail');
    const handlerIvr = name('handlerIvr');
    const handlerWhatsapp = name('handlerWhatsapp');
    const validator = name('validator');

    if (issues.some((x) => x.severity === 'error')) {
      rows.push({ row: rowNo, status: 'rejected', issues });
      continue;
    }

    const base: Omit<NewRecord, 'dedupKey'> = {
      sentDate: sent.iso!,
      flightDate,
      flightNo,
      route,
      time: t.value,
      reason: reasonOk ? reasonCanon : NO_REASON,
      reasonRaw,
      qtySms: qty.qtySms!, qtyEmail: qty.qtyEmail!, qtyIvr: qty.qtyIvr!, qtyWhatsapp: qty.qtyWhatsapp!, qtyOutbound: qty.qtyOutbound!,
      handlerSmsEmail, handlerIvr, handlerWhatsapp, validator,
      externalId: name('externalId'),
      missingFields: [...new Set(missing)],
      validationStatus: missing.length ? 'INCOMPLETE' : 'COMPLETE',
      sourceRow: rowNo,
    };
    rows.push({ row: rowNo, status: 'valid', record: { ...base, dedupKey: computeDedupKey(base, opts.businessKey) }, issues });
  }
  return { rows, summary: summarize(rows) };
}

export function summarize(rows: ParsedRow[]): ParseSummary {
  const count = (s: RowStatus) => rows.filter((r) => r.status === s).length;
  return {
    total: rows.length,
    valid: count('valid'),
    rejected: count('rejected'),
    ignored: count('ignored'),
    duplicates: count('duplicate'),
    suspected: count('suspected_duplicate'),
    warnings: rows.reduce((a, r) => a + r.issues.filter((i) => i.severity === 'warning').length, 0),
  };
}

/**
 * Marca duplicados.
 *  - Com identificador único: já existente na BD → 'duplicate' (idempotência; ignorado).
 *  - Sem identificador (chave de negócio): já existente na BD, ou repetido no mesmo ficheiro →
 *    'suspected_duplicate' (NÃO é eliminado automaticamente; o utilizador decide).
 */
export function markDuplicates(rows: ParsedRow[], existingKeys: Set<string>): ParsedRow[] {
  const seen = new Set<string>();
  for (const r of rows) {
    if (r.status !== 'valid' || !r.record) continue;
    const key = r.record.dedupKey;
    const isId = key.startsWith('id:');
    if (existingKeys.has(key) || seen.has(key)) {
      r.status = isId ? 'duplicate' : 'suspected_duplicate';
      r.issues.push({
        row: r.row, column: null, field: null, severity: 'warning', rawValue: null,
        message: isId
          ? 'Identificador já importado — linha ignorada (idempotência)'
          : existingKeys.has(key)
            ? 'Possível duplicado de um registo já existente — rever'
            : 'Linha idêntica a outra do mesmo ficheiro — rever',
      });
    }
    seen.add(key);
  }
  return rows;
}
