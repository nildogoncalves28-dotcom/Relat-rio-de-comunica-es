import PDFDocument from 'pdfkit';
import type { Report, Variation } from '../analytics/compute.ts';
import { formatBr } from '../../utils/dates.ts';
import { CHANNELS } from '../analytics/types.ts';

const pct = (v: Variation) => (v.percent === null ? 'N/A' : `${v.percent.toFixed(2)}%`);

function table(doc: PDFKit.PDFDocument, head: string[], rows: (string | number)[][], widths: number[]) {
  const x0 = doc.page.margins.left;
  const draw = (cells: (string | number)[], bold: boolean) => {
    if (doc.y > doc.page.height - doc.page.margins.bottom - 24) doc.addPage();
    const y = doc.y;
    let x = x0;
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
    cells.forEach((c, i) => {
      doc.text(String(c), x + 2, y + 3, { width: widths[i]! - 4, height: 12, ellipsis: true, align: i === 0 ? 'left' : 'right' });
      x += widths[i]!;
    });
    doc.moveTo(x0, y + 15).lineTo(x0 + widths.reduce((a, b) => a + b, 0), y + 15).strokeColor('#d1d5db').stroke();
    doc.y = y + 16;
  };
  draw(head, true);
  rows.forEach((r) => draw(r, false));
  doc.moveDown(0.8);
}

export function reportToPdf(r: Report): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    const W = doc.page.width - 72;
    const h = (t: string) => { doc.moveDown(0.5).font('Helvetica-Bold').fontSize(12).fillColor('#111827').text(t); doc.moveDown(0.3); };
    const per = (p: { start: string; end: string }) => `${formatBr(p.start)} – ${formatBr(p.end)}`;

    doc.font('Helvetica-Bold').fontSize(16).text('Relatório de Comunicações Operacionais');
    doc.font('Helvetica').fontSize(9).fillColor('#4b5563').text(`Referência: ${formatBr(r.periods.referenceDate)} · Actual ${per(r.periods.current)} · Passada ${per(r.periods.last)} · Homóloga ${per(r.periods.homologous)}`);
    doc.fillColor('#111827');

    for (const [title, key] of [['1. Semana Actual', 'current'], ['2. Semana Passada', 'last'], ['3. Semana Homóloga', 'homologous']] as const) {
      const w = r.weeks[key];
      h(`${title} (${per(w.period)}) — Número de registos por motivo (contagem de linhas)`);
      const n = w.reasons.length + 2, first = 150, rest = (W - first) / (n - 1);
      table(doc, ['Dia', ...w.reasons, 'Total'], [...w.rows.map((d) => [d.label, ...w.reasons.map((x) => d.byReason[x] ?? 0), d.records]), ['Total semanal', ...w.reasons.map((x) => w.totals.byReason[x] ?? 0), w.totals.records]], [first, ...Array(n - 1).fill(rest)]);
      h('Quantidade de mensagens por canal (soma)');
      const m = CHANNELS.length + 2, restM = (W - first) / (m - 1);
      table(doc, ['Dia', ...CHANNELS, 'Total'], [...w.rows.map((d) => [d.label, ...CHANNELS.map((c) => d.byChannel[c]), d.messages]), ['Total semanal', ...CHANNELS.map((c) => w.totals.byChannel[c]), w.totals.messages]], [first, ...Array(m - 1).fill(restM)]);
    }

    for (const [label, rows, first] of [['4a. Variação — registos por motivo (contagem de linhas)', r.variations.records, 'Motivo'], ['4b. Variação — mensagens por canal (soma)', r.variations.messages, 'Canal']] as const) {
      h(label);
      table(doc, [first, 'Actual', 'Passada', 'Homóloga', 'Δ vs Passada', '% vs Passada', 'Δ vs Homóloga', '% vs Homóloga'],
        rows.map((x) => [x.label, x.current, x.last, x.homologous, x.vsLast.absolute, pct(x.vsLast), x.vsHomologous.absolute, pct(x.vsHomologous)]),
        [170, ...Array(7).fill((W - 170) / 7)]);
    }

    h('5. Informações por Percursos — registos (semana actual)');
    const cats = r.routesInfo.current.byCategory;
    table(doc, ['Categoria', ...r.routesInfo.reasons, 'Total de registos'],
      Object.entries(cats).map(([k, v]) => [k, ...r.routesInfo.reasons.map((x) => v.byReason[x] ?? 0), v.records]),
      [150, ...Array(r.routesInfo.reasons.length + 1).fill((W - 150) / (r.routesInfo.reasons.length + 1))]);

    h('6. Comunicação por Canal — mensagens (soma)');
    table(doc, ['Canal', 'Actual', 'Passada', 'Homóloga'], r.channels.map((c) => [c.channel, c.current, c.last, c.homologous]), [200, ...Array(3).fill(100)]);

    h('7. Comunicação por Assistentes — linhas (cada linha válida vale 1; semana actual)');
    table(doc, ['Assistente', 'Pos.', 'Linhas', 'Passada', 'Homóloga', '% total', 'Motivo mais comunicado', 'Rota mais comunicada'],
      r.assistants.rows.map((a) => [a.assistant, a.rank, a.current, a.last, a.homologous, `${a.shareCurrent.toFixed(2)}%`, a.topReason ?? '—', a.topRoute ? `${a.topRoute.route} (${a.topRoute.records})` : '—']),
      [130, 35, 55, 55, 65, 55, 160, 160]);
    doc.font('Helvetica').fontSize(8).text(`Linhas sem assistente identificado: ${r.assistants.unidentifiedRecordsCurrent} · linhas com mais de um responsável: ${r.assistants.conflictRecordsCurrent} · total com assistente: ${r.assistants.totalCurrent} (100.00%)`);

    h('8. Top 10 das Rotas — linhas com rota identificada (semana actual)');
    if (!r.topRoutes.rows.length) doc.font('Helvetica').fontSize(9).text('Sem rotas identificadas na semana actual.');
    else table(doc, ['Pos.', 'Rota', 'Linhas', 'Passada', 'Δ abs.', 'Δ %', '% das linhas com rota'],
      [...r.topRoutes.rows.map((x) => [x.position, x.route, x.records, x.last, x.vsLast.absolute, pct(x.vsLast), `${x.shareCurrent.toFixed(2)}%`]),
        ['—', 'Restantes rotas', r.topRoutes.restOfRoutes.records, '—', '—', '—', `${r.topRoutes.restOfRoutes.shareCurrent.toFixed(2)}%`],
        ['', 'Total de linhas com rota', r.topRoutes.totalWithRoute, '', '', '', '100.00%']],
      [45, 170, 70, 70, 70, 70, 120]);
    doc.font('Helvetica').fontSize(8).text(`Linhas sem rota identificada (fora do cálculo): ${r.topRoutes.withoutRoute.records}`);
    doc.end();
  });
}
