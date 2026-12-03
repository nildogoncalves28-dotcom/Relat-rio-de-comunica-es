import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Empty } from '../components/ui';

export interface Column<T> {
  key: string;
  header: string;
  value: (row: T) => string | number;
  render?: (row: T) => ReactNode;
  align?: 'left' | 'right';
}

/** Tabela genérica com pesquisa, ordenação e paginação (no cliente). */
export function DataTable<T>({ columns, rows, pageSize = 10, searchable = true, footer, rowKey }: { columns: Column<T>[]; rows: T[]; pageSize?: number; searchable?: boolean; footer?: ReactNode; rowKey: (r: T) => string }) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);

  const view = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = needle ? rows.filter((r) => columns.some((c) => String(c.value(r)).toLowerCase().includes(needle))) : rows;
    if (sort) {
      const col = columns.find((c) => c.key === sort.key);
      if (col) out = [...out].sort((a, b) => {
        const x = col.value(a), y = col.value(b);
        return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'pt')) * sort.dir;
      });
    }
    return out;
  }, [rows, q, sort, columns]);

  const pages = Math.max(1, Math.ceil(view.length / pageSize));
  const cur = Math.min(page, pages - 1);
  const slice = view.slice(cur * pageSize, cur * pageSize + pageSize);

  if (!rows.length) return <Empty />;
  return (
    <div>
      {searchable && rows.length > 5 && (
        <input aria-label="Pesquisar na tabela" placeholder="Pesquisar…" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }}
          className="mb-2 w-full max-w-xs rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead>
            <tr className="border-b bg-slate-50 text-xs uppercase text-slate-600">
              {columns.map((c) => (
                <th key={c.key} className={`px-3 py-2 ${c.align === 'right' ? 'text-right' : 'text-left'}`}>
                  <button className="font-semibold uppercase" onClick={() => setSort((s) => (s?.key === c.key ? { key: c.key, dir: (s.dir * -1) as 1 | -1 } : { key: c.key, dir: 1 }))}>
                    {c.header}{sort?.key === c.key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slice.map((r) => (
              <tr key={rowKey(r)} className="border-b last:border-0 hover:bg-slate-50">
                {columns.map((c) => <td key={c.key} className={`px-3 py-2 ${c.align === 'right' ? 'text-right tabular-nums' : ''}`}>{c.render ? c.render(r) : c.value(r)}</td>)}
              </tr>
            ))}
            {!slice.length && <tr><td colSpan={columns.length} className="p-4 text-center text-slate-500">Sem resultados para a pesquisa.</td></tr>}
          </tbody>
          {footer && <tfoot>{footer}</tfoot>}
        </table>
      </div>
      {pages > 1 && (
        <div className="mt-2 flex items-center justify-end gap-2 text-sm">
          <button className="rounded px-2 py-1 ring-1 ring-slate-300 disabled:opacity-40" disabled={cur === 0} onClick={() => setPage(cur - 1)}>Anterior</button>
          <span>{cur + 1} / {pages}</span>
          <button className="rounded px-2 py-1 ring-1 ring-slate-300 disabled:opacity-40" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Seguinte</button>
        </div>
      )}
    </div>
  );
}
