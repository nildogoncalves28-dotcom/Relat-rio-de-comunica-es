import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.ts';
import { prisma } from '../config/db.ts';
import { HttpError } from './error.ts';
import { can } from '../services/authorization/permissions.ts';
import type { Permission, Role } from '../services/authorization/permissions.ts';

export type { Role };
export interface AuthUser {
  id: string; email: string; name: string; role: Role; extraPermissions: string[];
  /** Administrador sem MFA activo: só pode concluir a configuração do MFA. */
  mfaSetupRequired: boolean;
}

declare module 'express-serve-static-core' {
  interface Request { user?: AuthUser }
}

export const COOKIE_NAME = 'rc_token';
export const CSRF_COOKIE = 'rc_csrf';

export function signToken(userId: string, tokenVersion: number, mfaSetupRequired = false): string {
  return jwt.sign({ sub: userId, ver: tokenVersion, setup: mfaSetupRequired }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] });
}

export const cookieOptions = () => ({ httpOnly: true, sameSite: 'strict' as const, secure: env.COOKIE_SECURE === 'true', path: '/' });
export const csrfCookieOptions = () => ({ httpOnly: false, sameSite: 'strict' as const, secure: env.COOKIE_SECURE === 'true', path: '/' });
export const newCsrfToken = () => randomBytes(24).toString('hex');

export function permissionsOf(u: Pick<AuthUser, 'role' | 'extraPermissions'>): Permission[] {
  return (['reports.read', 'productivity.read', 'export', 'import', 'import.revert', 'history.read', 'audit.read', 'users.manage', 'settings.manage', 'backups.manage', 'data.purge'] as Permission[])
    .filter((p) => can(u.role, p, u.extraPermissions));
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = (req.cookies?.[COOKIE_NAME] as string | undefined) ?? (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : undefined);
    if (!token) throw new HttpError(401, 'Sessão em falta');
    let claims: jwt.JwtPayload;
    try { claims = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload; } catch { throw new HttpError(401, 'Sessão inválida ou expirada'); }
    const user = await prisma.user.findUnique({ where: { id: String(claims.sub) } });
    if (!user || !user.active || user.tokenVersion !== claims.ver) throw new HttpError(401, 'Sessão revogada ou utilizador inactivo');
    req.user = { id: user.id, email: user.email, name: user.name, role: user.role, extraPermissions: user.extraPermissions, mfaSetupRequired: !!claims.setup };
    // administrador sem MFA só pode concluir a configuração do MFA
    if (req.user.mfaSetupRequired && !/^\/auth\/(mfa|me|logout)/.test(req.path)) throw new HttpError(403, 'Active o MFA para continuar');
    next();
  } catch (e) { next(e); }
}

/** A autorização é sempre verificada aqui, no backend. */
export const requirePermission = (perm: Permission) => (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user || !can(req.user.role, perm, req.user.extraPermissions)) return next(new HttpError(403, 'Sem permissão para esta operação'));
  next();
};

/** Protecção CSRF (double-submit): pedidos que alteram estado têm de enviar o cabeçalho X-CSRF-Token igual ao cookie. */
export function csrf(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (/^\/auth\/(login|reset)$/.test(req.path)) return next();
  const c = req.cookies?.[CSRF_COOKIE] as string | undefined, h = req.headers['x-csrf-token'];
  const ok = !!c && typeof h === 'string' && c.length === h.length && timingSafeEqual(Buffer.from(c), Buffer.from(h));
  next(ok ? undefined : new HttpError(403, 'Token CSRF inválido'));
}

export function httpsOnly(req: Request, res: Response, next: NextFunction) {
  // só em implementações HTTPS (COOKIE_SECURE=true); no Docker local por HTTP não se redirecciona
  if (env.NODE_ENV !== 'production' || env.COOKIE_SECURE !== 'true' || req.secure || req.headers['x-forwarded-proto'] === 'https') return next();
  if (req.method === 'GET') return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
  next(new HttpError(403, 'HTTPS obrigatório'));
}
