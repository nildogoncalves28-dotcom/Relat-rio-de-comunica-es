import type { ReactNode } from 'react';
import { fmtAbs, fmtPct } from '../utils/format';
import type { Variation } from '../types/report';

export const Card = ({ title, actions, children }: { title?: string; actions?: ReactNode; children: ReactNode }) => (
  <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
    {(title || actions) && (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {title && <h2 className="text-base font-semibold">{title}</h2>}
        {actions}
      </div>
    )}
    {children}
  </section>
);

export const Empty = ({ text = 'Sem dados para o período e filtros seleccionados.' }: { text?: string }) => (
  <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">{text}</div>
);

export const Loading = () => <div className="p-8 text-center text-sm text-slate-500" role="status">A carregar…</div>;

export const ErrorBox = ({ message }: { message: string }) => (
  <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700 ring-1 ring-red-200" role="alert">{message}</div>
);

export const Kpi = ({ label, value, sub }: { label: string; value: string; sub?: ReactNode }) => (
  <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
    <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
    <div className="mt-1 text-2xl font-bold">{value}</div>
    {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
  </div>
);

export const VarBadge = ({ v }: { v: Variation }) => {
  const color = v.absolute > 0 ? 'text-emerald-700' : v.absolute < 0 ? 'text-red-700' : 'text-slate-500';
  return <span className={color}>{fmtAbs(v.absolute)} ({fmtPct(v.percent)})</span>;
};

export const Btn = ({ children, onClick, disabled, variant = 'primary', type = 'button' }: { children: ReactNode; onClick?: () => void; disabled?: boolean; variant?: 'primary' | 'ghost' | 'danger'; type?: 'button' | 'submit' }) => (
  <button type={type} onClick={onClick} disabled={disabled}
    className={`rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50 ${variant === 'primary' ? 'bg-brand text-white hover:bg-brand-dark' : variant === 'danger' ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-white ring-1 ring-slate-300 hover:bg-slate-50'}`}>
    {children}
  </button>
);
