import { useState } from 'react';
import type { ReactNode } from 'react';
import { FilterBar } from '../filters/FilterBar';
import { useReport } from '../hooks/useReport';
import { Card, Empty, ErrorBox, Kpi, Loading, VarBadge } from '../components/ui';
import { DataTable } from '../tables/DataTable';
import type { Column } from '../tables/DataTable';
import { GroupedBarChart, HorizontalBarChart } from '../charts/Charts';
import { CATEGORIES, CHANNELS, CHANNEL_LABEL } from '../types/report';
import type { AssistantRow, ChannelRow, Report, TopRouteRow, UnclassifiedRoute, VariationRow, WeekTable } from '../types/report';
import { fmtDate, fmtInt, fmtPct, fmtPeriod } from '../utils/format';

function Gate({ title, children }: { title: string; children: (r: Report) => ReactNode }) {
  const { report, loading, error } = useReport();
  return (
    <div>
      <h1 className="mb-3 text-xl font-bold">{title}</h1>
      <FilterBar />
      {error && <ErrorBox message={error} />}
      {loading && !report && <Loading />}
      {report && <div className={loading ? 'opacity-60' : ''}>{children(report)}</div>}
    </div>
  );
}

const noData = (r: Report) => !(r.kpis.records.current || r.kpis.records.last || r.kpis.records.homologous || r.kpis.messages.current || r.kpis.messages.last || r.kpis.messages.homologous);
const Unit = ({ children }: { children: ReactNode }) => <p className="mb-2 text-xs text-slate-500">{children}</p>;
const U_REC = 'Número de registos por motivo de contacto — contagem de linhas operacionais válidas (cada linha vale 1, seja qual for o número de mensagens).';
const U_MSG = 'Quantidade de mensagens por canal — soma das quantidades registadas em cada canal (as linhas não são contadas).';

export function Overview() {
  return (
    <Gate title="Visão geral">
      {(r) => (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Kpi label="Registos operacionais — semana actual" value={fmtInt(r.kpis.records.current)} sub={<>{fmtPeriod(r.periods.current)} · vs passada <VarBadge v={r.kpis.records.vsLast} /></>} />
            <Kpi label="Mensagens registadas — semana actual" value={fmtInt(r.kpis.messages.current)} sub={<>vs passada <VarBadge v={r.kpis.messages.vsLast} /></>} />
            <Kpi label="Homóloga (registos · mensagens)" value={`${fmtInt(r.kpis.records.homologous)} · ${fmtInt(r.kpis.messages.homologous)}`} sub="semana homóloga" />
          </div>
          <p className="text-xs text-slate-500">Dois indicadores distintos que não se somam: <b>registos</b> = linhas válidas e não duplicadas; <b>mensagens</b> = soma das quantidades dos cinco canais. Não são passageiros nem contactos únicos.</p>
          {noData(r) ? <Empty text="Ainda não existem dados nestas três semanas. Importe uma BD ou altere a data de referência." /> : (
            <Card title="Mensagens por canal (soma)"><ChannelsChart r={r} /></Card>
          )}
        </div>
      )}
    </Gate>
  );
}

function WeekView({ w, reasons }: { w: WeekTable; reasons: string[] }) {
  return (
    <div className="space-y-5">
      <p className="text-xs text-slate-500">Semana operacional (segunda a domingo): {fmtPeriod(w.period)} · referência: Data de envio</p>
      <div className="overflow-x-auto">
        <h3 className="mb-1 font-semibold">Número de registos por motivo de contacto</h3><Unit>{U_REC}</Unit>
        <table className="w-full min-w-[560px] text-sm">
          <thead><tr className="border-b bg-slate-50 text-xs uppercase text-slate-600"><th className="px-3 py-2 text-left">Dia</th>{reasons.map((m) => <th key={m} className="px-3 py-2 text-right">{m}</th>)}<th className="px-3 py-2 text-right">Total de registos</th></tr></thead>
          <tbody>{w.rows.map((d) => (<tr key={d.date} className="border-b"><td className="px-3 py-2">{d.label} <span className="text-xs text-slate-400">{fmtDate(d.date)}</span></td>{reasons.map((m) => <td key={m} className="px-3 py-2 text-right tabular-nums">{fmtInt(d.byReason[m] ?? 0)}</td>)}<td className="px-3 py-2 text-right font-medium tabular-nums">{fmtInt(d.records)}</td></tr>))}</tbody>
          <tfoot><tr className="bg-slate-100 font-semibold"><td className="px-3 py-2">Total semanal</td>{reasons.map((m) => <td key={m} className="px-3 py-2 text-right tabular-nums">{fmtInt(w.totals.byReason[m] ?? 0)}</td>)}<td className="px-3 py-2 text-right tabular-nums">{fmtInt(w.totals.records)}</td></tr></tfoot>
        </table>
      </div>
      <div className="overflow-x-auto">
        <h3 className="mb-1 font-semibold">Quantidade de mensagens por canal</h3><Unit>{U_MSG}</Unit>
        <table className="w-full min-w-[560px] text-sm">
          <thead><tr className="border-b bg-slate-50 text-xs uppercase text-slate-600"><th className="px-3 py-2 text-left">Dia</th>{CHANNELS.map((c) => <th key={c} className="px-3 py-2 text-right">{CHANNEL_LABEL[c]}</th>)}<th className="px-3 py-2 text-right">Total de mensagens</th></tr></thead>
          <tbody>{w.rows.map((d) => (<tr key={d.date} className="border-b"><td className="px-3 py-2">{d.label} <span className="text-xs text-slate-400">{fmtDate(d.date)}</span></td>{CHANNELS.map((c) => <td key={c} className="px-3 py-2 text-right tabular-nums">{fmtInt(d.byChannel[c])}</td>)}<td className="px-3 py-2 text-right font-medium tabular-nums">{fmtInt(d.messages)}</td></tr>))}</tbody>
          <tfoot><tr className="bg-slate-100 font-semibold"><td className="px-3 py-2">Total semanal</td>{CHANNELS.map((c) => <td key={c} className="px-3 py-2 text-right tabular-nums">{fmtInt(w.totals.byChannel[c])}</td>)}<td className="px-3 py-2 text-right tabular-nums">{fmtInt(w.totals.messages)}</td></tr></tfoot>
        </table>
      </div>
    </div>
  );
}

export const WeekSection = ({ which }: { which: 'current' | 'last' | 'homologous' }) => {
  const titles = { current: 'Semana Actual', last: 'Semana Passada', homologous: 'Semana Homóloga' };
  return <Gate title={titles[which]}>{(r) => <Card><WeekView w={r.weeks[which]} reasons={r.reasons} /></Card>}</Gate>;
};

function variationColumns(first: string): Column<VariationRow>[] {
  return [
    { key: 'l', header: first, value: (x) => x.label },
    { key: 'cur', header: 'Semana Actual', value: (x) => x.current, render: (x) => fmtInt(x.current), align: 'right' },
    { key: 'last', header: 'Semana Passada', value: (x) => x.last, render: (x) => fmtInt(x.last), align: 'right' },
    { key: 'hom', header: 'Semana Homóloga', value: (x) => x.homologous, render: (x) => fmtInt(x.homologous), align: 'right' },
    { key: 'al', header: 'Var. abs. vs Passada', value: (x) => x.vsLast.absolute, render: (x) => fmtInt(x.vsLast.absolute), align: 'right' },
    { key: 'pl', header: 'Var. % vs Passada', value: (x) => x.vsLast.percent ?? -Infinity, render: (x) => fmtPct(x.vsLast.percent), align: 'right' },
    { key: 'ah', header: 'Var. abs. vs Homóloga', value: (x) => x.vsHomologous.absolute, render: (x) => fmtInt(x.vsHomologous.absolute), align: 'right' },
    { key: 'ph', header: 'Var. % vs Homóloga', value: (x) => x.vsHomologous.percent ?? -Infinity, render: (x) => fmtPct(x.vsHomologous.percent), align: 'right' },
  ];
}
const groupedSeries = (rows: VariationRow[]) => rows.filter((x) => !x.label.startsWith('Total')).map((x) => ({ name: x.label.split(' ')[0]!, 'Semana Actual': x.current, 'Semana Passada': x.last, 'Semana Homóloga': x.homologous }));
const SERIES = ['Semana Actual', 'Semana Passada', 'Semana Homóloga'];

export function Variation() {
  return (
    <Gate title="Variação de Períodos Homólogos">
      {(r) => (
        <div className="space-y-4">
          <Card title="Registos por motivo de contacto (contagem de linhas)">
            <Unit>{U_REC}</Unit>
            <GroupedBarChart data={groupedSeries(r.variations.records)} series={SERIES} height={260} />
            <DataTable columns={variationColumns('Motivo')} rows={r.variations.records} rowKey={(x) => x.label} searchable={false} />
          </Card>
          <Card title="Mensagens por canal (soma)">
            <Unit>{U_MSG}</Unit>
            <GroupedBarChart data={groupedSeries(r.variations.messages)} series={SERIES} height={260} />
            <DataTable columns={variationColumns('Canal')} rows={r.variations.messages} rowKey={(x) => x.label} searchable={false} />
            <p className="mt-2 text-xs text-slate-500">Variação % = (actual − referência) ÷ o maior dos dois valores × 100: fica sempre entre −100% e +100%. N/A quando a referência é zero. Os dois quadros usam métodos diferentes e não se somam.</p>
          </Card>
        </div>
      )}
    </Gate>
  );
}

export function RoutesInfoPage() {
  const [period, setPeriod] = useState<'current' | 'last' | 'homologous'>('current');
  return (
    <Gate title="Informações por Percursos">
      {(r) => {
        const t = r.routesInfo[period].byCategory;
        return (
          <div className="space-y-4">
            <Card title="Registos por categoria e motivo (contagem de linhas)" actions={
              <select aria-label="Período" value={period} onChange={(e) => setPeriod(e.target.value as typeof period)} className="rounded-lg border border-slate-300 px-2 py-1 text-sm">
                <option value="current">Semana Actual</option><option value="last">Semana Passada</option><option value="homologous">Semana Homóloga</option>
              </select>}>
              <Unit>Cada linha válida vale 1; as quantidades de mensagens não entram.</Unit>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead><tr className="border-b bg-slate-50 text-xs uppercase text-slate-600"><th className="px-3 py-2 text-left">Categoria</th>{r.routesInfo.reasons.map((x) => <th key={x} className="px-3 py-2 text-right">{x}</th>)}<th className="px-3 py-2 text-right">Total de registos</th></tr></thead>
                  <tbody>{CATEGORIES.map((c) => (<tr key={c} className="border-b"><td className="px-3 py-2">{c}</td>{r.routesInfo.reasons.map((x) => <td key={x} className="px-3 py-2 text-right tabular-nums">{fmtInt(t[c].byReason[x] ?? 0)}</td>)}<td className="px-3 py-2 text-right font-medium tabular-nums">{fmtInt(t[c].records)}</td></tr>))}</tbody>
                </table>
              </div>
            </Card>
            <Card title="Percursos não classificados (para revisão do administrador)">
              {r.routesInfo.unclassified.length === 0 ? <Empty text="Todos os percursos estão classificados." /> : (
                <DataTable<UnclassifiedRoute> rowKey={(u) => u.route} columns={[
                  { key: 'route', header: 'Percurso', value: (u) => u.route },
                  { key: 'records', header: 'Registos', value: (u) => u.records, render: (u) => fmtInt(u.records), align: 'right' },
                  { key: 'messages', header: 'Mensagens', value: (u) => u.messages, render: (u) => fmtInt(u.messages), align: 'right' },
                  { key: 'why', header: 'Motivo', value: (u) => u.why },
                ]} rows={r.routesInfo.unclassified} />
              )}
            </Card>
          </div>
        );
      }}
    </Gate>
  );
}

function ChannelsChart({ r }: { r: Report }) {
  const data = r.channels.map((c) => ({ name: CHANNEL_LABEL[c.channel], 'Semana Actual': c.current, 'Semana Passada': c.last, 'Semana Homóloga': c.homologous }));
  return <GroupedBarChart data={data} series={SERIES} />;
}

export function Channels() {
  return (
    <Gate title="Comunicação por Canal">
      {(r) => noData(r) ? <Empty /> : (
        <div className="space-y-4">
          <Card title="Mensagens por canal e período"><Unit>{U_MSG}</Unit><ChannelsChart r={r} /></Card>
          <Card title="Tabela auxiliar (semana actual: totais diários e acumulados)">
            <DataTable<ChannelRow> searchable={false} rowKey={(c) => c.channel} rows={r.channels} columns={[
              { key: 'ch', header: 'Canal', value: (c) => CHANNEL_LABEL[c.channel] },
              { key: 'a', header: 'Semana Actual', value: (c) => c.current, render: (c) => fmtInt(c.current), align: 'right' },
              { key: 'p', header: 'Semana Passada', value: (c) => c.last, render: (c) => fmtInt(c.last), align: 'right' },
              { key: 'h', header: 'Semana Homóloga', value: (c) => c.homologous, render: (c) => fmtInt(c.homologous), align: 'right' },
            ]} />
            <p className="mt-2 text-xs text-slate-500">OUTBOUND é apresentado como canal próprio; não se assume que representa chamadas telefónicas.</p>
          </Card>
        </div>
      )}
    </Gate>
  );
}

export function Assistants() {
  const [sel, setSel] = useState('');
  return (
    <Gate title="Comunicação por Assistentes">
      {(r) => {
        const rows = r.assistants.rows;
        if (!rows.length && !r.assistants.unidentifiedRecordsCurrent) return <Empty />;
        const reasons = r.assistants.reasons.filter((m) => m !== 'Sem motivo identificado' || rows.some((a) => a.byReason[m]));
        const cur = rows.find((a) => a.assistant === sel) ?? rows[0];
        const cols: Column<AssistantRow>[] = [
          { key: 'rank', header: '#', value: (a) => a.rank, align: 'right' },
          { key: 'name', header: 'Assistente', value: (a) => a.assistant },
          { key: 'cur', header: 'Linhas actual', value: (a) => a.current, render: (a) => fmtInt(a.current), align: 'right' },
          { key: 'last', header: 'Passada', value: (a) => a.last, render: (a) => fmtInt(a.last), align: 'right' },
          { key: 'hom', header: 'Homóloga', value: (a) => a.homologous, render: (a) => fmtInt(a.homologous), align: 'right' },
          { key: 'var', header: 'Var. vs passada', value: (a) => a.vsLast.percent ?? -Infinity, render: (a) => fmtPct(a.vsLast.percent), align: 'right' },
          { key: 'share', header: '% do total', value: (a) => a.shareCurrent, render: (a) => `${a.shareCurrent.toFixed(2).replace('.', ',')}%`, align: 'right' },
          ...reasons.map((x): Column<AssistantRow> => ({ key: `r-${x}`, header: x, value: (a) => a.byReason[x] ?? 0, align: 'right' })),
          { key: 'tr', header: 'Motivo mais comunicado', value: (a) => a.topReason ?? '' },
          { key: 'rt', header: 'Rota mais comunicada', value: (a) => a.topRoute?.route ?? '', render: (a) => (a.topRoute ? `${a.topRoute.route} (${fmtInt(a.topRoute.records)})` : '—') },
        ];
        const per = ['current', 'last', 'homologous'] as const;
        const routeNames = cur ? [...new Set(per.flatMap((p) => cur.byPeriod[p].routes.map(([n]) => n)))] : [];
        const routeRows = cur ? routeNames.map((n) => [n, ...per.map((p) => cur.byPeriod[p].routes.find(([x]) => x === n)?.[1] ?? 0)] as [string, number, number, number]).sort((x, y) => y[1] - x[1] || y[2] - x[2] || x[0].localeCompare(y[0], 'pt')).slice(0, 10) : [];
        return (
          <div className="space-y-4">
            <Card title="Ranking por comunicações registadas (linhas, semana actual)">
              <HorizontalBarChart data={rows.map((a) => ({ name: a.assistant, Linhas: a.current }))} dataKey="Linhas" />
              <p className="mt-2 text-xs text-slate-500">Cada linha válida da BD vale 1 e conta uma só vez para o responsável da linha (1.º campo preenchido: SMS &amp; E-mail → IVR → WhatsApp), seja qual for o número de canais ou de mensagens. O validador nunca é contado. Linhas sem assistente identificado: <strong>{fmtInt(r.assistants.unidentifiedRecordsCurrent)}</strong> · com mais de um responsável (contadas para o primeiro): <strong>{fmtInt(r.assistants.conflictRecordsCurrent)}</strong>.</p>
            </Card>
            <Card title="Detalhe por assistente">
              <DataTable columns={cols} rows={rows} rowKey={(a) => a.assistant} />
              <p className="mt-2 text-xs text-slate-500">% do total = linhas do assistente ÷ linhas com assistente identificado ({fmtInt(r.assistants.totalCurrent)}); fecha em 100,00%.</p>
            </Card>
            {cur && (
              <Card title="Comparação por assistente" actions={
                <select aria-label="Assistente" value={cur.assistant} onChange={(e) => setSel(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1 text-sm">{rows.map((a) => <option key={a.assistant}>{a.assistant}</option>)}</select>}>
                <h3 className="mb-1 font-semibold">Motivos (linhas) — mais comunicado: {cur.topReason ?? '—'}</h3>
                <div className="overflow-x-auto"><table className="mb-4 w-full min-w-[420px] text-sm"><thead><tr className="border-b bg-slate-50 text-xs uppercase text-slate-600"><th className="px-3 py-2 text-left">Motivo</th><th className="px-3 py-2 text-right">Actual</th><th className="px-3 py-2 text-right">Passada</th><th className="px-3 py-2 text-right">Homóloga</th></tr></thead>
                  <tbody>{reasons.map((m) => <tr key={m} className="border-b"><td className="px-3 py-2">{m}</td>{per.map((p) => <td key={p} className="px-3 py-2 text-right tabular-nums">{fmtInt(cur.byPeriod[p].byReason[m] ?? 0)}</td>)}</tr>)}</tbody></table></div>
                <h3 className="mb-1 font-semibold">Rotas mais comunicadas (linhas) — mais comunicada: {cur.topRoute ? `${cur.topRoute.route} (${fmtInt(cur.topRoute.records)})` : '—'}</h3>
                {routeRows.length === 0 ? <Empty text="Sem rotas identificadas para este assistente." /> : (
                  <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-sm"><thead><tr className="border-b bg-slate-50 text-xs uppercase text-slate-600"><th className="px-3 py-2 text-left">Rota</th><th className="px-3 py-2 text-right">Actual</th><th className="px-3 py-2 text-right">Passada</th><th className="px-3 py-2 text-right">Homóloga</th></tr></thead>
                    <tbody>{routeRows.map(([n, a, b, h]) => <tr key={n} className="border-b"><td className="px-3 py-2">{n}</td><td className="px-3 py-2 text-right tabular-nums">{fmtInt(a)}</td><td className="px-3 py-2 text-right tabular-nums">{fmtInt(b)}</td><td className="px-3 py-2 text-right tabular-nums">{fmtInt(h)}</td></tr>)}</tbody></table></div>
                )}
                <p className="mt-2 text-xs text-slate-500">Linhas sem rota identificada (semana actual): {fmtInt(cur.withoutRoute)}.</p>
              </Card>
            )}
          </div>
        );
      }}
    </Gate>
  );
}

export function TopRoutes() {
  return (
    <Gate title="Top 10 das Rotas (semana actual)">
      {(r) => {
        const t = r.topRoutes;
        if (!t.rows.length) return <Empty text="Sem rotas identificadas na semana actual." />;
        const cols: Column<TopRouteRow>[] = [
          { key: 'pos', header: 'Pos.', value: (x) => x.position, align: 'right' },
          { key: 'route', header: 'Rota', value: (x) => x.route },
          { key: 'vol', header: 'Linhas', value: (x) => x.records, render: (x) => fmtInt(x.records), align: 'right' },
          ...t.reasons.filter((m) => m !== 'Sem motivo identificado' || t.rows.some((x) => x.byReason[m])).map((m): Column<TopRouteRow> => ({ key: `m-${m}`, header: m, value: (x) => x.byReason[m] ?? 0, align: 'right' })),
          { key: 'last', header: 'Sem. passada', value: (x) => x.last, render: (x) => fmtInt(x.last), align: 'right' },
          { key: 'var', header: 'Variação', value: (x) => x.vsLast.absolute, render: (x) => <VarBadge v={x.vsLast} />, align: 'right' },
          { key: 'share', header: '% das linhas com rota', value: (x) => x.shareCurrent, render: (x) => `${x.shareCurrent.toFixed(2).replace('.', ',')}%`, align: 'right' },
        ];
        return (
          <div className="space-y-4">
            <Card><Unit>Contagem de linhas: cada linha válida com rota identificada vale 1 para a sua rota (as mensagens não entram).</Unit><HorizontalBarChart data={t.rows.map((x) => ({ name: x.route, Linhas: x.records }))} dataKey="Linhas" /></Card>
            <Card><DataTable columns={cols} rows={t.rows} rowKey={(x) => x.route} searchable={false} />
              <p className="mt-2 text-sm">Restantes rotas: <b>{fmtInt(t.restOfRoutes.records)}</b> linhas ({t.restOfRoutes.shareCurrent.toFixed(2).replace('.', ',')}%) · Total de linhas com rota: <b>{fmtInt(t.totalWithRoute)}</b> (100,00%)</p>
              <p className="mt-1 text-xs text-slate-500">% = linhas da rota ÷ linhas válidas com rota identificada; fecha em 100,00% (maior resto). Empates: ordem alfabética. Ida e volta são rotas separadas. Linhas sem rota identificada (fora do cálculo): <strong>{fmtInt(t.withoutRoute.records)}</strong>.</p>
            </Card>
          </div>
        );
      }}
    </Gate>
  );
}
