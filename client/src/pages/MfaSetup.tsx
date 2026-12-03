import { useState } from 'react';
import { api } from '../services/api';
import { Btn, ErrorBox } from '../components/ui';

/** MFA obrigatório para administradores: configuração com aplicação autenticadora (TOTP). */
export function MfaSetup() {
  const [info, setInfo] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const start = async () => { try { setInfo(await api.post('/auth/mfa/setup')); } catch (e) { setError((e as Error).message); } };
  const enable = async () => { try { await api.post('/auth/mfa/enable', { code }); window.location.reload(); } catch (e) { setError((e as Error).message); } };
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md space-y-3 rounded-xl bg-white p-6 shadow ring-1 ring-slate-200">
        <h1 className="text-lg font-bold">Activar autenticação em dois passos</h1>
        <p className="text-sm text-slate-600">As contas de administrador exigem MFA. Use uma aplicação autenticadora (Google Authenticator, Microsoft Authenticator, Aegis…).</p>
        {error && <ErrorBox message={error} />}
        {!info ? <Btn onClick={() => void start()}>Gerar chave</Btn> : (
          <>
            <p className="text-sm">Adicione uma conta manualmente com esta chave (tipo: baseada em tempo):</p>
            <code className="block break-all rounded bg-slate-100 p-2 text-sm">{info.secret}</code>
            <label className="block text-sm">Código de 6 dígitos<input inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
            <Btn disabled={code.length !== 6} onClick={() => void enable()}>Confirmar e activar</Btn>
          </>
        )}
      </div>
    </div>
  );
}
