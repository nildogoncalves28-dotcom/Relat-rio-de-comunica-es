import type { WeekTable } from '../types/report';
import { fmtDate, fmtInt, fmtPeriod } from '../utils/format';

/** Tabela dia × motivo. Apresenta sempre 0 quando não há registos. */
export function WeekTableView({ week }: { week: WeekTable }) {
  return (
    <div className="overflow-x-auto">
      <p className="mb-2 text-xs text-slate-500">Semana operacional (segunda a domingo): {fmtPeriod(week.period)} · referência: Data de envio</p>
      <table className="w-full min-w-[560px] text-sm">
        <thead>
          <tr className="border-b bg-slate-50 text-xs uppercase text-slate-600">
            <th className="px-3 py-2 text-left">Dia</th>
            {week.reasons.map((r) => <th key={r} className="px-3 py-2 text-right">{r}</th>)}
            <th className="px-3 py-2 text-right">Total de registos</th>
          </tr>
        </thead>
        <tbody>
          {week.rows.map((d) => (
            <tr key={d.date} className="border-b">
              <td className="px-3 py-2">{d.label} <span className="text-xs text-slate-400">{fmtDate(d.date)}</span></td>
              {week.reasons.map((r) => <td key={r} className="px-3 py-2 text-right tabular-nums">{fmtInt(d.byReason[r] ?? 0)}</td>)}
              <td className="px-3 py-2 text-right font-medium tabular-nums">{fmtInt(d.records)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-slate-100 font-semibold">
            <td className="px-3 py-2">Total semanal</td>
            {week.reasons.map((r) => <td key={r} className="px-3 py-2 text-right tabular-nums">{fmtInt(week.totals.byReason[r] ?? 0)}</td>)}
            <td className="px-3 py-2 text-right tabular-nums">{fmtInt(week.totals.records)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
