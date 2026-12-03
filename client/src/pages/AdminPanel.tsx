import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { Btn, Card, Empty, ErrorBox, Loading } from '../components/ui';
import { DataTable } from '../tables/DataTable';
import { useAuth } from '../hooks/useAuth';
import { fmtInt } from '../utils/format';

interface Status {
  api: { ok: boolean; uptimeSeconds: number };
  database: { ok: boolean; latencyMs: number; usedMb: number; limitMb: number; usedPercent: number };
  counts: { records: number; batches: number };
  lastImportAt: string | null;
  lastBackup: { at: string; sizeBytes: number; kind: string } | null;
  alerts: string[];
}
interface AuditItem { id: string; at: string; action: string; entity: string | null; entityId: string | null; ip: string | null; user: { name: string } | null; details: Record<string, unknown> }

/** Painel de administração: estado, alertas, backups cifrados, auditoria e eliminação global. */
export function AdminPanel() {
  const { user } = useAuth();
  const can = (p: string) => !!user?.permissions.includes(p as never);
  const [st, setSt] = useState<Status | null>(null);
  const [audit, setAudit] = useState<AuditItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pass, setPass] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [purge, setPurge] = useState({ confirmText: '', password: '', code: '' });

  const load = () => {
    api.get<Status>('/admin/status').then(setSt).catch((e: Error) => setError(e.message));
    if (can('audit.read')) api.get<{ items: AuditItem[] }>('/admin/audit?pageSize=100').then((r) => setAudit(r.items)).catch(() => undefined);
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const backup = async () => {
    setMsg(null);
    try {
      const res = await fetch('/api/admin/backups', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': document.cookie.split('; ').find((c) => c.startsWith('rc_csrf='))?.split('=')[1] ?? '' }, body: JSON.stringify({ passphrase: pass }) });
      if (!res.ok) throw new Error((await res.json()).error ?? 'Falha no backup');
      const url = URL.createObjectURL(await res.blob());
      Object.assign(document.createElement('a'), { href: url, download: `backup-${new Date().toISOString().slice(0, 10)}.enc.json` }).click();
      setMsg('Backup cifrado descarregado. Guarde-o e a palavra-passe fora desta plataforma.'); load();
    } catch (e) { setMsg((e as Error).message); }
  };
  const restore = async () => {
    if (!file) return;
    const form = new FormData(); form.append('file', file); form.append('passphrase', pass);
    try { const r = await api.upload<{ added: number; alreadyPresent: number }>('/admin/backups/restore', form); setMsg(`Restauro concluído: ${r.added} registos juntados, ${r.alreadyPresent} já existiam.`); load(); } catch (e) { setMsg((e as Error).message); }
  };
  const doPurge = async () => {
    if (!window.confirm('Eliminar TODOS os registos? Esta acção não pode ser desfeita.')) return;
    try { const r = await api.post<{ removed: number }>('/admin/purge', purge); setMsg(`Base eliminada (${r.removed} registos). O histórico e a auditoria foram mantidos.`); load(); } catch (e) { setMsg((e as Error).message); }
  };

  if (error) return <ErrorBox message={error} />;
  if (!st) return <Loading />;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Administração</h1>
      {st.alerts.map((a) => <div key={a} className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-200" role="alert">⚠ {a}</div>)}
      {msg && <div className="rounded-lg bg-slate-50 p-3 text-sm ring-1 ring-slate-200">{msg}</div>}
      <Card title="Estado">
        <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>API<br /><b>{st.api.ok ? 'Operacional' : 'Falha'}</b> · activa há {Math.round(st.api.uptimeSeconds / 60)} min</div>
          <div>Base de dados<br /><b>{st.database.ok ? 'Operacional' : 'Falha'}</b> · {st.database.latencyMs} ms</div>
          <div>Espaço utilizado<br /><b>{st.database.usedMb} MB de {st.database.limitMb} MB ({st.database.usedPercent}%)</b></div>
          <div>Último backup<br /><b>{st.lastBackup ? new Date(st.lastBackup.at).toLocaleString('pt-PT') : 'nunca'}</b></div>
          <div>Registos<br /><b>{fmtInt(st.counts.records)}</b></div><div>Lotes<br /><b>{fmtInt(st.counts.batches)}</b></div>
          <div>Última importação<br /><b>{st.lastImportAt ? new Date(st.lastImportAt).toLocaleString('pt-PT') : '—'}</b></div>
        </div>
      </Card>
      {can('backups.manage') && (
        <Card title="Backups cifrados (AES-256-GCM)">
          <p className="mb-2 text-xs text-slate-500">Sem a palavra-passe o ficheiro não pode ser aberto. Guarde-o num local independente do fornecedor. O restauro só junta registos novos; nunca apaga.</p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">Palavra-passe (mín. 12)<input type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} className="mt-1 block rounded-lg border border-slate-300 px-3 py-1.5" /></label>
            <Btn disabled={pass.length < 12} onClick={() => void backup()}>Exportar backup</Btn>
            <input type="file" accept=".json" onChange={(e) => setFile(e.target.files?.[0] ?? null)} aria-label="Ficheiro de backup" />
            <Btn variant="ghost" disabled={!file || pass.length < 12} onClick={() => void restore()}>Restaurar</Btn>
          </div>
        </Card>
      )}
      {can('audit.read') && (
        <Card title="Auditoria">
          {audit.length === 0 ? <Empty text="Sem registos de auditoria." /> : (
            <DataTable rowKey={(a: AuditItem) => a.id} rows={audit} columns={[
              { key: 'at', header: 'Data', value: (a: AuditItem) => a.at, render: (a: AuditItem) => new Date(a.at).toLocaleString('pt-PT') },
              { key: 'ac', header: 'Acção', value: (a: AuditItem) => a.action },
              { key: 'u', header: 'Utilizador', value: (a: AuditItem) => a.user?.name ?? '—' },
              { key: 'e', header: 'Entidade', value: (a: AuditItem) => [a.entity, a.entityId?.slice(0, 8)].filter(Boolean).join(' ') },
              { key: 'ip', header: 'IP', value: (a: AuditItem) => a.ip ?? '' },
            ]} />
          )}
        </Card>
      )}
      {can('data.purge') && (
        <Card title="Eliminar toda a base de dados">
          <p className="mb-2 text-sm text-red-700">Irreversível. Exige palavra-passe, código MFA e confirmação escrita. Faça um backup antes.</p>
          <div className="flex flex-wrap items-end gap-3">
            <input placeholder="ELIMINAR TUDO" value={purge.confirmText} onChange={(e) => setPurge({ ...purge, confirmText: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-1.5" />
            <input type="password" placeholder="Palavra-passe" autoComplete="current-password" value={purge.password} onChange={(e) => setPurge({ ...purge, password: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-1.5" />
            <input placeholder="Código MFA" inputMode="numeric" value={purge.code} onChange={(e) => setPurge({ ...purge, code: e.target.value })} className="w-32 rounded-lg border border-slate-300 px-3 py-1.5" />
            <Btn variant="danger" disabled={purge.confirmText !== 'ELIMINAR TUDO' || !purge.password || !purge.code} onClick={() => void doPurge()}>Eliminar tudo</Btn>
          </div>
        </Card>
      )}
    </div>
  );
}
