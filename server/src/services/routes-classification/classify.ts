import type { RouteCategory } from '../analytics/types.ts';

export interface AirportInfo {
  code: string; // IATA (3 letras)
  country: string; // ISO-3166 alpha-2
  region: string; // ex.: AFRICA, EUROPA, AMERICAS, ASIA
  /** Cidade para apresentar a rota («Luanda → Cabinda»). */
  city?: string | null;
}

/** Voo da lista de referência: define a rota e a categoria (Nacional = Doméstico). */
export interface FlightEntry { origin: string; destination: string; category: 'Nacional' | 'Internacional' }

export interface ClassifierConfig {
  homeCountry: string;
  /** Regiões consideradas "regionais" (além do doméstico). Configurável pelo administrador. */
  regionalRegions: string[];
  /** Convenção do percurso. Só 'ORIGIN3_DEST3' (6 letras = origem + destino) é suportada. */
  routeFormat: 'ORIGIN3_DEST3';
  airports: Record<string, AirportInfo>;
  /** Classificação manual de percursos específicos (tem precedência). */
  overrides: Record<string, RouteCategory>;
  /** Lista de voos (número do voo → rota e categoria). Tem precedência sobre o código do percurso. */
  flights?: Record<string, FlightEntry>;
}

export interface Classification {
  category: RouteCategory;
  origin?: string;
  destination?: string;
  /** Motivo pelo qual ficou "Não classificado". */
  why?: string;
}

export function parseRoute(route: string, cfg: ClassifierConfig): { origin: string; destination: string } | null {
  if (cfg.routeFormat !== 'ORIGIN3_DEST3') return null;
  if (!/^[A-Z]{6}$/.test(route)) return null;
  return { origin: route.slice(0, 3), destination: route.slice(3) };
}

/** Nunca classifica automaticamente aeroportos que não existam na tabela configurada. */
export function classifyRoute(route: string | null, cfg: ClassifierConfig): Classification {
  if (!route) return { category: 'Não classificado', why: 'Sem percurso' };
  const override = cfg.overrides[route];
  if (override) return { category: override };
  const parsed = parseRoute(route, cfg);
  if (!parsed) return { category: 'Não classificado', why: 'Formato de percurso fora da convenção configurada' };
  const o = cfg.airports[parsed.origin];
  const d = cfg.airports[parsed.destination];
  const missing = [!o ? parsed.origin : null, !d ? parsed.destination : null].filter(Boolean);
  if (!o || !d) {
    return { ...parsed, category: 'Não classificado', why: `Aeroporto(s) não configurado(s): ${missing.join(', ')}` };
  }
  let category: RouteCategory;
  if (o.country === cfg.homeCountry && d.country === cfg.homeCountry) category = 'Doméstico';
  else if (cfg.regionalRegions.includes(o.region) && cfg.regionalRegions.includes(d.region)) category = 'Regional';
  else category = 'Internacional';
  return { ...parsed, category };
}

export interface RouteResolution {
  /** «Origem → Destino» (ou o código do percurso se as cidades forem desconhecidas); null se não houver informação. */
  label: string | null;
  category: RouteCategory;
  why?: string;
}

/**
 * Rota e categoria de um registo. Ordem de precedência (nunca se adivinha):
 *  1. o voo está na lista → rota e categoria da lista (Nacional → Doméstico);
 *  2. senão, o código do percurso (classificação por aeroportos configurados);
 *  3. senão, «Não classificado».
 */
export function resolveRoute(rec: { flightNo: string | null; route: string | null }, cfg: ClassifierConfig): RouteResolution {
  const f = rec.flightNo ? cfg.flights?.[rec.flightNo] : undefined;
  if (f) return { label: `${f.origin} → ${f.destination}`, category: f.category === 'Nacional' ? 'Doméstico' : 'Internacional' };
  const code = rec.route ? rec.route.replace(/[^A-Za-z]/g, '').toUpperCase() : '';
  if (!code) return { label: null, category: 'Não classificado', why: 'Sem percurso e voo fora da lista' };
  const c = classifyRoute(code, cfg);
  const o = c.origin ? cfg.airports[c.origin]?.city : null, d = c.destination ? cfg.airports[c.destination]?.city : null;
  const label = o && d ? `${o} → ${d}` : code;
  return c.category === 'Não classificado' ? { label, category: c.category, why: `${c.why ?? 'Sem classificação'} e voo fora da lista` } : { label, category: c.category };
}
