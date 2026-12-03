import { buildPeriods, daysOfWeek } from '../calendar/weeks.ts';
import type { Period, Periods } from '../calendar/weeks.ts';
import { makeNameResolver } from '../../utils/names.ts';
import type { NameResolver } from '../../utils/names.ts';
import { normalizeText } from '../../utils/text.ts';
import { exactShares } from '../../utils/percent.ts';
import { resolveRoute } from '../routes-classification/classify.ts';
import type { ClassifierConfig, RouteResolution } from '../routes-classification/classify.ts';
import {
  countRecords, countRecordsByAssistant, countRecordsByReason, countRecordsByRoute, mostFrequent, rankRecordsByRoute,
  sortByCount, sumMessages, sumMessagesByChannel,
} from './counting.ts';
import type { AssistantCounts, AssistantLine, RecordLine, RouteCategoryCounts } from './counting.ts';
import { CHANNELS, NO_REASON, NO_ROUTE, REASONS, ROUTE_CATEGORIES, UNASSIGNED } from './types.ts';
import type { Channel, CommRecord, Contribution, Filters, RouteCategory } from './types.ts';

// ───────────────────────── normalização, expansão e filtros ─────────────────────────

const REASON_PATTERNS: [RegExp, (typeof REASONS)[number]][] = [
  [/^confirmacao( de embarque)?$/, 'Confirmação de Embarque'],
  [/^alteracao( de horario)?$/, 'Alteração de Horário'],
  [/^cancelamento$/, 'Cancelamento'],
  [/^reacomodacao$/, 'Reacomodação'],
];

/** Devolve o motivo oficial, ou o texto original limpo se não for reconhecido. */
export function canonicalReason(raw: string): string {
  const key = normalizeText(raw);
  for (const [re, official] of REASON_PATTERNS) if (re.test(key)) return official;
  return raw.replace(/\s+/g, ' ').trim();
}

/** Motivo oficial ou «Sem motivo identificado» (vazio/inválido). */
export function reasonBucket(reason: string): string {
  return (REASONS as readonly string[]).includes(reason) ? reason : NO_REASON;
}

export function normalizeRoute(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const r = raw.replace(/[^A-Za-z]/g, '').toUpperCase();
  return r || null;
}

function handlerFor(r: CommRecord, ch: Channel): string | null {
  if (ch === 'SMS' || ch === 'EMAIL') return r.handlers.smsEmail;
  if (ch === 'IVR') return r.handlers.ivr;
  if (ch === 'WHATSAPP') return r.handlers.whatsapp;
  return null; // OUTBOUND não tem coluna de responsável na BD
}

/** (registo × canal) com quantidade > 0. Usado APENAS pelos cálculos de mensagens (soma). */
export function expand(records: CommRecord[], resolve: NameResolver = makeNameResolver(), routeOf: (r: CommRecord) => RouteResolution = (r) => ({ label: normalizeRoute(r.route), category: 'Não classificado' })): Contribution[] {
  const out: Contribution[] = [];
  for (const r of records) {
    for (const ch of CHANNELS) {
      const qty = r.qty[ch];
      if (!qty || qty <= 0) continue;
      out.push({ recordId: r.id, sentDate: r.sentDate, flightNo: r.flightNo, route: routeOf(r).label, routeCode: normalizeRoute(r.route), reason: reasonBucket(r.reason), channel: ch, qty, assistant: resolve(handlerFor(r, ch)) });
    }
  }
  return out;
}

/** Filtro por rota: aceita «(sem percurso)», o código (LADJNB) ou texto da rota/cidade (cabinda, luanda → cabinda). */
function routeTokens(f: Filters): string[] | null {
  return f.routes?.length ? f.routes.map((r) => (r === NO_ROUTE ? r : normalizeText(r))).filter(Boolean) : null;
}
function routeMatches(tokens: string[] | null, label: string | null, code: string | null): boolean {
  if (!tokens) return true;
  return tokens.some((t) => (t === NO_ROUTE ? !label : normalizeText(label ?? '').includes(t) || (code ?? '').toLowerCase() === t.replace(/ /g, '')));
}

export function applyFilters(cs: Contribution[], f: Filters = {}): Contribution[] {
  const reasons = f.reasons?.length ? new Set(f.reasons.map(reasonBucket)) : null;
  const channels = f.channels?.length ? new Set(f.channels) : null;
  const assistants = f.assistants?.length ? new Set(f.assistants.map((a) => normalizeText(a))) : null;
  const routes = routeTokens(f);
  return cs.filter(
    (c) =>
      (!reasons || reasons.has(c.reason)) &&
      (!channels || channels.has(c.channel)) &&
      (!assistants || assistants.has(normalizeText(c.assistant ?? UNASSIGNED))) &&
      routeMatches(routes, c.route, c.routeCode),
  );
}

/** Responsável da linha: 1.º campo preenchido (SMS & E-mail → IVR → WhatsApp). O validador nunca conta. */
export function lineAssistant(r: CommRecord, resolve: NameResolver): { assistant: string | null; conflict: boolean } {
  const names = [r.handlers.smsEmail, r.handlers.ivr, r.handlers.whatsapp].map((h) => resolve(h));
  const distinct = new Set(names.filter((n): n is string => !!n).map((n) => normalizeText(n)));
  return { assistant: names.find((n) => !!n) ?? null, conflict: distinct.size > 1 };
}

/**
 * Linhas operacionais para as métricas por LINHA (motivos, categorias, assistentes e rotas).
 * Filtros: motivo e rota; canal = linhas com quantidade > 0 nesse canal; assistente = responsável da linha.
 */
export function selectLines(records: CommRecord[], f: Filters, resolve: NameResolver, routeOf: (r: CommRecord) => RouteResolution): AssistantLine[] {
  const reasons = f.reasons?.length ? new Set(f.reasons.map(reasonBucket)) : null;
  const routes = routeTokens(f);
  const channels = f.channels?.length ? f.channels : null;
  const assistants = f.assistants?.length ? new Set(f.assistants.map((a) => normalizeText(a))) : null;
  const out: AssistantLine[] = [];
  for (const r of records) {
    const rr = routeOf(r), who = lineAssistant(r, resolve), reason = reasonBucket(r.reason);
    if (reasons && !reasons.has(reason)) continue;
    if (!routeMatches(routes, rr.label, normalizeRoute(r.route))) continue;
    if (channels && !channels.some((ch) => r.qty[ch] > 0)) continue;
    if (assistants && !assistants.has(normalizeText(who.assistant ?? UNASSIGNED))) continue;
    out.push({ id: r.id, sentDate: r.sentDate, reason, route: rr.label, routeCode: normalizeRoute(r.route), flightNo: r.flightNo, category: rr.category, why: rr.why, ...who });
  }
  return out;
}

// ───────────────────────── variações ─────────────────────────

export interface Variation { absolute: number; /** entre −100 e +100; null quando a referência é zero (apresentar «N/A»). */ percent: number | null }

export function variation(current: number, reference: number): Variation {
  const absolute = current - reference;
  if (reference === 0) return { absolute, percent: null };
  // base = o maior dos dois valores: a variação fica sempre entre −100% e +100% (÷ referência dava milhares de %)
  return { absolute, percent: Math.round((absolute / Math.max(Math.abs(current), Math.abs(reference))) * 10_000) / 100 };
}

export interface VariationRow { label: string; current: number; last: number; homologous: number; vsLast: Variation; vsHomologous: Variation }
const vrow = (label: string, current: number, last: number, homologous: number): VariationRow => ({ label, current, last, homologous, vsLast: variation(current, last), vsHomologous: variation(current, homologous) });

// ───────────────────────── tipos do relatório ─────────────────────────

export interface DayRow {
  date: string; label: string;
  /** REGISTOS (linhas) por motivo */ byReason: Record<string, number>; records: number;
  /** MENSAGENS (soma) por canal */ byChannel: Record<Channel, number>; messages: number;
}
export interface WeekTable {
  period: Period; reasons: string[]; rows: DayRow[];
  totals: { byReason: Record<string, number>; records: number; byChannel: Record<Channel, number>; messages: number };
}
export interface ChannelRow { channel: Channel; current: number; last: number; homologous: number }
export interface AssistantRow {
  assistant: string; rank: number;
  /** COMUNICAÇÕES POR LINHA (cada linha válida vale 1) */ current: number; last: number; homologous: number;
  vsLast: Variation; vsHomologous: Variation;
  /** % das linhas com assistente identificado; fecha em 100,00% */ shareCurrent: number;
  byReason: Record<string, number>; topReason: string | null;
  /** rotas por frequência decrescente (semana actual) */ routes: [string, number][]; topRoute: { route: string; records: number } | null; withoutRoute: number;
  byPeriod: { current: { byReason: Record<string, number>; routes: [string, number][] }; last: { byReason: Record<string, number>; routes: [string, number][] }; homologous: { byReason: Record<string, number>; routes: [string, number][] } };
}
export interface AssistantsReport { rows: AssistantRow[]; reasons: string[]; totalCurrent: number; /** linhas sem assistente identificado (actual) */ unidentifiedRecordsCurrent: number; /** linhas com mais de um responsável (actual), contadas para o primeiro */ conflictRecordsCurrent: number }
export interface CategoryTable { byCategory: Record<RouteCategory, RouteCategoryCounts> }
export interface UnclassifiedRoute { route: string; records: number; messages: number; why: string }
export interface RoutesInfo { reasons: string[]; current: CategoryTable; last: CategoryTable; homologous: CategoryTable; unclassified: UnclassifiedRoute[] }
export interface TopRouteRow { position: number; route: string; records: number; byReason: Record<string, number>; last: number; vsLast: Variation; shareCurrent: number }
/** Contagem de LINHAS com rota identificada. As quotas de `rows` + `restOfRoutes` somam exactamente 100,00%. */
export interface TopRoutes { reasons: string[]; totalWithRoute: number; rows: TopRouteRow[]; restOfRoutes: { records: number; shareCurrent: number }; withoutRoute: { records: number } }
export interface Indicator { current: number; last: number; homologous: number; vsLast: Variation; vsHomologous: Variation }

export interface Report {
  periods: Periods;
  filters: Filters;
  reasons: string[];
  weeks: { current: WeekTable; last: WeekTable; homologous: WeekTable };
  variations: { records: VariationRow[]; messages: VariationRow[] };
  routesInfo: RoutesInfo;
  channels: ChannelRow[];
  assistants: AssistantsReport;
  topRoutes: TopRoutes;
  /** A: Total de registos operacionais (linhas). B: Total de mensagens registadas (soma dos canais). Nunca se somam. */
  kpis: { records: Indicator; messages: Indicator };
  /** Factos reais sobre cancelamentos e reacomodações da semana actual (alimentam a «Nota» do e-mail). */
  occurrences: Occurrences;
}

export interface Occurrences {
  cancellations: number;
  byCategory: Record<RouteCategory, number>;
  routes: [string, number][];
  flights: [string, number][];
  reaccommodations: number;
}

export interface ReportOptions {
  referenceDate: string;
  filters?: Filters;
  aliases?: Record<string, string>;
  classifier: ClassifierConfig;
  topLimit?: number;
}

const indicator = (c: number, l: number, h: number): Indicator => ({ current: c, last: l, homologous: h, vsLast: variation(c, l), vsHomologous: variation(c, h) });
const zeroCh = () => Object.fromEntries(CHANNELS.map((c) => [c, 0])) as Record<Channel, number>;

/** Ponto único de cálculo: tabelas, gráficos e exportações usam este resultado. */
export function buildReport(records: CommRecord[], opts: ReportOptions): Report {
  const periods = buildPeriods(opts.referenceDate);
  const filters = opts.filters ?? {};
  const routeCache = new Map<string, RouteResolution>();
  const routeOf = (r: CommRecord): RouteResolution => {
    const k = `${r.flightNo ?? ''}|${r.route ?? ''}`;
    let v = routeCache.get(k);
    if (!v) { v = resolveRoute({ flightNo: r.flightNo, route: r.route }, opts.classifier); routeCache.set(k, v); }
    return v;
  };
  const msgs = applyFilters(expand(records, makeNameResolver(opts.aliases), routeOf), filters);
  const resolve = makeNameResolver(opts.aliases);
  const lines = selectLines(records, filters, resolve, routeOf);
  const windows = [periods.current, periods.last, periods.homologous];
  const inWindow = (d: string) => windows.some((p) => d >= p.start && d <= p.end);
  const reasons: string[] = [...REASONS, ...(lines.some((l) => inWindow(l.sentDate) && l.reason === NO_REASON) ? [NO_REASON] : [])];

  const weekTable = (period: Period): WeekTable => ({
    period, reasons,
    rows: daysOfWeek(period).map(({ date, label }) => {
      const day: Period = { start: date, end: date };
      return { date, label, byReason: countRecordsByReason(lines, day, reasons), records: countRecords(lines, day), byChannel: sumMessagesByChannel(msgs, day), messages: sumMessages(msgs, day) };
    }),
    totals: { byReason: countRecordsByReason(lines, period, reasons), records: countRecords(lines, period), byChannel: sumMessagesByChannel(msgs, period), messages: sumMessages(msgs, period) },
  });

  const rc = [periods.current, periods.last, periods.homologous].map((p) => countRecordsByReason(lines, p, reasons));
  const rt = [periods.current, periods.last, periods.homologous].map((p) => countRecords(lines, p));
  const mc = [periods.current, periods.last, periods.homologous].map((p) => sumMessagesByChannel(msgs, p));
  const mt = [periods.current, periods.last, periods.homologous].map((p) => sumMessages(msgs, p));

  // assistentes: contagem de LINHAS (1 por linha, atribuída ao responsável da linha)
  const inCurLine = (l: { sentDate: string }) => l.sentDate >= periods.current.start && l.sentDate <= periods.current.end;
  const aCur = countRecordsByAssistant(lines, periods.current, reasons);
  const aLast = countRecordsByAssistant(lines, periods.last, reasons);
  const aHom = countRecordsByAssistant(lines, periods.homologous, reasons);
  const empty = (): AssistantCounts => ({ records: 0, byReason: Object.fromEntries(reasons.map((r) => [r, 0])), routes: new Map(), withoutRoute: 0 });
  const names = [...new Set([...aCur.byAssistant.keys(), ...aLast.byAssistant.keys(), ...aHom.byAssistant.keys()])];
  const assistantRows = names.map((assistant): AssistantRow => {
    const cur = aCur.byAssistant.get(assistant) ?? empty(), last = aLast.byAssistant.get(assistant) ?? empty(), hom = aHom.byAssistant.get(assistant) ?? empty();
    const routes = sortByCount(cur.routes);
    const pack = (e: AssistantCounts) => ({ byReason: e.byReason, routes: sortByCount(e.routes) });
    return {
      assistant, rank: 0, current: cur.records, last: last.records, homologous: hom.records,
      vsLast: variation(cur.records, last.records), vsHomologous: variation(cur.records, hom.records), shareCurrent: 0,
      byReason: cur.byReason, topReason: mostFrequent(cur.byReason, reasons), routes, topRoute: routes[0] ? { route: routes[0][0], records: routes[0][1] } : null,
      withoutRoute: cur.withoutRoute, byPeriod: { current: pack(cur), last: pack(last), homologous: pack(hom) },
    };
  }).sort((a, b) => b.current - a.current || a.assistant.localeCompare(b.assistant, 'pt'));
  assistantRows.forEach((r, i) => { r.rank = i + 1; });
  const aShares = exactShares(assistantRows.map((r) => r.current));
  assistantRows.forEach((r, i) => { r.shareCurrent = aShares[i]!; });
  const totalAssistantLines = assistantRows.reduce((a, r) => a + r.current, 0);

  // percursos: registos (linhas) e mensagens
  const inW = msgs.filter((c) => inWindow(c.sentDate));
  const unc = new Map<string, { records: number; messages: number; why: string }>();
  for (const l of lines.filter((x) => inWindow(x.sentDate))) {
    if (l.category !== 'Não classificado') continue;
    const k = l.route ?? NO_ROUTE;
    const e = unc.get(k) ?? { records: 0, messages: 0, why: l.why ?? '' };
    e.records++;
    unc.set(k, e);
  }
  for (const c of inW) { const e = unc.get(c.route ?? NO_ROUTE); if (e) e.messages += c.qty; }

  // top rotas: contagem de LINHAS com rota identificada
  const rrCur = rankRecordsByRoute(lines, periods.current, reasons);
  const rrLast = rankRecordsByRoute(lines, periods.last, reasons);
  const sortedRoutes = [...rrCur.routes.entries()].sort((a, b) => b[1].records - a[1].records || a[0].localeCompare(b[0], 'pt')); // desempate: ordem alfabética
  const totalWithRoute = sortedRoutes.reduce((a, [, e]) => a + e.records, 0);
  const top = sortedRoutes.slice(0, opts.topLimit ?? 10).map(([route, e], i): TopRouteRow => {
    const last = rrLast.routes.get(route)?.records ?? 0;
    return { position: i + 1, route, records: e.records, byReason: e.byReason, last, vsLast: variation(e.records, last), shareCurrent: 0 };
  });
  const restRecords = totalWithRoute - top.reduce((a, t) => a + t.records, 0);
  const rShares = exactShares([...top.map((t) => t.records), restRecords]);
  top.forEach((t, i) => { t.shareCurrent = rShares[i]!; });

  return {
    periods, filters, reasons,
    weeks: { current: weekTable(periods.current), last: weekTable(periods.last), homologous: weekTable(periods.homologous) },
    variations: {
      records: [...reasons.map((m) => vrow(m, rc[0]![m] ?? 0, rc[1]![m] ?? 0, rc[2]![m] ?? 0)), vrow('Total de registos', rt[0]!, rt[1]!, rt[2]!)],
      messages: [...CHANNELS.map((ch) => vrow(ch, mc[0]![ch], mc[1]![ch], mc[2]![ch])), vrow('Total de mensagens', mt[0]!, mt[1]!, mt[2]!)],
    },
    routesInfo: {
      reasons,
      current: { byCategory: countRecordsByRoute(lines, periods.current, reasons) },
      last: { byCategory: countRecordsByRoute(lines, periods.last, reasons) },
      homologous: { byCategory: countRecordsByRoute(lines, periods.homologous, reasons) },
      unclassified: [...unc.entries()].map(([route, e]) => ({ route, ...e })).sort((a, b) => b.records - a.records || a.route.localeCompare(b.route)),
    },
    channels: CHANNELS.map((channel) => ({ channel, current: mc[0]![channel], last: mc[1]![channel], homologous: mc[2]![channel] })),
    assistants: {
      rows: assistantRows, reasons, totalCurrent: totalAssistantLines,
      unidentifiedRecordsCurrent: aCur.unidentified,
      conflictRecordsCurrent: (lines.filter((l) => inCurLine(l) && l.conflict)).length,
    },
    topRoutes: { reasons, totalWithRoute, rows: top, restOfRoutes: { records: restRecords, shareCurrent: rShares[top.length]! }, withoutRoute: { records: rrCur.withoutRoute } },
    kpis: { records: indicator(rt[0]!, rt[1]!, rt[2]!), messages: indicator(mt[0]!, mt[1]!, mt[2]!) },
    occurrences: occurrences(lines, periods.current),
  };
}

export { zeroCh };

/** Cancelamentos (por categoria, rota e voo) e reacomodações da semana: só contagens reais. */
function occurrences(lines: AssistantLine[], period: Period): Occurrences {
  const inPeriod = lines.filter((l) => l.sentDate >= period.start && l.sentDate <= period.end);
  const canc = inPeriod.filter((l) => l.reason === 'Cancelamento');
  const byCategory = Object.fromEntries(ROUTE_CATEGORIES.map((k) => [k, 0])) as Record<RouteCategory, number>;
  const routes = new Map<string, number>(), flights = new Map<string, number>();
  for (const l of canc) {
    byCategory[l.category]++;
    if (l.route) routes.set(l.route, (routes.get(l.route) ?? 0) + 1);
    if (l.flightNo) flights.set(l.flightNo, (flights.get(l.flightNo) ?? 0) + 1);
  }
  return { cancellations: canc.length, byCategory, routes: sortByCount(routes), flights: sortByCount(flights), reaccommodations: inPeriod.filter((l) => l.reason === 'Reacomodação').length };
}
