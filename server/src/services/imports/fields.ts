import { normalizeText } from '../../utils/text.ts';

export type FieldKey =
  | 'sentDate'
  | 'flightDate'
  | 'flightNo'
  | 'route'
  | 'time'
  | 'reason'
  | 'qtySms'
  | 'qtyEmail'
  | 'qtyIvr'
  | 'qtyWhatsapp'
  | 'qtyOutbound'
  | 'handlerSmsEmail'
  | 'handlerIvr'
  | 'handlerWhatsapp'
  | 'validator'
  | 'externalId';

export const FIELD_LABELS: Record<FieldKey, string> = {
  sentDate: 'Data de envio',
  flightDate: 'Data de voo',
  flightNo: 'Nº de voo',
  route: 'Percurso',
  time: 'Horário',
  reason: 'Motivo de contacto',
  qtySms: 'Nº de contactos SMS',
  qtyEmail: 'Nº de contactos E-MAIL',
  qtyIvr: 'Nº de contactos IVR',
  qtyWhatsapp: 'Nº de contactos Whatsapp',
  qtyOutbound: 'Nº de contactos OUTBOUND',
  handlerSmsEmail: 'Quem tratou SMS & E-Mail?',
  handlerIvr: 'Quem tratou IVR?',
  handlerWhatsapp: 'Quem tratou Whatsapp?',
  validator: 'Quem Validou?',
  externalId: 'Identificador único',
};

export const REQUIRED_FIELDS: FieldKey[] = ['sentDate', 'reason'];
export const QTY_FIELDS: FieldKey[] = ['qtySms', 'qtyEmail', 'qtyIvr', 'qtyWhatsapp', 'qtyOutbound'];

const SIMPLE: [FieldKey, RegExp][] = [
  ['sentDate', /^data (de )?envio$/],
  ['flightDate', /^data (de )?voo$/],
  ['flightNo', /^(n de voo|n voo|numero de voo|num voo|voo)$/],
  ['route', /^(percurso|rota|trajeto|trajecto)$/],
  ['time', /^(horario|hora)$/],
  ['reason', /^motivo( de contacto| do contacto)?$/],
  ['validator', /^quem validou$/],
  ['externalId', /^(id|identificador|identificador unico|id unico|referencia)$/],
];

/** Canal a partir de um texto já normalizado (sem confundir com "quem tratou ..."). */
export function channelFieldOf(norm: string): FieldKey | null {
  if (/\bivr\b/.test(norm)) return 'qtyIvr';
  if (/\bsms\b/.test(norm)) return 'qtySms';
  if (/\be ?mail\b/.test(norm)) return 'qtyEmail';
  if (/whats ?app/.test(norm)) return 'qtyWhatsapp';
  if (/\boutbound\b/.test(norm)) return 'qtyOutbound';
  return null;
}

/** Mapeia um cabeçalho (1 nível, ou os 2 níveis já combinados) para um campo. */
export function matchField(rawLabel: string, extra: Partial<Record<FieldKey, string[]>> = {}): FieldKey | null {
  const norm = normalizeText(rawLabel);
  if (!norm) return null;
  for (const [field, aliases] of Object.entries(extra) as [FieldKey, string[]][]) {
    if (aliases.some((a) => normalizeText(a) === norm)) return field;
  }
  if (/^quem tratou/.test(norm)) {
    if (/\bivr\b/.test(norm)) return 'handlerIvr';
    if (/whats ?app/.test(norm)) return 'handlerWhatsapp';
    if (/\bsms\b|\be ?mail\b/.test(norm)) return 'handlerSmsEmail';
    return null;
  }
  for (const [field, re] of SIMPLE) if (re.test(norm)) return field;
  // canais: "nº de contactos sms", "contactos ivr" ou apenas "sms"
  if (/^(n de )?contactos?\b/.test(norm) || /^(sms|e ?mail|ivr|whats ?app|outbound)$/.test(norm)) {
    return channelFieldOf(norm);
  }
  return null;
}
