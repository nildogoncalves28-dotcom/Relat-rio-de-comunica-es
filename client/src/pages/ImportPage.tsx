import { useState } from 'react';
import type { ChangeEvent } from 'react';
import { api } from '../services/api';
import { Btn, Card, ErrorBox } from '../components/ui';
import { DataTable } from '../tables/DataTable';
import { useReport } from '../hooks/useReport';

type FieldKey = string;
interface Column { index: number; label: string; field: FieldKey | null }
interface Detection { ok: boolean; headerRow: number; levels: 1 | 2; dataStartRow: number; mapping: Record<string, number>; columns: Column[]; missingRequired: string[] }
interface SampleRow { row: number; status: string; record?: Record<string, unknown>; issues: { severity: string; message: string; column: string | null }[] }
interface Summary { total: number; valid: number; rejected: number; ignored: number; duplicates: number; suspected: number; warnings: number }
interface Preview { needsMapping: boolean; batchId?: string; detection: Detection; summary?: Summary; sample: SampleRow[] | unknown[][]; sheets: string[]; sheetName: string | null }
interface ErrItem { id: string; row: number; column: string | null; severity: string; message: string; rawValue: string | null }

const LABELS: Record<string, string> = {
  sentDate: 'Data de envio', flightDate: 'Data de voo', flightNo: 'Nº de voo', route: 'Percurso', time: 'Horário', reason: 'Motivo de contacto',
  qtySms: 'Contactos SMS', qtyEmail: 'Contactos E-MAIL', qtyIvr: 'Contactos IVR', qtyWhatsapp: 'Contactos Whatsapp', qtyOutbound: 'Contactos OUTBOUND',
  handlerSmsEmail: 'Quem tratou SMS & E-Mail', handlerIvr: 'Quem tratou IVR', handlerWhatsapp: 'Quem tratou Whatsapp', validator: 'Quem validou', externalId: 'Identificador único',
};
const STATUS: Record<string, string> = { valid: 'Válido', rejected: 'Rejeitado', ignored: 'Ignorado', duplicate: 'Duplicado', suspected_duplicate: 'Suspeito de duplicação' };

export function ImportPage() {
  const { reload } = useReport();
  const [file, setFile] = useState<File | null>(null);
  const [sheet, setSheet] = useState('');
  const [prev, setPrev] = useState<Preview | null>(null);
  const [manual, setManual] = useState<Record<string, number | ''>>({});
  const [errors, setErrors] = useState<ErrItem[] | null>(null);
  const [includeSuspected, setIncludeSuspected] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (useManual: boolean) => {
    if (!file) return;
    setBusy(true); setError(null); setMsg(null); setErrors(null);
    try {
      const form = new FormData();
      form.append('file', file);
      if (sheet) form.append('sheet', sheet);
      if (useManual) {
        const mapping = Object.fromEntries(Object.entries(manual).filter(([, v]) => v !== '')) as Record<string, number>;
        form.append('mapping', JSON.stringify(mapping));
        form.append('headerRow', String(prev?.detection.headerRow ?? 0));
        form.append('headerLevels', String(prev?.detection.levels ?? 1));
      }
      const p = await api.upload<Preview>('/imports/preview', form);
      setPrev(p);
      if (p.batchId) {
        const e = await api.get<{ items: ErrItem[] }>(`/imports/${p.batchId}/errors?pageSize=200`);
        setErrors(e.items);
      }
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const confirm = async () => {
    if (!prev?.batchId) return;
    setBusy(true); setError(null);
    try {
      const r = await api.post<{ imported: number; skipped: number }>(`/imports/${prev.batchId}/confirm`, { includeSuspected });
      setMsg(`Importação concluída: ${r.imported} registo(s) importado(s), ${r.skipped} ignorado(s). Registos rejeitados continuam consultáveis no histórico.`);
      setPrev(null); setFile(null); reload();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  // LIMPAR IMPORTAÇÃO (antes de confirmar): cancela o lote pendente, limpa a pré-visualização e não toca na base principal.
  const cancel = async () => {
    if (prev?.batchId) await api.post(`/imports/${prev.batchId}/cancel`);
    setPrev(null); setFile(null); setErrors(null); setManual({}); setSheet('');
    setMsg('Importação pendente cancelada. Nenhum registo foi gravado. Depois de confirmar, use “Reverter importação” no Histórico.');
  };
  const onFile = (e: ChangeEvent<HTMLInputElement>) => { setFile(e.target.files?.[0] ?? null); setPrev(null); setMsg(null); };
  const s = prev?.summary;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Importar BD (Excel / CSV)</h1>
      {error && <ErrorBox message={error} />}
      {msg && <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 ring-1 ring-emerald-200">{msg}</div>}
      <Card title="1. Seleccionar ficheiro">
        <div className="flex flex-wrap items-center gap-3">
          <input type="file" accept=".xlsx,.csv" onChange={onFile} aria-label="Ficheiro da BD" />
          {prev && prev.sheets.length > 1 && (
            <select value={sheet || prev.sheetName || ''} onChange={(e) => setSheet(e.target.value)} className="rounded-lg border px-2 py-1 text-sm" aria-label="Folha">
              {prev.sheets.map((x) => <option key={x}>{x}</option>)}
            </select>
          )}
          <Btn disabled={!file || busy} onClick={() => void run(false)}>{busy ? 'A processar…' : 'Pré-visualizar'}</Btn>
          <Btn variant="ghost" disabled={!file && !prev} onClick={() => void cancel()}>LIMPAR IMPORTAÇÃO</Btn>
        </div>
        <p className="mt-2 text-xs text-slate-500">Nada é gravado nem apagado antes de confirmar. Datas no formato DD/MM/AAAA.</p>
      </Card>

      {prev?.needsMapping && (
        <Card title="2. Mapeamento manual de colunas">
          <p className="mb-3 text-sm text-amber-700">Não foi possível reconhecer todos os campos obrigatórios (em falta: {prev.detection.missingRequired.map((f) => LABELS[f] ?? f).join(', ') || 'pelo menos um canal'}). Indique a coluna de cada campo.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(LABELS).map(([f, label]) => (
              <label key={f} className="text-sm">{label}
                <select value={manual[f] ?? prev.detection.mapping[f] ?? ''} onChange={(e) => setManual({ ...manual, [f]: e.target.value === '' ? '' : Number(e.target.value) })} className="mt-1 block w-full rounded-lg border px-2 py-1">
                  <option value="">— não existe —</option>
                  {prev.detection.columns.map((c) => <option key={c.index} value={c.index}>{c.index + 1}: {c.label || '(vazio)'}</option>)}
                </select>
              </label>
            ))}
          </div>
          <div className="mt-3"><Btn disabled={busy} onClick={() => void run(true)}>Aplicar mapeamento</Btn></div>
        </Card>
      )}

      {s && prev && !prev.needsMapping && (
        <>
          <Card title="2. Resumo">
            <div className="grid gap-2 text-sm sm:grid-cols-3 lg:grid-cols-6">
              {([['Válidos', s.valid], ['Rejeitados', s.rejected], ['Ignorados (vazios)', s.ignored], ['Duplicados (ID)', s.duplicates], ['Suspeitos de duplicação', s.suspected], ['Avisos', s.warnings]] as const).map(([l, n]) => (
                <div key={l} className="rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200"><div className="text-xs text-slate-500">{l}</div><div className="text-xl font-bold">{n}</div></div>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">Cabeçalho na linha {prev.detection.headerRow + 1} ({prev.detection.levels} nível/níveis). Colunas reconhecidas: {Object.keys(prev.detection.mapping).map((k) => LABELS[k] ?? k).join(', ')}.</p>
          </Card>
          <Card title="Pré-visualização (primeiras 25 linhas)">
            <DataTable searchable={false} pageSize={25} rowKey={(r: SampleRow) => String(r.row)} rows={prev.sample as SampleRow[]} columns={[
              { key: 'row', header: 'Linha', value: (r: SampleRow) => r.row, align: 'right' },
              { key: 'st', header: 'Estado', value: (r: SampleRow) => STATUS[r.status] ?? r.status },
              { key: 'dt', header: 'Envio', value: (r: SampleRow) => String(r.record?.sentDate ?? '') },
              { key: 'fl', header: 'Voo', value: (r: SampleRow) => String(r.record?.flightNo ?? '') },
              { key: 'ro', header: 'Percurso', value: (r: SampleRow) => String(r.record?.route ?? '') },
              { key: 're', header: 'Motivo', value: (r: SampleRow) => String(r.record?.reason ?? '') },
              { key: 'q', header: 'SMS/E-MAIL/IVR/WA/OUT', value: (r: SampleRow) => r.record ? [r.record.qtySms, r.record.qtyEmail, r.record.qtyIvr, r.record.qtyWhatsapp, r.record.qtyOutbound].join(' / ') : '' },
              { key: 'is', header: 'Observações', value: (r: SampleRow) => r.issues.map((i) => i.message).join('; ') },
            ]} />
          </Card>
          {errors && errors.length > 0 && (
            <Card title="Erros e avisos por linha e coluna (até 200)">
              <DataTable rowKey={(e: ErrItem) => e.id} rows={errors} pageSize={15} columns={[
                { key: 'row', header: 'Linha', value: (e: ErrItem) => e.row, align: 'right' },
                { key: 'col', header: 'Coluna', value: (e: ErrItem) => e.column ?? '—' },
                { key: 'sev', header: 'Tipo', value: (e: ErrItem) => (e.severity === 'ERROR' ? 'Erro' : 'Aviso') },
                { key: 'msg', header: 'Mensagem', value: (e: ErrItem) => e.message },
                { key: 'raw', header: 'Valor', value: (e: ErrItem) => e.rawValue ?? '' },
              ]} />
            </Card>
          )}
          <Card title="3. Confirmar">
            {s.suspected > 0 && (
              <label className="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={includeSuspected} onChange={(e) => setIncludeSuspected(e.target.checked)} />
                Importar também as {s.suspected} linhas suspeitas de duplicação (por omissão ficam de fora para revisão)</label>
            )}
            <div className="flex gap-2">
              <Btn disabled={busy || (s.valid === 0 && !(includeSuspected && s.suspected > 0))} onClick={() => void confirm()}>Importar registos válidos</Btn>
              <Btn variant="ghost" onClick={() => void cancel()}>LIMPAR IMPORTAÇÃO</Btn>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
