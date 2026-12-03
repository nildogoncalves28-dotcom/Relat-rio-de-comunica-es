import ExcelJS from 'exceljs';
import { parse } from 'csv-parse/sync';
import type { Grid, RawCell } from './headers.ts';

function cellValue(v: ExcelJS.CellValue): RawCell {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    const o = v as unknown as Record<string, unknown>;
    if (Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((t) => t.text).join('');
    if ('result' in o) return cellValue(o.result as ExcelJS.CellValue);
    if ('text' in o) return String(o.text);
    if ('error' in o) return null;
    return null;
  }
  return v as RawCell;
}

export interface ReadResult {
  grid: Grid;
  sheetName: string | null;
  sheets: string[];
}

/** Lê Excel preservando células unidas (o ExcelJS devolve o valor do "master" nas células unidas). */
export async function readExcel(buffer: Buffer, sheet?: string): Promise<ReadResult> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheets = wb.worksheets.map((w) => w.name);
  const ws = (sheet ? wb.getWorksheet(sheet) : undefined) ?? wb.worksheets[0];
  if (!ws) return { grid: [], sheetName: null, sheets };
  const grid: Grid = [];
  for (let r = 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const cells: RawCell[] = [];
    for (let c = 1; c <= ws.columnCount; c++) cells.push(cellValue(row.getCell(c).value));
    grid.push(cells);
  }
  return { grid, sheetName: ws.name, sheets };
}

export function readCsv(buffer: Buffer): ReadResult {
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const counts: [string, number][] = [[';', 0], [',', 0], ['\t', 0]].map(([d, _]) => [d as string, first.split(d as string).length - 1]);
  const delimiter = counts.sort((a, b) => b[1] - a[1])[0]![0];
  const records = parse(text, { delimiter, relax_column_count: true, skip_empty_lines: false }) as string[][];
  return { grid: records, sheetName: null, sheets: [] };
}

export async function readGrid(buffer: Buffer, filename: string, sheet?: string): Promise<ReadResult> {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.txt')) return readCsv(buffer);
  if (lower.endsWith('.xlsx')) return readExcel(buffer, sheet);
  throw new Error('Formato não suportado. Use .xlsx ou .csv.');
}
