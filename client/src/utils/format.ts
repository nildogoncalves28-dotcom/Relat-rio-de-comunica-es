export const fmtInt = (n: number) => new Intl.NumberFormat('pt-PT').format(n);
export const fmtPct = (p: number | null) => (p === null ? 'N/A' : `${p > 0 ? '+' : ''}${p.toFixed(2).replace('.', ',')}%`);
export const fmtAbs = (n: number) => (n > 0 ? `+${fmtInt(n)}` : fmtInt(n));
export const fmtDate = (iso: string) => iso.split('-').reverse().join('/');
export const fmtPeriod = (p: { start: string; end: string }) => `${fmtDate(p.start)} – ${fmtDate(p.end)}`;
export const todayIso = () => new Date().toISOString().slice(0, 10);
