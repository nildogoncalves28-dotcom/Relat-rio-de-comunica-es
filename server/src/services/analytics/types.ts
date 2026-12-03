export const REASONS = [
  'Confirmação de Embarque',
  'Alteração de Horário',
  'Cancelamento',
  'Reacomodação',
] as const;
/** Linhas sem motivo (ou com motivo inválido): nunca se atribui um motivo por palpite. */
export const NO_REASON = 'Sem motivo identificado';

export const CHANNELS = ['SMS', 'EMAIL', 'IVR', 'WHATSAPP', 'OUTBOUND'] as const;
export type Channel = (typeof CHANNELS)[number];

export const UNASSIGNED = 'Sem assistente identificado';
export const NO_ROUTE = '(sem percurso)';

export type Qty = Record<Channel, number>;

/** Um registo operacional: pode ter quantidades em vários canais. */
export interface CommRecord {
  id: string;
  sentDate: string; // ISO — referência para contabilizar na semana
  flightDate: string | null;
  flightNo: string | null;
  route: string | null;
  time: string | null;
  reason: string;
  qty: Qty;
  handlers: { smsEmail: string | null; ivr: string | null; whatsapp: string | null };
  validator: string | null;
}

/** Unidade atómica de cálculo: (registo × canal) com quantidade > 0. */
export interface Contribution {
  recordId: string;
  sentDate: string;
  flightNo: string | null;
  /** Rota («Origem → Destino») resolvida pela lista de voos / código do percurso. */
  route: string | null;
  routeCode: string | null;
  reason: string; // já normalizada para o "balde" de motivo
  channel: Channel;
  qty: number;
  assistant: string | null;
}

export interface Filters {
  reasons?: string[];
  channels?: Channel[];
  assistants?: string[];
  routes?: string[];
}

export type RouteCategory = 'Doméstico' | 'Regional' | 'Internacional' | 'Não classificado';
export const ROUTE_CATEGORIES: RouteCategory[] = [
  'Doméstico',
  'Regional',
  'Internacional',
  'Não classificado',
];
