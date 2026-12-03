import { useReport } from '../hooks/useReport';
import { CHANNELS, CHANNEL_LABEL, REASONS } from '../types/report';
import type { Channel } from '../types/report';

const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

/** Filtros globais: aplicam-se a todas as secções, tabelas e gráficos. */
export function FilterBar() {
  const { filters: f, setFilters } = useReport();
  const chip = (on: boolean) => `rounded-full px-3 py-1 text-xs ring-1 ${on ? 'bg-brand text-white ring-brand' : 'bg-white ring-slate-300 hover:bg-slate-50'}`;
  return (
    <div className="mb-4 space-y-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200" aria-label="Filtros globais">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-slate-600">Data de referência
          <input type="date" value={f.ref} onChange={(e) => e.target.value && setFilters({ ...f, ref: e.target.value })} className="mt-1 block rounded-lg border border-slate-300 px-2 py-1 text-sm" />
        </label>
        <label className="text-xs text-slate-600">Assistente(s)
          <input placeholder="nomes separados por vírgula" value={f.assistants} onChange={(e) => setFilters({ ...f, assistants: e.target.value })} className="mt-1 block w-56 rounded-lg border border-slate-300 px-2 py-1 text-sm" />
        </label>
        <label className="text-xs text-slate-600">Percurso(s)
          <input placeholder="ex.: LADJNB, GRULAD" value={f.routes} onChange={(e) => setFilters({ ...f, routes: e.target.value })} className="mt-1 block w-48 rounded-lg border border-slate-300 px-2 py-1 text-sm" />
        </label>
        <button className="text-xs text-slate-500 underline" onClick={() => setFilters({ ...f, reasons: [], channels: [], assistants: '', routes: '' })}>Limpar filtros</button>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Motivo">
        <span className="self-center text-xs text-slate-500">Motivo:</span>
        {REASONS.map((r) => <button key={r} aria-pressed={f.reasons.includes(r)} className={chip(f.reasons.includes(r))} onClick={() => setFilters({ ...f, reasons: toggle(f.reasons, r) })}>{r}</button>)}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Canal">
        <span className="self-center text-xs text-slate-500">Canal:</span>
        {CHANNELS.map((c: Channel) => <button key={c} aria-pressed={f.channels.includes(c)} className={chip(f.channels.includes(c))} onClick={() => setFilters({ ...f, channels: toggle(f.channels, c) })}>{CHANNEL_LABEL[c]}</button>)}
      </div>
    </div>
  );
}
