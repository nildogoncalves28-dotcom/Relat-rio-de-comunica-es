import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/db.ts';
import { addDays, isoToUtc, utcToIso } from '../../utils/dates.ts';
import { buildPeriods } from '../calendar/weeks.ts';
import { buildReport } from './compute.ts';
import type { Report } from './compute.ts';
import type { CommRecord, Filters } from './types.ts';
import { loadAliases, loadClassifier } from '../settings.ts';

type Row = Prisma.CommunicationRecordGetPayload<object>;

export function rowToRecord(r: Row): CommRecord {
  return {
    id: r.id,
    sentDate: utcToIso(r.sentDate),
    flightDate: r.flightDate ? utcToIso(r.flightDate) : null,
    flightNo: r.flightNo,
    route: r.route,
    time: r.time,
    reason: r.reason,
    qty: { SMS: r.qtySms, EMAIL: r.qtyEmail, IVR: r.qtyIvr, WHATSAPP: r.qtyWhatsapp, OUTBOUND: r.qtyOutbound },
    handlers: { smsEmail: r.handlerSmsEmail, ivr: r.handlerIvr, whatsapp: r.handlerWhatsapp },
    validator: r.validator,
  };
}

/** Carrega apenas a janela necessária (semana homóloga … semana actual). */
export async function fetchWindow(referenceDate: string): Promise<CommRecord[]> {
  const p = buildPeriods(referenceDate);
  const rows = await prisma.communicationRecord.findMany({
    where: {
      OR: [p.homologous, p.last, p.current].map((w) => ({ sentDate: { gte: isoToUtc(w.start), lte: isoToUtc(w.end) } })),
    },
  });
  return rows.map(rowToRecord);
}

export async function reportFromDb(referenceDate: string, filters: Filters): Promise<Report> {
  const [records, classifier, aliases] = await Promise.all([fetchWindow(referenceDate), loadClassifier(), loadAliases()]);
  return buildReport(records, { referenceDate, filters, classifier, aliases });
}

export { addDays };
