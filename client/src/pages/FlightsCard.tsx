import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import { Btn, Card, ErrorBox } from '../components/ui';
import { DataTable } from '../tables/DataTable';
import type { Column } from '../tables/DataTable';
import { fmtInt } from '../utils/format';

interface Flight { flightNo: string; origin: string; destination: string; category: 'Nacional' | 'Internacional'; records: number }
interface Unmapped { flightNo: string; records: number }

/** Lista de voos de referência: o voo define a rota e a categoria. Campo para acrescentar voos novos sempre que forem criados. */
export function FlightsCard() {
  const [data, setData] = useState<{ flights: Flight[]; unmapped: Unmapped[] } | null>(null);
  const [form, setForm] = useState({ flightNo: '', origin: '', destination: '', category: 'Nacional' });
  const [bulk, setBulk] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(() => { api.get<{ flights: Flight[]; unmapped: Unmapped[] }>('/config/flights').then(setData).catch((e: Error) => setErr(e.message)); }, []);
  useEffect(load, [load]);

  const run = async (fn: () => Promise<string>) => {
    setErr(null); setMsg(null);
    try { setMsg(await fn()); load(); } catch (e) { setErr((e as Error).message); }
  };
  const add = () => run(async () => {
    await api.put('/config/flights', form);
    const f = form.flightNo.toUpperCase().replace(/\s/g, '');
    setForm({ ...form, flightNo: '', origin: '', destination: '' });
    return `Voo ${f} guardado. Aplica-se de imediato a todos os relatórios.`;
  });
  const addBulk = () => run(async () => {
    const r = await api.post<{ saved: number; ignored: number }>('/config/flights/bulk', { text: bulk });
    setBulk('');
    return `${r.saved} voo(s) guardado(s)${r.ignored ? `; ${r.ignored} linha(s) ignorada(s) por formato inválido` : ''}.`;
  });
  const remove = (f: Flight) => { if (window.confirm(`Remover o voo ${f.flightNo} da lista?`)) void run(async () => { await api.del(`/config/flights/${f.flightNo}`); return `Voo ${f.flightNo} removido.`; }); };

  const cols = useMemo<Column<Flight>[]>(() => [
    { key: 'f', header: 'Voo', value: (x) => x.flightNo },
    { key: 'o', header: 'Origem', value: (x) => x.origin },
    { key: 'd', header: 'Destino', value: (x) => x.destination },
    { key: 'c', header: 'Categoria', value: (x) => x.category },
    { key: 'r', header: 'Registos nos dados', value: (x) => x.records, render: (x) => fmtInt(x.records), align: 'right' },
    { key: 'x', header: '', value: () => '', render: (x) => <button className="text-red-600 underline" onClick={() => remove(x)}>Remover</button> },
  ], []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Card title="Voos e rotas (lista de referência)">
      <p className="mb-3 text-xs text-slate-500">O voo da lista define a rota («Origem → Destino») e a categoria: <b>Nacional</b> = Doméstico, <b>Internacional</b> = Internacional. Sem o voo na lista usa-se o código do percurso e, se não for possível, fica «Não classificado» (nunca se adivinha).</p>
      {err && <ErrorBox message={err} />}
      {msg && <div className="mb-2 rounded-lg bg-slate-50 p-2 text-sm ring-1 ring-slate-200">{msg}</div>}
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs">Voo<input value={form.flightNo} onChange={(e) => setForm({ ...form, flightNo: e.target.value })} placeholder="DT123" maxLength={8} className="mt-1 block w-24 rounded-lg border border-slate-300 px-2 py-1 text-sm" /></label>
        <label className="text-xs">Origem<input value={form.origin} onChange={(e) => setForm({ ...form, origin: e.target.value })} placeholder="Luanda" className="mt-1 block rounded-lg border border-slate-300 px-2 py-1 text-sm" /></label>
        <label className="text-xs">Destino<input value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })} placeholder="Cabinda" className="mt-1 block rounded-lg border border-slate-300 px-2 py-1 text-sm" /></label>
        <label className="text-xs">Categoria<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="mt-1 block rounded-lg border border-slate-300 px-2 py-1 text-sm"><option>Nacional</option><option>Internacional</option></select></label>
        <Btn disabled={!form.flightNo || !form.origin || !form.destination} onClick={() => void add()}>Adicionar voo</Btn>
      </div>
      <details className="mt-3"><summary className="cursor-pointer text-sm text-slate-600">Adicionar vários de uma vez (colar lista: Voo, Origem, Destino, Categoria)</summary>
        <textarea value={bulk} onChange={(e) => setBulk(e.target.value)} rows={5} className="mt-2 w-full rounded-lg border border-slate-300 p-2 text-sm" placeholder={'DT544\tLuanda\tPointe-Noire\tInternacional'} />
        <div className="mt-2"><Btn variant="ghost" disabled={!bulk.trim()} onClick={() => void addBulk()}>Adicionar lista colada</Btn></div>
      </details>
      {data && data.unmapped.length > 0 && (
        <div className="mt-4"><h3 className="mb-1 font-semibold">Voos nos dados ainda sem rota na lista ({data.unmapped.length})</h3>
          <div className="flex flex-wrap gap-2">{data.unmapped.slice(0, 30).map((u) => <button key={u.flightNo} className="rounded-full bg-slate-100 px-3 py-1 text-xs ring-1 ring-slate-300" onClick={() => setForm({ ...form, flightNo: u.flightNo })}>{u.flightNo} · {fmtInt(u.records)}</button>)}</div>
        </div>)}
      <div className="mt-4">{data && <DataTable<Flight> rowKey={(x) => x.flightNo} rows={data.flights} columns={cols} pageSize={15} />}</div>
    </Card>
  );
}
