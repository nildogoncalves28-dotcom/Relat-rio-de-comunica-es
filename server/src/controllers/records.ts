import type { Request, Response } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../config/db.ts';
import { isoToUtc, isValidIso } from '../utils/dates.ts';
import { rowToRecord } from '../services/analytics/repository.ts';

const iso = z.string().refine(isValidIso, 'Data inválida (AAAA-MM-DD)');
const schema = z.object({
  from: iso.optional(), to: iso.optional(), reason: z.string().optional(), route: z.string().optional(),
  flightNo: z.string().optional(), search: z.string().max(100).optional(),
  incomplete: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

export async function listRecords(req: Request, res: Response) {
  const q = schema.parse(req.query);
  const where: Prisma.CommunicationRecordWhereInput = {
    sentDate: { gte: q.from ? isoToUtc(q.from) : undefined, lte: q.to ? isoToUtc(q.to) : undefined },
    reason: q.reason, route: q.route?.toUpperCase(), flightNo: q.flightNo?.toUpperCase(),
    validationStatus: q.incomplete === 'true' ? 'INCOMPLETE' : undefined,
    OR: q.search ? [
      { flightNo: { contains: q.search, mode: 'insensitive' } }, { route: { contains: q.search, mode: 'insensitive' } },
      { handlerSmsEmail: { contains: q.search, mode: 'insensitive' } }, { handlerIvr: { contains: q.search, mode: 'insensitive' } },
      { handlerWhatsapp: { contains: q.search, mode: 'insensitive' } }, { validator: { contains: q.search, mode: 'insensitive' } },
    ] : undefined,
  };
  const [total, rows] = await Promise.all([
    prisma.communicationRecord.count({ where }),
    prisma.communicationRecord.findMany({ where, orderBy: [{ sentDate: 'desc' }, { createdAt: 'desc' }], skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
  ]);
  res.json({ total, page: q.page, pageSize: q.pageSize, items: rows.map((r) => ({ ...rowToRecord(r), missingFields: r.missingFields, validationStatus: r.validationStatus })) });
}
