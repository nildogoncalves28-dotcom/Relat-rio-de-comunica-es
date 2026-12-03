import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db.ts';
import { HttpError } from '../middleware/error.ts';
import { hashPassword } from '../services/authentication/password.ts';
import { passwordProblems } from '../services/authentication/lockout.ts';
import { validExtras } from '../services/authorization/permissions.ts';
import { audit } from '../services/audit/audit.ts';

const role = z.enum(['ADMIN', 'SUPERVISOR', 'ANALYST', 'OPERATOR']);
const createSchema = z.object({ email: z.string().email(), name: z.string().min(2), password: z.string(), role, extraPermissions: z.array(z.string()).default([]) });
const updateSchema = z.object({ name: z.string().min(2).optional(), password: z.string().optional(), role: role.optional(), active: z.boolean().optional(), extraPermissions: z.array(z.string()).optional() });
const pub = { id: true, email: true, name: true, role: true, extraPermissions: true, active: true, mfaEnabled: true, createdAt: true, lastLoginAt: true } as const;

export async function listUsers(_req: Request, res: Response) {
  res.json({ users: await prisma.user.findMany({ select: pub, orderBy: { createdAt: 'asc' } }) });
}

export async function createUser(req: Request, res: Response) {
  const b = createSchema.parse(req.body);
  const problems = passwordProblems(b.password);
  if (problems.length) throw new HttpError(400, problems.join('; '));
  if (await prisma.user.findUnique({ where: { email: b.email.toLowerCase() } })) throw new HttpError(409, 'Já existe um utilizador com este e-mail');
  const user = await prisma.user.create({
    data: { email: b.email.toLowerCase(), name: b.name, role: b.role, extraPermissions: validExtras(b.extraPermissions), passwordHash: await hashPassword(b.password) },
    select: pub,
  });
  await audit(prisma, { action: 'USER_CREATE', userId: req.user!.id, entity: 'User', entityId: user.id, ip: req.ip, details: { role: b.role } });
  res.status(201).json({ user });
}

export async function updateUser(req: Request, res: Response) {
  const b = updateSchema.parse(req.body);
  const id = String(req.params.id);
  if (id === req.user!.id && (b.active === false || (b.role && b.role !== 'ADMIN'))) throw new HttpError(400, 'Não pode retirar o seu próprio acesso de administrador');
  if (b.password) {
    const problems = passwordProblems(b.password);
    if (problems.length) throw new HttpError(400, problems.join('; '));
  }
  const revoke = b.active === false || !!b.password || !!b.role || !!b.extraPermissions; // alterações de acesso terminam as sessões abertas
  const user = await prisma.user.update({
    where: { id },
    data: {
      name: b.name, role: b.role, active: b.active,
      extraPermissions: b.extraPermissions ? validExtras(b.extraPermissions) : undefined,
      passwordHash: b.password ? await hashPassword(b.password) : undefined,
      tokenVersion: revoke ? { increment: 1 } : undefined,
    },
    select: pub,
  });
  await audit(prisma, { action: b.role || b.extraPermissions ? 'PERMISSIONS_CHANGE' : 'USER_UPDATE', userId: req.user!.id, entity: 'User', entityId: id, ip: req.ip, details: { role: b.role, active: b.active, extra: b.extraPermissions } });
  res.json({ user });
}
