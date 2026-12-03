import type { Request, Response } from 'express';
import { z } from 'zod';
import { reportFromDb } from '../services/analytics/repository.ts';
import type { Report } from '../services/analytics/compute.ts';
import { CHANNELS } from '../services/analytics/types.ts';
import { isValidIso, utcToIso } from '../utils/dates.ts';
import { can } from '../services/authorization/permissions.ts';

const list = z.string().optional().transform((s) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : undefined));

export const querySchema = z.object({
  ref: z.string().refine(isValidIso, 'ref deve ser AAAA-MM-DD').optional(),
  reasons: list,
  channels: list.pipe(z.array(z.enum(CHANNELS)).optional()),
  assistants: list,
  routes: list,
});

export async function getReport(req: Request): Promise<Report> {
  const q = querySchema.parse(req.query);
  const ref = q.ref ?? utcToIso(new Date()); // data de referência do sistema
  const r = await reportFromDb(ref, { reasons: q.reasons, channels: q.channels, assistants: q.assistants, routes: q.routes });
  // quem não tem 'productivity.read' não recebe a análise por assistente (nem em exportações)
  if (req.user && !can(req.user.role, 'productivity.read', req.user.extraPermissions)) {
    r.assistants = { rows: [], reasons: r.reasons, totalCurrent: 0, unidentifiedRecordsCurrent: 0, conflictRecordsCurrent: 0 };
  }
  return r;
}

const pick = <K extends keyof Report>(...keys: K[]) => async (req: Request, res: Response) => {
  const r = await getReport(req);
  res.json({ periods: r.periods, filters: r.filters, reasons: r.reasons, ...Object.fromEntries(keys.map((k) => [k, r[k]])) });
};

export const periods = pick('weeks', 'kpis');
export const variations = pick('variations');
export const channels = pick('channels');
export const assistants = pick('assistants');
export const routesInfo = pick('routesInfo');
export const topRoutes = pick('topRoutes');
export const fullReport = async (req: Request, res: Response) => res.json(await getReport(req));
