/** Política de bloqueio contra força bruta (pura, testável). */
export const MAX_FAILED = 5;
export const LOCK_MINUTES = 15;

export interface LoginState { failedLogins: number; lockedUntil: Date | null }

export const isLocked = (s: LoginState, now = new Date()): boolean => !!s.lockedUntil && s.lockedUntil > now;

export function afterAttempt(s: LoginState, success: boolean, now = new Date()): LoginState {
  if (success) return { failedLogins: 0, lockedUntil: null };
  const failed = (s.lockedUntil && s.lockedUntil <= now ? 0 : s.failedLogins) + 1;
  return failed >= MAX_FAILED
    ? { failedLogins: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000) }
    : { failedLogins: failed, lockedUntil: null };
}

/** Palavra-passe: mínimo 12 caracteres, com pelo menos 3 de 4 classes. */
export function passwordProblems(pw: string): string[] {
  const p: string[] = [];
  if (pw.length < 12) p.push('Mínimo 12 caracteres');
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  if (classes < 3) p.push('Use pelo menos 3 de: minúsculas, maiúsculas, dígitos, símbolos');
  return p;
}
