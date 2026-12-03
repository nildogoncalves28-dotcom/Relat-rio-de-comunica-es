import ExcelJS from 'exceljs';
import type { Report, Variation, VariationRow } from '../analytics/compute.ts';
import { CHANNELS, ROUTE_CATEGORIES } from '../analytics/types.ts';
import { formatBr } from '../../utils/dates.ts';

const pct = (v: Variation) => (v.percent === null ? 'N/A' : v.percent / 100);

function head(ws: ExcelJS.Worksheet, cols: string[]) {
  const row = ws.addRow(cols);
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } };
}
const title = (ws: ExcelJS.Worksheet, t: string) => { ws.addRow([t]).font = { bold: true }; };

/** Exportação a partir do MESMO relatório calculado (registos = contagem de linhas; mensagens = soma). */
export async function reportToExcel(r: Report): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Relatório de Comunicações';
  const per = (p: { start: string; end: string }) => `${formatBr(p.start)} – ${formatBr(p.end)}`;

  const weekSheet = (name: string, key: 'current' | 'last' | 'homologous') => {
    const w = r.weeks[key];
    const ws = wb.addWorksheet(name);
    ws.columns = [{ width: 30 }, ...Array(8).fill({ width: 20 })];
    title(ws, `${name}: ${per(w.period)}`);
    ws.addRow([]);
    title(ws, 'Número de registos por motivo de contacto (contagem de linhas)');
    head(ws, ['Dia', ...w.reasons, 'Total de registos']);
    for (const d of w.rows) ws.addRow([`${d.label} (${formatBr(d.date)})`, ...w.reasons.map((x) => d.byReason[x] ?? 0), d.records]);
    ws.addRow(['Total semanal', ...w.reasons.map((x) => w.totals.byReason[x] ?? 0), w.totals.records]).font = { bold: true };
    ws.addRow([]);
    title(ws, 'Quantidade de mensagens por canal (soma das quantidades)');
    head(ws, ['Dia', ...CHANNELS, 'Total de mensagens']);
    for (const d of w.rows) ws.addRow([`${d.label} (${formatBr(d.date)})`, ...CHANNELS.map((c) => d.byChannel[c]), d.messages]);
    ws.addRow(['Total semanal', ...CHANNELS.map((c) => w.totals.byChannel[c]), w.totals.messages]).font = { bold: true };
  };
  weekSheet('1 Semana Actual', 'current');
  weekSheet('2 Semana Passada', 'last');
  weekSheet('3 Semana Homóloga', 'homologous');

  const v = wb.addWorksheet('4 Variação');
  v.columns = [{ width: 28 }, ...Array(7).fill({ width: 20 })];
  const vtable = (label: string, first: string, rows: VariationRow[]) => {
    title(v, label);
    head(v, [first, 'Semana Actual', 'Semana Passada', 'Semana Homóloga', 'Var. abs. vs Passada', 'Var. % vs Passada', 'Var. abs. vs Homóloga', 'Var. % vs Homóloga']);
    for (const x of rows) {
      const row = v.addRow([x.label, x.current, x.last, x.homologous, x.vsLast.absolute, pct(x.vsLast), x.vsHomologous.absolute, pct(x.vsHomologous)]);
      row.getCell(6).numFmt = '0.00%'; row.getCell(8).numFmt = '0.00%';
    }
    v.addRow([]);
  };
  vtable('Número de registos por motivo (contagem de linhas)', 'Motivo', r.variations.records);
  vtable('Quantidade de mensagens por canal (soma)', 'Canal', r.variations.messages);

  const p = wb.addWorksheet('5 Percursos');
  p.columns = [{ width: 28 }, ...Array(6).fill({ width: 22 })];
  for (const [label, t] of [['Semana Actual', r.routesInfo.current], ['Semana Passada', r.routesInfo.last], ['Semana Homóloga', r.routesInfo.homologous]] as const) {
    title(p, `${label} — registos por categoria e motivo (contagem de linhas)`);
    head(p, ['Categoria', ...r.routesInfo.reasons, 'Total de registos']);
    for (const c of ROUTE_CATEGORIES) p.addRow([c, ...r.routesInfo.reasons.map((x) => t.byCategory[c].byReason[x] ?? 0), t.byCategory[c].records]);
    p.addRow([]);
  }
  if (r.routesInfo.unclassified.length) {
    title(p, 'Percursos não classificados (para revisão)');
    head(p, ['Percurso', 'Registos', 'Mensagens', 'Motivo']);
    r.routesInfo.unclassified.forEach((u) => p.addRow([u.route, u.records, u.messages, u.why]));
  }

  const c = wb.addWorksheet('6 Canais');
  c.columns = [{ width: 18 }, ...Array(3).fill({ width: 20 })];
  title(c, 'Quantidade de mensagens por canal (soma das quantidades)');
  head(c, ['Canal', 'Semana Actual', 'Semana Passada', 'Semana Homóloga']);
  r.channels.forEach((x) => c.addRow([x.channel, x.current, x.last, x.homologous]));

  const a = wb.addWorksheet('7 Assistentes');
  a.columns = [{ width: 30 }, ...Array(14).fill({ width: 18 })];
  title(a, 'Comunicações por assistente (contagem de linhas: cada linha válida vale 1 para o responsável da linha)');
  head(a, ['Assistente', 'Posição', 'Linhas actual', 'Passada', 'Homóloga', 'Var. vs passada', '% do total', ...r.assistants.reasons.map((x) => `${x} (linhas)`), 'Motivo mais comunicado', 'Rota mais comunicada', 'Linhas da rota']);
  for (const x of r.assistants.rows) {
    const row = a.addRow([x.assistant, x.rank, x.current, x.last, x.homologous, pct(x.vsLast), x.shareCurrent / 100, ...r.assistants.reasons.map((k) => x.byReason[k] ?? 0), x.topReason ?? '—', x.topRoute?.route ?? '—', x.topRoute?.records ?? 0]);
    row.getCell(6).numFmt = '0.00%'; row.getCell(7).numFmt = '0.00%';
  }
  const tot = a.addRow(['Total (com assistente)', '', r.assistants.totalCurrent, '', '', '', 1]);
  tot.font = { bold: true }; tot.getCell(7).numFmt = '0.00%';
  a.addRow([]);
  a.addRow(['Linhas sem assistente identificado (semana actual)', r.assistants.unidentifiedRecordsCurrent]);
  a.addRow(['Linhas com mais de um responsável (contadas para o primeiro)', r.assistants.conflictRecordsCurrent]);

  const t = wb.addWorksheet('8 Top 10 Rotas');
  t.columns = [{ width: 10 }, { width: 28 }, ...Array(10).fill({ width: 20 })];
  title(t, 'Linhas por rota (contagem de linhas com rota identificada)');
  head(t, ['Posição', 'Rota', 'Linhas', ...r.topRoutes.reasons.map((x) => `${x} (linhas)`), 'Semana passada', 'Var. abs.', 'Var. %', '% das linhas com rota']);
  const n = r.topRoutes.reasons.length, pctCol = 4 + n + 3;
  for (const x of r.topRoutes.rows) {
    const row = t.addRow([x.position, x.route, x.records, ...r.topRoutes.reasons.map((k) => x.byReason[k] ?? 0), x.last, x.vsLast.absolute, pct(x.vsLast), x.shareCurrent / 100]);
    row.getCell(pctCol).numFmt = '0.00%'; row.getCell(pctCol + 1).numFmt = '0.00%';
  }
  const rest = t.addRow(['', 'Restantes rotas', r.topRoutes.restOfRoutes.records, ...r.topRoutes.reasons.map(() => ''), '', '', '', r.topRoutes.restOfRoutes.shareCurrent / 100]);
  rest.getCell(pctCol + 1).numFmt = '0.00%';
  const first = 3, lastRow = t.rowCount; // total = soma das quotas (fórmula): deve dar sempre 100,00%
  const col = String.fromCharCode(64 + pctCol + 1);
  const total = t.addRow(['', 'Total de linhas com rota', { formula: `SUM(C${first}:C${lastRow})` }, ...r.topRoutes.reasons.map(() => ''), '', '', '', { formula: `SUM(${col}${first}:${col}${lastRow})` }]);
  total.font = { bold: true }; total.getCell(pctCol + 1).numFmt = '0.00%';
  t.addRow([]);
  t.addRow(['Linhas sem rota identificada (fora do cálculo da percentagem)', r.topRoutes.withoutRoute.records]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
