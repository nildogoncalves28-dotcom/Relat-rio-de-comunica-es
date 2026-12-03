import { createHash, randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db.ts';
import { COOKIE_NAME, CSRF_COOKIE, cookieOptions, csrfCookieOptions, newCsrfToken, permissionsOf, signToken } from '../middleware/auth.ts';
import { HttpError } from '../middleware/error.ts';
import { hashPassword, verifyPassword } from '../services/authentication/password.ts';
import { afterAttempt, isLocked, passwordProblems } from '../services/authentication/lockout.ts';
import { generateSecret, otpauthUrl, verifyTotp } from '../services/authentication/totp.ts';
import { audit } from '../services/audit/audit.ts';

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1), code: z.string().optional() });
let dummy: string | undefined; // hash fictício para igualar tempos quando o utilizador não existe

export async function login(req: Request, res: Response) {
  const { email, password, code } = loginSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  dummy ??= await hashPassword('dummy-password-not-used');
  if (user && isLocked(user)) {
    await audit(prisma, { action: 'LOGIN_FAILED', userId: user.id, ip: req.ip, details: { reason: 'conta bloqueada' } });
    throw new HttpError(429, 'Conta temporariamente bloqueada por tentativas falhadas. Tente mais tarde.');
  }
  const passOk = await verifyPassword(user?.passwordHash ?? dummy, password);
  let ok = !!user && user.active && passOk;
  if (ok && user!.mfaEnabled) {
    if (!code) return res.status(401).json({ error: 'Código MFA necessário', mfaRequired: true });
    ok = verifyTotp(user!.mfaSecret!, code);
  }
  if (user) {
    const next = afterAttempt(user, ok);
    await prisma.user.update({ where: { id: user.id }, data: { ...next, ...(ok ? { lastLoginAt: new Date() } : {}) } });
  }
  if (!ok || !user) {
    await audit(prisma, { action: 'LOGIN_FAILED', userId: user?.id, ip: req.ip, details: { email: email.toLowerCase() } });
    throw new HttpError(401, 'Credenciais inválidas');
  }
  const setup = user.role === 'ADMIN' && !user.mfaEnabled; // MFA obrigatório para administradores
  res.cookie(COOKIE_NAME, signToken(user.id, user.tokenVersion, setup), { ...cookieOptions(), maxAge: 12 * 3600 * 1000 });
  res.cookie(CSRF_COOKIE, newCsrfToken(), { ...csrfCookieOptions(), maxAge: 12 * 3600 * 1000 });
  await audit(prisma, { action: 'LOGIN', userId: user.id, ip: req.ip });
  const au = { id: user.id, email: user.email, name: user.name, role: user.role, extraPermissions: user.extraPermissions };
  res.json({ user: { ...au, permissions: permissionsOf(au), mfaSetupRequired: setup } });
}

export async function logout(req: Request, res: Response) {
  res.clearCookie(COOKIE_NAME, cookieOptions());
  res.clearCookie(CSRF_COOKIE, csrfCookieOptions());
  res.json({ ok: true });
}

/** Revoga todas as sessões do utilizador. */
export async function logoutAll(req: Request, res: Response) {
  await prisma.user.update({ where: { id: req.user!.id }, data: { tokenVersion: { increment: 1 } } });
  await audit(prisma, { action: 'LOGOUT', userId: req.user!.id, ip: req.ip, details: { all: true } });
  res.clearCookie(COOKIE_NAME, cookieOptions());
  res.json({ ok: true });
}

export function me(req: Request, res: Response) {
  const u = req.user!;
  res.json({ user: { ...u, permissions: permissionsOf(u) } });
}

export async function mfaSetup(req: Request, res: Response) {
  const secret = generateSecret();
  await prisma.user.update({ where: { id: req.user!.id }, data: { mfaSecret: secret, mfaEnabled: false } });
  res.json({ secret, otpauthUrl: otpauthUrl(req.user!.email, 'Relatorio Comunicacoes', secret) });
}

export async function mfaEnable(req: Request, res: Response) {
  const { code } = z.object({ code: z.string() }).parse(req.body);
  const u = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!u?.mfaSecret || !verifyTotp(u.mfaSecret, code)) throw new HttpError(400, 'Código inválido');
  const v = u.tokenVersion + 1; // novas sessões já com MFA
  await prisma.user.update({ where: { id: u.id }, data: { mfaEnabled: true, tokenVersion: v } });
  await audit(prisma, { action: 'MFA_ENABLE', userId: u.id, ip: req.ip });
  res.cookie(COOKIE_NAME, signToken(u.id, v, false), { ...cookieOptions(), maxAge: 12 * 3600 * 1000 });
  res.json({ ok: true });
}

/** Administrador emite um token de uso único (válido 1 h); só o hash fica guardado. */
export async function issueResetToken(req: Request, res: Response) {
  const token = randomBytes(32).toString('hex');
  await prisma.passwordReset.create({ data: { userId: String(req.params.id), tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + 3600_000) } });
  await audit(prisma, { action: 'PASSWORD_RESET', userId: req.user!.id, entity: 'User', entityId: String(req.params.id), ip: req.ip, details: { issued: true } });
  res.status(201).json({ token, expiresInMinutes: 60 });
}

export async function resetPassword(req: Request, res: Response) {
  const { token, newPassword } = z.object({ token: z.string().min(32), newPassword: z.string() }).parse(req.body);
  const problems = passwordProblems(newPassword);
  if (problems.length) throw new HttpError(400, problems.join('; '));
  const r = await prisma.passwordReset.findUnique({ where: { tokenHash: createHash('sha256').update(token).digest('hex') } });
  if (!r || r.usedAt || r.expiresAt < new Date()) throw new HttpError(400, 'Token inválido ou expirado');
  await prisma.$transaction([
    prisma.passwordReset.update({ where: { id: r.id }, data: { usedAt: new Date() } }),
    prisma.user.update({ where: { id: r.userId }, data: { passwordHash: await hashPassword(newPassword), tokenVersion: { increment: 1 }, failedLogins: 0, lockedUntil: null } }),
  ]);
  await audit(prisma, { action: 'PASSWORD_RESET', userId: r.userId, ip: req.ip, details: { completed: true } });
  res.json({ ok: true });
}
