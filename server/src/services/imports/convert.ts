import type { CommRecord } from '../analytics/types.ts';
import type { NewRecord } from './parse.ts';

export function newToCommRecord(n: NewRecord, id: string): CommRecord {
  return {
    id,
    sentDate: n.sentDate,
    flightDate: n.flightDate,
    flightNo: n.flightNo,
    route: n.route,
    time: n.time,
    reason: n.reason,
    qty: { SMS: n.qtySms, EMAIL: n.qtyEmail, IVR: n.qtyIvr, WHATSAPP: n.qtyWhatsapp, OUTBOUND: n.qtyOutbound },
    handlers: { smsEmail: n.handlerSmsEmail, ivr: n.handlerIvr, whatsapp: n.handlerWhatsapp },
    validator: n.validator,
  };
}
