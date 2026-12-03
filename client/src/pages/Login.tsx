import { useState } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '../hooks/useAuth';
import { Btn, ErrorBox } from '../components/ui';
import { ApiError } from '../services/api';

export function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [needCode, setNeedCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null);
    try { await login(email, password, code || undefined); } catch (err) {
      if (err instanceof ApiError && (err.details as { mfaRequired?: boolean } | undefined)?.mfaRequired) { setNeedCode(true); setError(null); } else setError((err as Error).message);
    } finally { setBusy(false); }
  };
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={(e) => void submit(e)} className="w-full max-w-sm space-y-3 rounded-xl bg-white p-6 shadow ring-1 ring-slate-200">
        <h1 className="text-lg font-bold">Relatório de Comunicações</h1>
        {error && <ErrorBox message={error} />}
        <label className="block text-sm">E-mail<input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
        <label className="block text-sm">Palavra-passe<input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
        {needCode && <label className="block text-sm">Código MFA (6 dígitos)<input inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>}
        <Btn type="submit" disabled={busy}>{busy ? 'A entrar…' : 'Entrar'}</Btn>
      </form>
    </div>
  );
}
