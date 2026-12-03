import { prisma } from '../config/db.ts';
import type { ClassifierConfig } from './routes-classification/classify.ts';
import type { RouteCategory } from './analytics/types.ts';
import type { FieldKey } from './imports/fields.ts';

/** «Regional» só existe se o administrador configurar regiões; por omissão a categoria vem da lista de voos (Nacional/Internacional). */
export const DEFAULT_SETTINGS = { homeCountry: 'AO', regionalRegions: [] as string[] };

async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await prisma.appSetting.findUnique({ where: { key } });
  return (row?.value as T) ?? fallback;
}

export async function loadClassifier(): Promise<ClassifierConfig> {
  const [airports, overrides, flights, homeCountry, regionalRegions] = await Promise.all([
    prisma.airport.findMany(),
    prisma.routeOverride.findMany(),
    prisma.flightRoute.findMany(),
    getSetting('homeCountry', DEFAULT_SETTINGS.homeCountry),
    getSetting('regionalRegions', DEFAULT_SETTINGS.regionalRegions),
  ]);
  return {
    homeCountry,
    regionalRegions,
    routeFormat: 'ORIGIN3_DEST3',
    airports: Object.fromEntries(airports.map((a) => [a.code, { code: a.code, country: a.country, region: a.region, city: a.city }])),
    flights: Object.fromEntries(flights.map((f) => [f.flightNo, { origin: f.origin, destination: f.destination, category: f.category as 'Nacional' | 'Internacional' }])),
    overrides: Object.fromEntries(overrides.map((o) => [o.route, o.category as RouteCategory])),
  };
}

export async function loadAliases(): Promise<Record<string, string>> {
  const rows = await prisma.assistantAlias.findMany();
  return Object.fromEntries(rows.map((r) => [r.alias, r.canonical]));
}

export async function loadHeaderAliases(): Promise<Partial<Record<FieldKey, string[]>>> {
  const rows = await prisma.headerConfig.findMany();
  const out: Partial<Record<FieldKey, string[]>> = {};
  for (const r of rows) (out[r.field as FieldKey] ??= []).push(r.alias);
  return out;
}

export async function setSetting(key: string, value: unknown) {
  await prisma.appSetting.upsert({ where: { key }, create: { key, value: value as never }, update: { value: value as never } });
}

export { getSetting };
