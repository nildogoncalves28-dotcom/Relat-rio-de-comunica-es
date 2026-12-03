import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api } from '../services/api';
import { Btn, Card, ErrorBox, Loading } from '../components/ui';
import { DataTable } from '../tables/DataTable';
import { fmtDate, fmtInt } from '../utils/format';
import { useAuth } from '../hooks/useAuth';
import { FlightsCard } from './FlightsCard';
import type { Channel, User } from '../types/report';

function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => { api.get<T>(path).then(setData).catch((e: Error) => setError(e.message)); }, [path]);
  useEffect(load, [load]);
  return { data, error, reload: load };
}

// ───────── histórico ─────────
interface Batch { id: string; filename: string; status: string; totalRows: number; validRows: number; rejectedRows: number; ignoredRows: number; duplicateRows: number; suspectedRows: number; importedRows: number; createdAt: string; revertedAt: string | null; user: { name: string } }
interface Err { id: string; row: number; column: string | null; severity: string; message: string; rawValue: string | null }
interface Plan { batchId: string; filename: string; createdAt: string; responsible: { name: string }; recordsAdded: number; recordsAffected: number; safe: boolean; blockers: string[] }
const STATE: Record<string, string> = { PENDING: 'Pendente', PROCESSING: 'Em processamento', COMPLETED: 'Concluída', COMPLETED_WITH_WARNINGS: 'Concluída com advertências', REJECTED: 'Rejeitada', REVERTED: 'Revertida', FAILED: 'Falhada', CANCELLED: 'Cancelada' };

export function HistoryPage() {
  const { user } = useAuth();
  const { data, error, reload } = useLoad<{ batches: Batch[] }>('/imports');
  const [sel, setSel] = useState<Batch | null>(null);
  const [errs, setErrs] = useState<Err[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const open = async (b: Batch) => { setSel(b); setErrs((await api.get<{ items: Err[] }>(`/imports/${b.id}/errors?pageSize=200`)).items); };
  const startRevert = async (b: Batch) => { setMsg(null); setPlan(await api.get<Plan>(`/imports/${b.id}/revert-plan`)); };
  const doRevert = async () => {
    if (!plan || !window.confirm(`Reverter o lote ${plan.batchId}? Serão removidos ${plan.recordsAffected} registos. Esta acção fica registada na auditoria.`)) return;
    try { await api.post(`/imports/${plan.batchId}/revert`, { confirm: true }); setPlan(null); setMsg('Lote revertido. Os indicadores foram recalculados.'); reload(); } catch (e) { setMsg((e as Error).message); }
  };
  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading />;
  const canRevert = user?.permissions.includes('import.revert');
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Histórico de importações</h1>
      {msg && <div className="rounded-lg bg-slate-50 p-3 text-sm ring-1 ring-slate-200">{msg}</div>}
      {plan && (
        <Card title="Reverter importação">
          <dl className="grid gap-1 text-sm sm:grid-cols-2">
            <dt className="font-medium">Ficheiro</dt><dd>{plan.filename}</dd>
            <dt className="font-medium">ID do lote</dt><dd className="font-mono text-xs">{plan.batchId}</dd>
            <dt className="font-medium">Data e hora</dt><dd>{new Date(plan.createdAt).toLocaleString('pt-PT')}</dd>
            <dt className="font-medium">Responsável</dt><dd>{plan.responsible.name}</dd>
            <dt className="font-medium">Registos adicionados pelo lote</dt><dd>{fmtInt(plan.recordsAdded)}</dd>
            <dt className="font-medium">Registos que serão afectados</dt><dd>{fmtInt(plan.recordsAffected)}</dd>
          </dl>
          {plan.safe ? <p className="mt-2 text-xs text-slate-500">Só serão removidos os registos criados por este lote; registos anteriores e de outros lotes ficam intactos. A operação é transaccional.</p>
            : <ErrorBox message={`Reversão bloqueada — encaminhar para revisão: ${plan.blockers.join('; ')}`} />}
          <div className="mt-3 flex gap-2"><Btn variant="danger" disabled={!plan.safe} onClick={() => void doRevert()}>Confirmar reversão</Btn><Btn variant="ghost" onClick={() => setPlan(null)}>Cancelar</Btn></div>
        </Card>
      )}
      <Card>
        <DataTable rowKey={(b: Batch) => b.id} rows={data.batches} columns={[
          { key: 'dt', header: 'Data', value: (b: Batch) => b.createdAt, render: (b: Batch) => new Date(b.createdAt).toLocaleString('pt-PT') },
          { key: 'f', header: 'Ficheiro', value: (b: Batch) => b.filename },
          { key: 'id', header: 'ID do lote', value: (b: Batch) => b.id, render: (b: Batch) => <span className="font-mono text-xs">{b.id.slice(0, 8)}</span> },
          { key: 'u', header: 'Responsável', value: (b: Batch) => b.user.name },
          { key: 's', header: 'Estado', value: (b: Batch) => STATE[b.status] ?? b.status },
          { key: 'v', header: 'Válidos', value: (b: Batch) => b.validRows, align: 'right' },
          { key: 'r', header: 'Rejeitados', value: (b: Batch) => b.rejectedRows, align: 'right' },
          { key: 'd', header: 'Duplicados/suspeitos', value: (b: Batch) => b.duplicateRows + b.suspectedRows, align: 'right' },
          { key: 'i', header: 'Importados', value: (b: Batch) => b.importedRows, align: 'right' },
          { key: 'rv', header: 'Revertido em', value: (b: Batch) => b.revertedAt ?? '', render: (b: Batch) => (b.revertedAt ? new Date(b.revertedAt).toLocaleString('pt-PT') : '—') },
          { key: 'a', header: '', value: () => '', render: (b: Batch) => (
            <span className="space-x-3">
              <button className="text-brand underline" onClick={() => void open(b)}>Erros</button>
              {canRevert && ['COMPLETED', 'COMPLETED_WITH_WARNINGS'].includes(b.status) && <button className="text-red-600 underline" onClick={() => void startRevert(b)}>REVERTER IMPORTAÇÃO</button>}
            </span>) },
        ]} />
      </Card>
      {sel && (
        <Card title={`Erros e avisos — ${sel.filename}`}>
          {errs.length === 0 ? <p className="text-sm text-slate-500">Sem erros ou avisos.</p> : (
            <DataTable rowKey={(e: Err) => e.id} rows={errs} columns={[
              { key: 'row', header: 'Linha', value: (e: Err) => e.row, align: 'right' },
              { key: 'col', header: 'Coluna', value: (e: Err) => e.column ?? '—' },
              { key: 'sev', header: 'Tipo', value: (e: Err) => (e.severity === 'ERROR' ? 'Erro' : 'Aviso') },
              { key: 'm', header: 'Mensagem', value: (e: Err) => e.message },
              { key: 'v', header: 'Valor', value: (e: Err) => e.rawValue ?? '' },
            ]} />
          )}
        </Card>
      )}
    </div>
  );
}

// ───────── registos ─────────
interface Rec { id: string; sentDate: string; flightDate: string | null; flightNo: string | null; route: string | null; time: string | null; reason: string; qty: Record<Channel, number>; handlers: { smsEmail: string | null; ivr: string | null; whatsapp: string | null }; validator: string | null; missingFields: string[]; validationStatus: string }

export function RecordsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [incomplete, setIncomplete] = useState(false);
  const qs = new URLSearchParams({ page: String(page), pageSize: '50', ...(search ? { search } : {}), ...(incomplete ? { incomplete: 'true' } : {}) }).toString();
  const { data, error } = useLoad<{ total: number; items: Rec[] }>(`/records?${qs}`);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Registos</h1>
      <Card>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <input placeholder="Pesquisar voo, percurso, assistente…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="w-72 rounded-lg border px-3 py-1.5 text-sm" />
          <label className="text-sm"><input type="checkbox" checked={incomplete} onChange={(e) => { setIncomplete(e.target.checked); setPage(1); }} /> só incompletos</label>
        </div>
        {error && <ErrorBox message={error} />}
        {!data ? <Loading /> : (
          <>
            <DataTable searchable={false} pageSize={50} rowKey={(r: Rec) => r.id} rows={data.items} columns={[
              { key: 's', header: 'Envio', value: (r: Rec) => r.sentDate, render: (r: Rec) => fmtDate(r.sentDate) },
              { key: 'f', header: 'Voo', value: (r: Rec) => r.flightNo ?? '' },
              { key: 'p', header: 'Percurso', value: (r: Rec) => r.route ?? '' },
              { key: 'm', header: 'Motivo', value: (r: Rec) => r.reason },
              { key: 'q', header: 'SMS/EMAIL/IVR/WA/OUT', value: (r: Rec) => Object.values(r.qty).join(' / ') },
              { key: 'h', header: 'Tratou (SMS-EMAIL / IVR / WA)', value: (r: Rec) => [r.handlers.smsEmail, r.handlers.ivr, r.handlers.whatsapp].map((x) => x ?? '—').join(' / ') },
              { key: 'v', header: 'Validou', value: (r: Rec) => r.validator ?? '—' },
              { key: 'x', header: 'Em falta', value: (r: Rec) => r.missingFields.join(', ') },
            ]} />
            <div className="mt-2 flex items-center justify-between text-sm">
              <span>{fmtInt(data.total)} registo(s)</span>
              <span className="space-x-2"><Btn variant="ghost" disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</Btn><Btn variant="ghost" disabled={page * 50 >= data.total} onClick={() => setPage(page + 1)}>Seguinte</Btn></span>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

// ───────── configuração ─────────
interface Cls { homeCountry: string; regionalRegions: string[]; airports: { code: string; name: string | null; country: string; region: string }[]; overrides: { route: string; category: string }[] }
interface Unc { route: string; records: number; messages: number; why: string }

export function ConfigPage() {
  const cls = useLoad<Cls>('/config/classification');
  const unc = useLoad<{ items: Unc[] }>('/config/unclassified-routes');
  const aliases = useLoad<{ aliases: { alias: string; canonical: string }[] }>('/config/assistant-aliases');
  const [msg, setMsg] = useState<string | null>(null);
  const [ap, setAp] = useState({ code: '', name: '', country: '', region: 'AFRICA' });
  const [ov, setOv] = useState({ route: '', category: 'Internacional' });
  const [al, setAl] = useState({ alias: '', canonical: '' });
  const act = async (fn: () => Promise<unknown>, after: () => void) => { setMsg(null); try { await fn(); after(); } catch (e) { setMsg((e as Error).message); } };
  const sub = (fn: () => void) => (e: FormEvent) => { e.preventDefault(); fn(); };
  const inp = 'rounded-lg border border-slate-300 px-2 py-1 text-sm';
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Configuração</h1>
      {msg && <ErrorBox message={msg} />}
      <Card title="Percursos não classificados (últimas semanas)">
        {unc.data?.items.length ? (
          <DataTable rowKey={(u: Unc) => u.route} rows={unc.data.items} columns={[
            { key: 'r', header: 'Percurso', value: (u: Unc) => u.route }, { key: 'v', header: 'Mensagens', value: (u: Unc) => u.messages, align: 'right' },
            { key: 'n', header: 'Registos', value: (u: Unc) => u.records, align: 'right' }, { key: 'w', header: 'Motivo', value: (u: Unc) => u.why },
          ]} />
        ) : <p className="text-sm text-slate-500">Nenhum percurso por classificar.</p>}
        <p className="mt-2 text-xs text-slate-500">Adicione os aeroportos em falta abaixo, ou defina uma classificação manual do percurso.</p>
      </Card>
      <Card title={`Aeroportos (país de origem: ${cls.data?.homeCountry ?? '…'} · regiões regionais: ${cls.data?.regionalRegions.join(', ') ?? '…'})`}>
        <form onSubmit={sub(() => void act(() => api.put('/config/airports', ap), () => { setAp({ ...ap, code: '', name: '' }); cls.reload(); unc.reload(); }))} className="mb-3 flex flex-wrap gap-2">
          <input required placeholder="IATA (3)" maxLength={3} value={ap.code} onChange={(e) => setAp({ ...ap, code: e.target.value })} className={`${inp} w-24`} />
          <input placeholder="Nome" value={ap.name} onChange={(e) => setAp({ ...ap, name: e.target.value })} className={inp} />
          <input required placeholder="País (AO)" maxLength={2} value={ap.country} onChange={(e) => setAp({ ...ap, country: e.target.value })} className={`${inp} w-24`} />
          <input required placeholder="Região" value={ap.region} onChange={(e) => setAp({ ...ap, region: e.target.value })} className={`${inp} w-32`} />
          <Btn type="submit">Guardar aeroporto</Btn>
        </form>
        {cls.data && <DataTable<Cls['airports'][number]> rowKey={(a) => a.code} rows={cls.data.airports} columns={[
          { key: 'c', header: 'Código', value: (a) => a.code }, { key: 'n', header: 'Nome', value: (a) => a.name ?? '' },
          { key: 'p', header: 'País', value: (a) => a.country }, { key: 'r', header: 'Região', value: (a) => a.region },
          { key: 'x', header: '', value: () => '', render: (a) => <button className="text-red-600 underline" onClick={() => void act(() => api.del(`/config/airports/${a.code}`), () => { cls.reload(); unc.reload(); })}>Remover</button> },
        ]} />}
      </Card>
      <FlightsCard />
      <Card title="Classificação manual de percursos">
        <form onSubmit={sub(() => void act(() => api.put('/config/route-overrides', ov), () => { setOv({ ...ov, route: '' }); cls.reload(); unc.reload(); }))} className="mb-3 flex flex-wrap gap-2">
          <input required placeholder="Percurso (6 letras)" maxLength={6} value={ov.route} onChange={(e) => setOv({ ...ov, route: e.target.value })} className={`${inp} w-40`} />
          <select value={ov.category} onChange={(e) => setOv({ ...ov, category: e.target.value })} className={inp}><option>Doméstico</option><option>Regional</option><option>Internacional</option></select>
          <Btn type="submit">Guardar</Btn>
        </form>
        {cls.data?.overrides.map((o) => <div key={o.route} className="text-sm">{o.route} → {o.category} <button className="ml-2 text-red-600 underline" onClick={() => void act(() => api.del(`/config/route-overrides/${o.route}`), cls.reload)}>remover</button></div>)}
      </Card>
      <Card title="Normalização de nomes de assistentes">
        <p className="mb-2 text-xs text-slate-500">Diferenças de maiúsculas, acentos e espaços já são unificadas. Use aliases apenas para fundir nomes que sabe serem a mesma pessoa.</p>
        <form onSubmit={sub(() => void act(() => api.put('/config/assistant-aliases', al), () => { setAl({ alias: '', canonical: '' }); aliases.reload(); }))} className="mb-3 flex flex-wrap gap-2">
          <input required placeholder="Nome como aparece na BD" value={al.alias} onChange={(e) => setAl({ ...al, alias: e.target.value })} className={inp} />
          <input required placeholder="Nome canónico" value={al.canonical} onChange={(e) => setAl({ ...al, canonical: e.target.value })} className={inp} />
          <Btn type="submit">Guardar alias</Btn>
        </form>
        {aliases.data?.aliases.map((a) => <div key={a.alias} className="text-sm">{a.alias} → {a.canonical} <button className="ml-2 text-red-600 underline" onClick={() => void act(() => api.del(`/config/assistant-aliases/${encodeURIComponent(a.alias)}`), aliases.reload)}>remover</button></div>)}
      </Card>
    </div>
  );
}

// ───────── utilizadores ─────────
export function UsersPage() {
  const { data, error, reload } = useLoad<{ users: (User & { active: boolean })[] }>('/users');
  const [f, setF] = useState({ email: '', name: '', password: '', role: 'OPERATOR' });
  const [msg, setMsg] = useState<string | null>(null);
  const create = async (e: FormEvent) => { e.preventDefault(); setMsg(null); try { await api.post('/users', f); setF({ email: '', name: '', password: '', role: 'OPERATOR' }); reload(); } catch (err) { setMsg((err as Error).message); } };
  const toggle = async (u: User & { active: boolean }) => { try { await api.patch(`/users/${u.id}`, { active: !u.active }); reload(); } catch (err) { setMsg((err as Error).message); } };
  const inp = 'rounded-lg border border-slate-300 px-2 py-1 text-sm';
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Utilizadores</h1>
      {(error || msg) && <ErrorBox message={error ?? msg ?? ''} />}
      <Card title="Novo utilizador">
        <form onSubmit={(e) => void create(e)} className="flex flex-wrap gap-2">
          <input required type="email" placeholder="E-mail" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={inp} />
          <input required placeholder="Nome" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inp} />
          <input required type="password" minLength={12} placeholder="Palavra-passe (≥12)" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} className={inp} />
          <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} className={inp}><option value="OPERATOR">Operador</option><option value="ANALYST">Analista</option><option value="SUPERVISOR">Supervisor</option><option value="ADMIN">Administrador</option></select>
          <Btn type="submit">Criar</Btn>
        </form>
      </Card>
      <Card>
        {data && <DataTable<User & { active: boolean }> rowKey={(u) => u.id} rows={data.users} columns={[
          { key: 'n', header: 'Nome', value: (u) => u.name }, { key: 'e', header: 'E-mail', value: (u) => u.email }, { key: 'r', header: 'Papel', value: (u) => u.role },
          { key: 'a', header: 'Estado', value: (u) => (u.active ? 'Activo' : 'Inactivo') },
          { key: 'x', header: '', value: () => '', render: (u) => <button className="text-brand underline" onClick={() => void toggle(u)}>{u.active ? 'Desactivar' : 'Activar'}</button> },
        ]} />}
      </Card>
    </div>
  );
}
