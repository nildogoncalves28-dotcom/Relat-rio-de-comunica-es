import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { download } from '../services/api';
import { filtersToQuery, useReport } from '../hooks/useReport';
import { Btn } from './ui';

export const SECTIONS = [
  ['semana-actual', '1. Semana Actual'], ['semana-passada', '2. Semana Passada'], ['semana-homologa', '3. Semana Homóloga'],
  ['variacao', '4. Variação de Períodos'], ['percursos', '5. Informações por Percursos'], ['canais', '6. Comunicação por Canal'],
  ['assistentes', '7. Comunicação por Assistentes'], ['top-rotas', '8. Top 10 das Rotas'],
] as const;

export function Layout() {
  const { user, logout } = useAuth();
  const { filters } = useReport();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const link = ({ isActive }: { isActive: boolean }) => `block rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-brand text-white' : 'text-slate-200 hover:bg-slate-700'}`;
  const exportFile = async (kind: 'excel' | 'pdf') => {
    setBusy(true);
    try { await download(`/exports/${kind}?${filtersToQuery(filters)}`, `relatorio-${filters.ref}.${kind === 'excel' ? 'xlsx' : 'pdf'}`); } finally { setBusy(false); }
  };
  const has = (p: string) => !!user?.permissions.includes(p as never);
  return (
    <div className="min-h-screen md:flex">
      <header className="flex items-center justify-between bg-slate-900 p-3 text-white md:hidden">
        <span className="font-semibold">Relatório de Comunicações</span>
        <button aria-label="Menu" onClick={() => setOpen(!open)} className="rounded px-2 py-1 ring-1 ring-slate-600">☰</button>
      </header>
      <aside className={`${open ? 'block' : 'hidden'} w-full shrink-0 bg-slate-900 p-4 md:block md:w-64`}>
        <div className="mb-4 hidden text-lg font-bold text-white md:block">Relatório de Comunicações</div>
        <nav className="space-y-1" onClick={() => setOpen(false)}>
          <NavLink to="/" end className={link}>Visão geral</NavLink>
          {SECTIONS.filter(([path]) => path !== 'assistentes' || has('productivity.read')).map(([path, label]) => <NavLink key={path} to={`/${path}`} className={link}>{label}</NavLink>)}
          <div className="my-2 border-t border-slate-700" />
          {has('import') && <NavLink to="/importar" className={link}>Importar BD</NavLink>}
          {has('history.read') && <NavLink to="/historico" className={link}>Histórico de importações</NavLink>}
          <NavLink to="/email" className={link}>E-mail padronizado</NavLink>
          <NavLink to="/registos" className={link}>Registos</NavLink>
          {has('settings.manage') && <NavLink to="/configuracao" className={link}>Configuração</NavLink>}
          {has('users.manage') && <NavLink to="/utilizadores" className={link}>Utilizadores</NavLink>}
          {has('settings.manage') && <NavLink to="/administracao" className={link}>Administração</NavLink>}
        </nav>
        <div className="mt-6 text-xs text-slate-400">{user?.name} ({user?.role})</div>
        <button onClick={() => void logout()} className="mt-1 text-xs text-slate-300 underline">Terminar sessão</button>
      </aside>
      <main className="min-w-0 flex-1 p-4">
        <div className="mb-3 flex justify-end gap-2">
          {has('export') && <Btn variant="ghost" disabled={busy} onClick={() => void exportFile('excel')}>Exportar Excel</Btn>}
          {has('export') && <Btn variant="ghost" disabled={busy} onClick={() => void exportFile('pdf')}>Exportar PDF</Btn>}
        </div>
        <Outlet />
      </main>
    </div>
  );
}
