import type { Request, Response } from 'express';
import { getReport } from './analytics.ts';
import { prisma } from '../config/db.ts';
import { audit } from '../services/audit/audit.ts';
import { reportToExcel } from '../services/exports/excel.ts';
import { reportToPdf } from '../services/exports/pdf.ts';

export async function excel(req: Request, res: Response) {
  const r = await getReport(req);
  await audit(prisma, { action: 'EXPORT', userId: req.user!.id, ip: req.ip, details: { format: 'excel', ref: r.periods.referenceDate } });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="relatorio-${r.periods.referenceDate}.xlsx"`);
  res.send(await reportToExcel(r));
}
export async function pdf(req: Request, res: Response) {
  const r = await getReport(req);
  await audit(prisma, { action: 'EXPORT', userId: req.user!.id, ip: req.ip, details: { format: 'pdf', ref: r.periods.referenceDate } });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="relatorio-${r.periods.referenceDate}.pdf"`);
  res.send(await reportToPdf(r));
}
