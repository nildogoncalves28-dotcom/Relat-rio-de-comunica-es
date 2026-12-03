import { useEffect, useMemo, useRef, useState } from 'react';
import { FilterBar } from '../filters/FilterBar';
import { useReport } from '../hooks/useReport';
import { useAuth } from '../hooks/useAuth';
import { Btn, Card, ErrorBox, Loading } from '../components/ui';
import { api } from '../services/api';
import { CATEGORIES, CHANNEL_LABEL } from '../types/report';
import type { Category, ChannelRow, Report } from '../types/report';
import { fmtDate, fmtInt, fmtPct } from '../utils/format';

/** E-mail padronizado: estrutura fixa (Semana Atual → … → Saldo principal), só com dados reais, gráficos em PNG para colar no Outlook. */
const EO = ['Alteração de Horário', 'Cancelamento', 'Confirmação de Embarque', 'Reacomodação'];
const NR = 'Sem motivo identificado';
const EL = (m: string) => (m === 'Alteração de Horário' ? 'Alteração' : m);
const PLU: Record<Category, string> = { 'Doméstico': 'domésticas', Regional: 'regionais', Internacional: 'internacionais', 'Não classificado': 'sem classificação' };
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const PAL = ['#ea580c', '#475569', '#94a3b8'];

function canvasUrl(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void): string {
  const c = document.createElement('canvas');
  c.width = w * 2; c.height = h * 2;
  const x = c.getContext('2d')!;
  x.scale(2, 2); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.font = '11px Arial, sans-serif';
  draw(x);
  return c.toDataURL('image/png');
}
export function groupedChart(rows: [string, number, number, number][], names: string[]): string {
  const W = 640, H = 280, m = 44;
  return canvasUrl(W, H, (x) => {
    const mx = Math.max(1, ...rows.flatMap((r) => [r[1], r[2], r[3]])), gw = (W - m - 10) / rows.length, bw = gw / 4;
    x.strokeStyle = '#e2e8f0'; x.fillStyle = '#64748b'; x.textAlign = 'right';
    [0, 0.5, 1].forEach((f) => { const y = H - 44 - (H - 70) * f; x.beginPath(); x.moveTo(m, y); x.lineTo(W, y); x.stroke(); x.fillText(fmtInt(Math.round(mx * f)), m - 4, y + 4); });
    rows.forEach((r, i) => {
      names.forEach((_, j) => {
        const v = r[j + 1] as number, hh = ((H - 70) * v) / mx;
        x.fillStyle = PAL[j]!; x.fillRect(m + i * gw + bw * (j + 0.5), H - 44 - hh, bw * 0.9, hh);
        if (v) { x.fillStyle = '#334155'; x.textAlign = 'center'; x.fillText(fmtInt(v), m + i * gw + bw * (j + 0.95), H - 48 - hh); }
      });
      x.fillStyle = '#334155'; x.textAlign = 'center'; x.fillText(r[0], m + i * gw + gw / 2, H - 28);
    });
    names.forEach((l, j) => { x.fillStyle = PAL[j]!; x.fillRect(m + j * 130, H - 14, 10, 10); x.fillStyle = '#334155'; x.textAlign = 'left'; x.fillText(l, m + j * 130 + 14, H - 5); });
  });
}
export function barsChart(items: [string, number][], color: string): string {
  const rh = 24, W = 640, H = Math.max(60, items.length * rh + 20);
  return canvasUrl(W, H, (x) => {
    const lw = 190, mx = Math.max(1, ...items.map((i) => i[1]));
    items.forEach(([l, v], i) => {
      const y = 10 + i * rh, w = Math.max(2, ((W - lw - 70) * v) / mx);
      x.fillStyle = '#334155'; x.textAlign = 'right'; x.fillText(l.length > 28 ? `${l.slice(0, 27)}…` : l, lw - 6, y + 13);
      x.fillStyle = color; x.fillRect(lw, y + 2, w, 16);
      x.fillStyle = '#334155'; x.textAlign = 'left'; x.fillText(fmtInt(v), lw + w + 4, y + 14);
    });
  });
}

/** Texto da Nota: só contagens reais (nunca afirma que passageiros foram reacomodados; só quantas reacomodações foram registadas). */
export function notaAuto(r: Report): string {
  const c = r.occurrences, per = `${fmtDate(r.periods.current.start)} a ${fmtDate(r.periods.current.end)}`;
  let t: string;
  if (!c.cancellations) t = `Durante o período em análise (${per}), não se registaram cancelamentos.`;
  else {
    const cats = CATEGORIES.filter((k) => c.byCategory[k]).map((k) => `${c.byCategory[k]} nas rotas ${PLU[k]}`);
    t = `Durante o período em análise (${per}), registaram-se ${c.cancellations} ${c.cancellations === 1 ? 'cancelamento' : 'cancelamentos'} (${cats.join(', ')}).`;
    if (c.routes.length) t += ` Os percursos com mais cancelamentos foram ${c.routes.slice(0, 3).map(([n, k]) => `${n} (${k})`).join(', ')}.`;
    if (c.flights.length) t += ` Os voos com mais cancelamentos foram ${c.flights.slice(0, 5).map(([n, k]) => `${n} (${k})`).join(', ')}.`;
  }
  if (c.reaccommodations) t += ` No mesmo período, foram registadas ${c.reaccommodations} ${c.reaccommodations === 1 ? 'reacomodação' : 'reacomodações'}.`;
  return t;
}

export interface EmailImages { canal: string; top: string | null }
export function buildEmailHtml(r: Report, nota: string, saldo: string, img: EmailImages, editable: boolean): string {
  const TD = 'style="border-bottom:1px solid #e2e8f0;padding:6px 8px;white-space:normal;text-align:', TH = 'style="background:#1f2937;color:#fff;padding:6px 8px;white-space:normal;text-align:';
  const tb = (hd: string[], rows: string[][], foot?: string[]) => `<table style="border-collapse:collapse;width:100%;font:12px Arial,sans-serif;margin:4px 0 14px"><tr>${hd.map((x, i) => `<th ${TH}${i ? 'right' : 'left'}">${esc(x)}</th>`).join('')}</tr>${rows.map((row) => `<tr>${row.map((x, i) => `<td ${TD}${i ? 'right' : 'left'}">${x}</td>`).join('')}</tr>`).join('')}${foot ? `<tr>${foot.map((x, i) => `<td style="background:#f1f5f9;padding:6px 8px;font-weight:bold;text-align:${i ? 'right' : 'left'}">${x}</td>`).join('')}</tr>` : ''}</table>`;
  const H = (t: string) => `<p style="font:bold 14px Arial,sans-serif;margin:16px 0 4px;color:#0f172a">${t}</p>`;
  const rs = EO.filter((m) => r.reasons.includes(m)).concat(r.reasons.includes(NR) ? [NR] : []);
  const week = (w: Report['weeks']['current']) => tb(['Dia', ...rs.map(EL), 'Total diário'], w.rows.map((d) => [`${d.label} ${fmtDate(d.date)}`, ...rs.map((m) => fmtInt(d.byReason[m] ?? 0)), `<b>${fmtInt(d.records)}</b>`]), ['Total semanal', ...rs.map((m) => fmtInt(w.totals.byReason[m] ?? 0)), fmtInt(w.totals.records)]);
  const vrows = [...rs.map((m) => r.variations.records.find((x) => x.label === m)), r.variations.records.find((x) => x.label === 'Total de registos')].filter((x): x is NonNullable<typeof x> => !!x);
  const cats = CATEGORIES.filter((k) => k !== 'Não classificado' || r.routesInfo.current.byCategory[k].records > 0);
  const by = r.routesInfo.current.byCategory;
  let h = '<div style="font:14px/1.5 Arial,sans-serif;color:#0f172a;max-width:700px">';
  h += H('Semana Atual:') + week(r.weeks.current) + H('Semana Passada:') + week(r.weeks.last) + H('Semana Homóloga:') + week(r.weeks.homologous);
  h += H('Variação de períodos homólogos:') + tb(['Motivo de Contacto', 'Semana Atual', 'Semana Passada', 'Semana Homóloga', 'Variação absoluta vs Passada', 'Variação % vs Passada', 'Variação absoluta vs Homóloga', 'Variação % vs Homóloga'], vrows.map((x) => [esc(x.label === 'Total de registos' ? 'Total' : EL(x.label)), fmtInt(x.current), fmtInt(x.last), fmtInt(x.homologous), fmtInt(x.vsLast.absolute), fmtPct(x.vsLast.percent), fmtInt(x.vsHomologous.absolute), fmtPct(x.vsHomologous.percent)]));
  h += H('Informações por percursos:') + tb(['Motivo de Contacto', ...cats], rs.map((m) => [esc(EL(m)), ...cats.map((k) => fmtInt(by[k].byReason[m] ?? 0))]), ['Total', ...cats.map((k) => fmtInt(rs.reduce((q, m) => q + (by[k].byReason[m] ?? 0), 0)))]);
  h += H('Comunicação por canal:') + `<img src="${img.canal}" width="640" alt="Gráfico" style="max-width:100%;height:auto;display:block;margin:4px 0 14px">`;
  h += H('Top 10 das Rotas:') + (img.top ? `<img src="${img.top}" width="640" alt="Gráfico" style="max-width:100%;height:auto;display:block;margin:4px 0 14px">` : '<p style="font:13px Arial,sans-serif;margin:4px 0 14px">Sem rotas identificadas no período.</p>');
  const ed = editable ? ' id="notaBlk" contenteditable="true" title="Texto editável" style="outline:1px dashed #94a3b8;outline-offset:3px;font:13px/1.55 Arial,sans-serif;margin:4px 0 14px;white-space:pre-wrap"' : ' style="font:13px/1.55 Arial,sans-serif;margin:4px 0 14px;white-space:pre-wrap"';
  h += `<p style="font:bold 14px Arial,sans-serif;margin:16px 0 4px">Nota:</p><div${ed}>${esc(nota)}</div>`;
  h += `<p style="font:bold 15px Arial,sans-serif;margin:18px 0 0;padding-top:10px;border-top:2px solid #cbd5e1">Saldo principal: ${esc(saldo)} UTT</p></div>`;
  return h;
}

export function EmailPage() {
  const { report, loading, error } = useReport();
  const { user } = useAuth();
  const canEditSaldo = !!user?.permissions.includes('export');
  const [saldo, setSaldo] = useState('1019899.25');
  const [msg, setMsg] = useState<string | null>(null);
  const [, bump] = useState(0);
  const nota = useRef<string | null>(null); // nota editada (não provoca nova renderização ao escrever)

  useEffect(() => { api.get<{ saldo: string }>('/config/email').then((r) => setSaldo(r.saldo)).catch(() => undefined); }, []);

  const imgs = useMemo<EmailImages | null>(() => {
    if (!report) return null;
    return {
      canal: groupedChart(report.channels.map((c: ChannelRow) => [CHANNEL_LABEL[c.channel], c.current, c.last, c.homologous]), ['Semana Atual', 'Semana Passada', 'Semana Homóloga']),
      top: report.topRoutes.rows.length ? barsChart(report.topRoutes.rows.map((t) => [t.route, t.records]), '#475569') : null,
    };
  }, [report]);

  const preview = useMemo(() => (report && imgs ? buildEmailHtml(report, nota.current ?? notaAuto(report), saldo, imgs, true) : ''), [report, imgs, saldo, nota.current === null]); // eslint-disable-line react-hooks/exhaustive-deps
  const subject = report ? `Relatório de comunicações outbound — semana ${fmtDate(report.periods.current.start)} a ${fmtDate(report.periods.current.end)}` : '';
  const cleanHtml = () => buildEmailHtml(report!, nota.current ?? notaAuto(report!), saldo, imgs!, false);

  const copyEmail = async () => {
    const html = cleanHtml(), tmp = document.createElement('div'); tmp.innerHTML = html;
    try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([tmp.innerText], { type: 'text/plain' }) })]); setMsg('E-mail copiado. Cole no corpo da mensagem do Outlook.'); }
    catch { setMsg('Não foi possível copiar automaticamente: use «Descarregar .html» e abra o ficheiro.'); }
  };
  const copyChart = async (url: string | null, nome: string) => {
    if (!url) return;
    try { const blob = await (await fetch(url)).blob(); await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); setMsg(`Gráfico «${nome}» copiado como imagem. Cole no Outlook (Ctrl+V).`); }
    catch { Object.assign(document.createElement('a'), { href: url, download: `${nome}.png` }).click(); setMsg('Não foi possível copiar para a área de transferência: descarreguei o gráfico em PNG.'); }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([`<!doctype html><meta charset="utf-8"><title>${esc(subject)}</title>${cleanHtml()}`], { type: 'text/html' }));
    Object.assign(document.createElement('a'), { href: url, download: `email-relatorio-${report!.periods.referenceDate}.html` }).click(); URL.revokeObjectURL(url);
  };
  const saveSaldo = () => { if (canEditSaldo) api.put('/config/email', { saldo }).catch((e: Error) => setMsg(e.message)); };

  return (
    <div>
      <h1 className="mb-3 text-xl font-bold">E-mail padronizado</h1>
      <FilterBar />
      {error && <ErrorBox message={error} />}
      {loading && !report && <Loading />}
      {report && imgs && (
        <Card title="Pré-visualização">
          <p className="mb-3 text-xs text-slate-500">Estrutura fixa: Semana Atual, Semana Passada, Semana Homóloga, Variação de períodos homólogos, Informações por percursos, Comunicação por canal, Top 10 das Rotas, Nota e Saldo principal. A Nota é editável (clique no texto). O saldo não existe na base de dados operacional: é o valor indicado abaixo.</p>
          <div className="mb-2 flex flex-wrap items-end gap-2">
            <label className="text-xs">Saldo principal (UTT)<input value={saldo} onChange={(e) => setSaldo(e.target.value)} onBlur={saveSaldo} disabled={!canEditSaldo} inputMode="decimal" className="mt-1 block w-36 rounded-lg border border-slate-300 px-2 py-1 text-sm" /></label>
            <Btn onClick={() => void copyEmail()}>Copiar e-mail</Btn>
            <Btn variant="ghost" onClick={() => void copyChart(imgs.canal, 'Comunicação por canal')}>Copiar gráfico: Comunicação por canal</Btn>
            <Btn variant="ghost" disabled={!imgs.top} onClick={() => void copyChart(imgs.top, 'Top 10 das Rotas')}>Copiar gráfico: Top 10 das Rotas</Btn>
            <Btn variant="ghost" onClick={() => void navigator.clipboard.writeText(subject).then(() => setMsg('Assunto copiado.'))}>Copiar assunto</Btn>
            <Btn variant="ghost" onClick={download}>Descarregar .html</Btn>
            {nota.current !== null && <Btn variant="ghost" onClick={() => { nota.current = null; bump((n) => n + 1); }}>Repor nota automática</Btn>}
          </div>
          {msg && <p className="mb-2 text-xs text-slate-600" role="status">{msg}</p>}
          <p className="mb-2 text-sm"><b>Assunto:</b> {subject}</p>
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white p-4" onInput={(e) => { const t = e.target as HTMLElement; if (t.id === 'notaBlk') nota.current = t.innerText; }} dangerouslySetInnerHTML={{ __html: preview }} />
        </Card>
      )}
    </div>
  );
}
