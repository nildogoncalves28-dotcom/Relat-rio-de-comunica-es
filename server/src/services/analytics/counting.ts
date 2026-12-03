/**
 * DOIS MÉTODOS DE CÁLCULO, DELIBERADAMENTE SEPARADOS (não usar uma função genérica para ambos):
 *
 *  1. REGISTOS  — countRecordsByReason / countRecordsByRoute
 *     Cada linha operacional válida vale exactamente 1. As quantidades de mensagens NÃO entram.
 *     Unidade: «Número de registos por motivo de contacto».
 *
 *     (também por assistente e por rota: countRecordsByAssistant / rankRecordsByRoute)
 *
 *  2. MENSAGENS — sumMessagesByChannel
 *     Soma das quantidades registadas em cada canal. As linhas NÃO são contadas.
 *     Unidade: «Quantidade de mensagens por canal».
 *
 * Os dois totais nunca se somam nem se substituem um ao outro.
 */
import { inPeriod } from '../calendar/weeks.ts';
import type { Period } from '../calendar/weeks.ts';
import { CHANNELS, ROUTE_CATEGORIES } from './types.ts';
import type { Channel, Contribution, RouteCategory } from './types.ts';

const zeros = (keys: readonly string[]): Record<string, number> => Object.fromEntries(keys.map((k) => [k, 0]));
const recordsIn = (rs: RecordLine[], p: Period) => rs.filter((r) => inPeriod(r.sentDate, p));
const msgsIn = (cs: Contribution[], p: Period) => cs.filter((c) => inPeriod(c.sentDate, p));

/** Linha operacional já com motivo normalizado e rota/categoria resolvidas. */
export interface RecordLine {
  id: string; sentDate: string; reason: string;
  /** «Origem → Destino» (ou código); null se não houver informação de rota */
  route: string | null; routeCode: string | null; flightNo: string | null;
  category: RouteCategory; why?: string;
}

// ───────────── MÉTODO 1 — contagem de linhas ─────────────

/** Nº de linhas válidas por motivo no período (1 por linha, qualquer que seja o nº de mensagens). */
export function countRecordsByReason(lines: RecordLine[], period: Period, reasons: readonly string[]): Record<string, number> {
  const out = zeros(reasons);
  for (const r of recordsIn(lines, period)) out[r.reason] = (out[r.reason] ?? 0) + 1;
  return out;
}

export function countRecords(lines: RecordLine[], period: Period): number {
  return recordsIn(lines, period).length;
}

export interface RouteCategoryCounts { byReason: Record<string, number>; records: number }

/** Nº de linhas válidas por categoria de percurso e motivo (1 por linha). */
export function countRecordsByRoute(lines: RecordLine[], period: Period, reasons: readonly string[]): Record<RouteCategory, RouteCategoryCounts> {
  const out = Object.fromEntries(ROUTE_CATEGORIES.map((c) => [c, { byReason: zeros(reasons), records: 0 }])) as Record<RouteCategory, RouteCategoryCounts>;
  for (const r of recordsIn(lines, period)) {
    const cat = r.category;
    out[cat].byReason[r.reason] = (out[cat].byReason[r.reason] ?? 0) + 1;
    out[cat].records++;
  }
  return out;
}

// ───────────── MÉTODO 2 — soma de mensagens ─────────────

export const sumMessages = (cs: Contribution[], period: Period): number => msgsIn(cs, period).reduce((a, c) => a + c.qty, 0);

/** Soma das quantidades de cada coluna de canal no período. */
export function sumMessagesByChannel(cs: Contribution[], period: Period): Record<Channel, number> {
  const out = zeros(CHANNELS) as Record<Channel, number>;
  for (const c of msgsIn(cs, period)) out[c.channel] += c.qty;
  return out;
}

// ───────────── MÉTODO 1 (cont.) — assistentes e rotas: contagem de linhas ─────────────

/** Linha com o responsável já atribuído: 1.º campo preenchido (SMS & E-mail → IVR → WhatsApp), contada uma só vez. */
export type AssistantLine = RecordLine & { assistant: string | null; conflict: boolean };

export interface AssistantCounts { records: number; byReason: Record<string, number>; routes: Map<string, number>; withoutRoute: number }

/** Nº de linhas por assistente (1 por linha), com motivos e rotas; linhas sem assistente à parte. */
export function countRecordsByAssistant(lines: AssistantLine[], period: Period, reasons: readonly string[]): { byAssistant: Map<string, AssistantCounts>; unidentified: number } {
  const byAssistant = new Map<string, AssistantCounts>();
  let unidentified = 0;
  for (const l of recordsIn(lines, period) as AssistantLine[]) {
    if (!l.assistant) { unidentified++; continue; }
    const e = byAssistant.get(l.assistant) ?? { records: 0, byReason: zeros(reasons), routes: new Map<string, number>(), withoutRoute: 0 };
    e.records++;
    e.byReason[l.reason] = (e.byReason[l.reason] ?? 0) + 1;
    if (l.route) e.routes.set(l.route, (e.routes.get(l.route) ?? 0) + 1); else e.withoutRoute++;
    byAssistant.set(l.assistant, e);
  }
  return { byAssistant, unidentified };
}

/** Nº de linhas por rota (1 por linha com rota identificada); linhas sem rota à parte. */
export function rankRecordsByRoute(lines: RecordLine[], period: Period, reasons: readonly string[]): { routes: Map<string, { records: number; byReason: Record<string, number> }>; withoutRoute: number } {
  const routes = new Map<string, { records: number; byReason: Record<string, number> }>();
  let withoutRoute = 0;
  for (const l of recordsIn(lines, period)) {
    if (!l.route) { withoutRoute++; continue; }
    const e = routes.get(l.route) ?? { records: 0, byReason: zeros(reasons) };
    e.records++;
    e.byReason[l.reason] = (e.byReason[l.reason] ?? 0) + 1;
    routes.set(l.route, e);
  }
  return { routes, withoutRoute };
}

/** Ordena por frequência decrescente; empate → ordem alfabética (critério estável). */
export const sortByCount = (m: Map<string, number>): [string, number][] => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt'));

/** Chave mais frequente respeitando a ordem dada nos empates; null se tudo for 0. */
export function mostFrequent(counts: Record<string, number>, order: readonly string[]): string | null {
  let best: string | null = null;
  for (const k of order) if ((counts[k] ?? 0) > 0 && (best === null || counts[k]! > counts[best]!)) best = k;
  return best;
}
