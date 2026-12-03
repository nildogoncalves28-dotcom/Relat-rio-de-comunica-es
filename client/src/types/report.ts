export type Channel = 'SMS' | 'EMAIL' | 'IVR' | 'WHATSAPP' | 'OUTBOUND';
export const CHANNELS: Channel[] = ['SMS', 'EMAIL', 'IVR', 'WHATSAPP', 'OUTBOUND'];
export const CHANNEL_LABEL: Record<Channel, string> = { SMS: 'SMS', EMAIL: 'E-MAIL', IVR: 'IVR', WHATSAPP: 'WhatsApp', OUTBOUND: 'OUTBOUND' };
export const REASONS = ['Confirmação de Embarque', 'Alteração de Horário', 'Cancelamento', 'Reacomodação'];
export type Category = 'Doméstico' | 'Regional' | 'Internacional' | 'Não classificado';
export const CATEGORIES: Category[] = ['Doméstico', 'Regional', 'Internacional', 'Não classificado'];

export interface Period { start: string; end: string }
export interface Periods { referenceDate: string; current: Period; last: Period; homologous: Period }
export interface Variation { absolute: number; percent: number | null }
/** REGISTOS = contagem de linhas (1 por linha). MENSAGENS = soma das quantidades dos canais. Nunca se somam. */
export interface DayRow { date: string; label: string; byReason: Record<string, number>; records: number; byChannel: Record<Channel, number>; messages: number }
export interface WeekTable { period: Period; reasons: string[]; rows: DayRow[]; totals: { byReason: Record<string, number>; records: number; byChannel: Record<Channel, number>; messages: number } }
export interface VariationRow { label: string; current: number; last: number; homologous: number; vsLast: Variation; vsHomologous: Variation }
export interface ChannelRow { channel: Channel; current: number; last: number; homologous: number }
type PeriodDetail = { byReason: Record<string, number>; routes: [string, number][] };
export interface AssistantRow {
  assistant: string; rank: number; /** linhas */ current: number; last: number; homologous: number; vsLast: Variation; vsHomologous: Variation; shareCurrent: number;
  byReason: Record<string, number>; topReason: string | null; routes: [string, number][]; topRoute: { route: string; records: number } | null; withoutRoute: number;
  byPeriod: { current: PeriodDetail; last: PeriodDetail; homologous: PeriodDetail };
}
export interface AssistantsReport { rows: AssistantRow[]; reasons: string[]; totalCurrent: number; unidentifiedRecordsCurrent: number; conflictRecordsCurrent: number }
export interface CategoryTable { byCategory: Record<Category, { byReason: Record<string, number>; records: number }> }
export interface UnclassifiedRoute { route: string; records: number; messages: number; why: string }
export interface RoutesInfo { reasons: string[]; current: CategoryTable; last: CategoryTable; homologous: CategoryTable; unclassified: UnclassifiedRoute[] }
export interface TopRouteRow { position: number; route: string; records: number; byReason: Record<string, number>; last: number; vsLast: Variation; shareCurrent: number }
export interface TopRoutes { reasons: string[]; totalWithRoute: number; rows: TopRouteRow[]; restOfRoutes: { records: number; shareCurrent: number }; withoutRoute: { records: number } }
export interface Indicator { current: number; last: number; homologous: number; vsLast: Variation; vsHomologous: Variation }
export interface Report {
  periods: Periods;
  reasons: string[];
  weeks: { current: WeekTable; last: WeekTable; homologous: WeekTable };
  variations: { records: VariationRow[]; messages: VariationRow[] };
  routesInfo: RoutesInfo;
  channels: ChannelRow[];
  assistants: AssistantsReport;
  topRoutes: TopRoutes;
  kpis: { records: Indicator; messages: Indicator };
  occurrences: Occurrences;
}
export interface Occurrences { cancellations: number; byCategory: Record<Category, number>; routes: [string, number][]; flights: [string, number][]; reaccommodations: number }
export interface Filters { ref: string; reasons: string[]; channels: Channel[]; assistants: string; routes: string }
export type Permission = 'reports.read' | 'productivity.read' | 'export' | 'import' | 'import.revert' | 'history.read' | 'audit.read' | 'users.manage' | 'settings.manage' | 'backups.manage' | 'data.purge';
export interface User { id: string; email: string; name: string; role: 'ADMIN' | 'SUPERVISOR' | 'ANALYST' | 'OPERATOR'; permissions: Permission[]; mfaSetupRequired?: boolean }
