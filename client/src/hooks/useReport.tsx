import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from '../services/api';
import type { Filters, Report } from '../types/report';
import { todayIso } from '../utils/format';

export function filtersToQuery(f: Filters): string {
  const p = new URLSearchParams({ ref: f.ref });
  if (f.reasons.length) p.set('reasons', f.reasons.join(','));
  if (f.channels.length) p.set('channels', f.channels.join(','));
  if (f.assistants.trim()) p.set('assistants', f.assistants.trim());
  if (f.routes.trim()) p.set('routes', f.routes.trim());
  return p.toString();
}

interface Ctx { filters: Filters; setFilters: (f: Filters) => void; report: Report | null; loading: boolean; error: string | null; reload: () => void }
const ReportCtx = createContext<Ctx>(null as unknown as Ctx);
export const useReport = () => useContext(ReportCtx);

/** Uma única chamada à API alimenta todas as secções: tabelas e gráficos partilham os mesmos números. */
export function ReportProvider({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useState<Filters>({ ref: todayIso(), reasons: [], channels: [], assistants: '', routes: '' });
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const query = useMemo(() => filtersToQuery(filters), [filters]);
  useEffect(() => {
    let alive = true;
    setLoading(true); setError(null);
    api.get<Report>(`/analytics/report?${query}`).then((r) => alive && setReport(r)).catch((e: Error) => alive && setError(e.message)).finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [query, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  // actualização automática (polling): outros utilizadores podem ter importado ou revertido lotes
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === 'visible') setTick((t) => t + 1); }, 60_000);
    return () => clearInterval(id);
  }, []);
  return <ReportCtx.Provider value={{ filters, setFilters, report, loading, error, reload }}>{children}</ReportCtx.Provider>;
}
