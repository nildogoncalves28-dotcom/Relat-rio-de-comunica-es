import { collapseSpaces, normalizeText } from '../../utils/text.ts';
import { QTY_FIELDS, REQUIRED_FIELDS, channelFieldOf, matchField } from './fields.ts';
import type { FieldKey } from './fields.ts';

export type RawCell = string | number | boolean | Date | null;
export type Grid = RawCell[][];

export interface HeaderDetection {
  ok: boolean;
  /** índice (0-based) da primeira linha de cabeçalho */
  headerRow: number;
  /** 1 ou 2 níveis de cabeçalho */
  levels: 1 | 2;
  /** índice (0-based) da primeira linha de dados */
  dataStartRow: number;
  mapping: Partial<Record<FieldKey, number>>;
  /** colunas existentes, para o ecrã de mapeamento manual */
  columns: { index: number; label: string; field: FieldKey | null }[];
  missingRequired: FieldKey[];
}

const text = (c: RawCell | undefined): string => (c === null || c === undefined ? '' : collapseSpaces(c instanceof Date ? '' : c));

interface Attempt {
  mapping: Partial<Record<FieldKey, number>>;
  labels: string[];
  fields: (FieldKey | null)[];
  score: number;
}

function mapColumns(top: RawCell[], sub: RawCell[] | null, width: number, extra: Partial<Record<FieldKey, string[]>>): Attempt {
  const mapping: Partial<Record<FieldKey, number>> = {};
  const labels: string[] = [];
  const fields: (FieldKey | null)[] = [];
  let lastTop = '';
  for (let c = 0; c < width; c++) {
    const t = text(top[c]);
    const s = sub ? text(sub[c]) : '';
    // células unidas podem vir vazias à direita da primeira: propaga o título do grupo
    if (t) lastTop = t;
    const groupTop = t || (s ? lastTop : '');
    let field: FieldKey | null = null;
    if (sub && s) {
      const groupIsContacts = /contacto/.test(normalizeText(groupTop)) || !t;
      field =
        (groupIsContacts ? channelFieldOf(normalizeText(s)) : null) ??
        matchField(s, extra) ??
        matchField(`${groupTop} ${s}`, extra) ??
        (t ? matchField(t, extra) : null);
    } else {
      field = matchField(t, extra);
    }
    labels.push(sub && s ? (t || groupTop ? `${groupTop} › ${s}` : s) : t);
    if (field && mapping[field] === undefined) {
      mapping[field] = c;
      fields.push(field);
    } else fields.push(null);
  }
  return { mapping, labels, fields, score: Object.keys(mapping).length };
}

export interface DetectOptions {
  extraAliases?: Partial<Record<FieldKey, string[]>>;
  /** Substitui a detecção automática (mapeamento manual): campo → índice de coluna. */
  forcedMapping?: Partial<Record<FieldKey, number>>;
  forcedHeaderRow?: number;
  forcedLevels?: 1 | 2;
  maxScanRows?: number;
}

function finish(grid: Grid, headerRow: number, levels: 1 | 2, att: Attempt, forced?: Partial<Record<FieldKey, number>>): HeaderDetection {
  const mapping = forced && Object.keys(forced).length ? { ...forced } : att.mapping;
  const missingRequired: FieldKey[] = REQUIRED_FIELDS.filter((f) => mapping[f] === undefined);
  const hasQty = QTY_FIELDS.some((f) => mapping[f] !== undefined);
  const byCol = new Map<number, FieldKey>();
  for (const [f, i] of Object.entries(mapping) as [FieldKey, number][]) byCol.set(i, f);
  return {
    ok: missingRequired.length === 0 && hasQty,
    headerRow,
    levels,
    dataStartRow: headerRow + levels,
    mapping,
    columns: att.labels.map((label, index) => ({ index, label, field: byCol.get(index) ?? null })),
    missingRequired: hasQty ? missingRequired : [...missingRequired],
  };
}

/** Reconhece cabeçalhos de 1 ou 2 níveis (células unidas, espaços, acentos, maiúsculas). */
export function detectHeaders(grid: Grid, opts: DetectOptions = {}): HeaderDetection {
  const extra = opts.extraAliases ?? {};
  const width = grid.reduce((m, r) => Math.max(m, r.length), 0);
  const scan = Math.min(grid.length, opts.maxScanRows ?? 30);

  if (opts.forcedHeaderRow !== undefined) {
    const r = opts.forcedHeaderRow;
    const levels = opts.forcedLevels ?? 1;
    const att = mapColumns(grid[r] ?? [], levels === 2 ? (grid[r + 1] ?? []) : null, width, extra);
    return finish(grid, r, levels, att, opts.forcedMapping);
  }

  let best: { r: number; levels: 1 | 2; att: Attempt } | null = null;
  for (let r = 0; r < scan; r++) {
    const one = mapColumns(grid[r] ?? [], null, width, extra);
    if (!best || one.score > best.att.score) best = { r, levels: 1, att: one };
    if (r + 1 < grid.length) {
      const two = mapColumns(grid[r] ?? [], grid[r + 1] ?? [], width, extra);
      if (two.score > best.att.score) best = { r, levels: 2, att: two };
    }
  }
  if (!best) return { ok: false, headerRow: 0, levels: 1, dataStartRow: 1, mapping: {}, columns: [], missingRequired: [...REQUIRED_FIELDS] };
  return finish(grid, best.r, best.levels, best.att, opts.forcedMapping);
}
