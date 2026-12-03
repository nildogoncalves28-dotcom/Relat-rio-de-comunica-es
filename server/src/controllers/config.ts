import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db.ts';
import { normalizeText } from '../utils/text.ts';
import { loadClassifier, setSetting, getSetting, DEFAULT_SETTINGS } from '../services/settings.ts';
import { audit } from '../services/audit/audit.ts';
import { FLIGHT_RE, normalizeCategory, parseFlights } from '../services/routes-classification/flights.ts';
import { reportFromDb } from '../services/analytics/repository.ts';
import { utcToIso } from '../utils/dates.ts';
import { FIELD_LABELS } from '../services/imports/fields.ts';
import type { FieldKey } from '../services/imports/fields.ts';

const airport = z.object({ code: z.string().regex(/^[A-Za-z]{3}$/).transform((s) => s.toUpperCase()), name: z.string().optional(), country: z.string().length(2).transform((s) => s.toUpperCase()), region: z.string().min(2).transform((s) => s.toUpperCase()) });
const category = z.enum(['Doméstico', 'Regional', 'Internacional']);

export async function getClassification(_req: Request, res: Response) {
  const c = await loadClassifier();
  res.json({ homeCountry: c.homeCountry, regionalRegions: c.regionalRegions, airports: await prisma.airport.findMany({ orderBy: { code: 'asc' } }), overrides: await prisma.routeOverride.findMany({ orderBy: { route: 'asc' } }) });
}
export async function saveSettings(req: Request, res: Response) {
  const b = z.object({ homeCountry: z.string().length(2).optional(), regionalRegions: z.array(z.string().min(2)).optional() }).parse(req.body);
  if (b.homeCountry) await setSetting('homeCountry', b.homeCountry.toUpperCase());
  if (b.regionalRegions) await setSetting('regionalRegions', b.regionalRegions.map((r) => r.toUpperCase()));
  res.json({ ok: true, defaults: DEFAULT_SETTINGS });
}
export async function upsertAirport(req: Request, res: Response) {
  const a = airport.parse(req.body);
  res.json({ airport: await prisma.airport.upsert({ where: { code: a.code }, create: a, update: a }) });
}
export async function deleteAirport(req: Request, res: Response) {
  await prisma.airport.delete({ where: { code: String(req.params.code).toUpperCase() } });
  res.json({ ok: true });
}
export async function upsertOverride(req: Request, res: Response) {
  const b = z.object({ route: z.string().regex(/^[A-Za-z]{6}$/).transform((s) => s.toUpperCase()), category }).parse(req.body);
  res.json({ override: await prisma.routeOverride.upsert({ where: { route: b.route }, create: b, update: b }) });
}
export async function deleteOverride(req: Request, res: Response) {
  await prisma.routeOverride.delete({ where: { route: String(req.params.route).toUpperCase() } });
  res.json({ ok: true });
}

/** Percursos não classificados no período dos últimos 3 blocos semanais (para revisão do administrador). */
export async function unclassified(req: Request, res: Response) {
  const ref = z.string().optional().parse(req.query.ref) ?? utcToIso(new Date());
  const r = await reportFromDb(ref, {});
  res.json({ referenceDate: ref, items: r.routesInfo.unclassified });
}

export async function listAliases(_req: Request, res: Response) {
  res.json({ aliases: await prisma.assistantAlias.findMany({ orderBy: { alias: 'asc' } }) });
}
export async function upsertAlias(req: Request, res: Response) {
  const b = z.object({ alias: z.string().min(1), canonical: z.string().min(1) }).parse(req.body);
  const alias = normalizeText(b.alias);
  res.json({ alias: await prisma.assistantAlias.upsert({ where: { alias }, create: { alias, canonical: b.canonical.trim() }, update: { canonical: b.canonical.trim() } }) });
}
export async function deleteAlias(req: Request, res: Response) {
  await prisma.assistantAlias.delete({ where: { alias: String(req.params.alias) } });
  res.json({ ok: true });
}

export async function listHeaderAliases(_req: Request, res: Response) {
  res.json({ fields: FIELD_LABELS, aliases: await prisma.headerConfig.findMany({ orderBy: [{ field: 'asc' }, { alias: 'asc' }] }) });
}
export async function addHeaderAlias(req: Request, res: Response) {
  const b = z.object({ field: z.enum(Object.keys(FIELD_LABELS) as [FieldKey, ...FieldKey[]]), alias: z.string().min(1).max(120) }).parse(req.body);
  res.status(201).json({ alias: await prisma.headerConfig.upsert({ where: { field_alias: b } , create: b, update: {} }) });
}
export async function deleteHeaderAlias(req: Request, res: Response) {
  await prisma.headerConfig.delete({ where: { id: String(req.params.id) } });
  res.json({ ok: true });
}

// ───── Voos e rotas (lista de referência) ─────
const flightSchema = z.object({
  flightNo: z.string().transform((v) => v.toUpperCase().replace(/\s/g, '')).refine((v) => FLIGHT_RE.test(v), 'Voo inválido (ex.: DT123)'),
  origin: z.string().trim().min(2).max(60),
  destination: z.string().trim().min(2).max(60),
  category: z.string().transform((v, ctx) => { const c = normalizeCategory(v); if (!c) ctx.addIssue({ code: 'custom', message: 'Categoria: Nacional ou Internacional' }); return c ?? 'Nacional'; }),
});

async function usageByFlight(): Promise<Record<string, number>> {
  const rows = await prisma.communicationRecord.groupBy({ by: ['flightNo'], _count: { _all: true }, where: { flightNo: { not: null } } });
  return Object.fromEntries(rows.map((r) => [r.flightNo as string, r._count._all]));
}

export async function listFlights(_req: Request, res: Response) {
  const flights = await prisma.flightRoute.findMany({ orderBy: { flightNo: 'asc' } });
  const usage: Record<string, number> = await usageByFlight();
  const known = new Set(flights.map((x) => x.flightNo));
  const unmapped = Object.entries(usage).filter(([f]) => !known.has(f)).sort((a, b) => b[1] - a[1]).map(([flightNo, records]) => ({ flightNo, records }));
  res.json({ flights: flights.map((f) => ({ ...f, records: usage[f.flightNo] ?? 0 })), unmapped });
}

export async function upsertFlight(req: Request, res: Response) {
  const f = flightSchema.parse(req.body);
  const row = await prisma.flightRoute.upsert({ where: { flightNo: f.flightNo }, create: f, update: f });
  await audit(prisma, { action: 'SETTINGS_CHANGE', userId: req.user!.id, entity: 'FlightRoute', entityId: f.flightNo, ip: req.ip, details: { origin: f.origin, destination: f.destination, category: f.category } });
  res.json({ flight: row });
}

/** Colar várias linhas de uma vez (Voo, Origem, Destino, Categoria). */
export async function bulkFlights(req: Request, res: Response) {
  const { text } = z.object({ text: z.string().min(1).max(200_000) }).parse(req.body);
  const { flights, ignored } = parseFlights(text);
  const entries = Object.entries(flights);
  await prisma.$transaction(entries.map(([flightNo, f]) => prisma.flightRoute.upsert({ where: { flightNo }, create: { flightNo, ...f }, update: f })));
  await audit(prisma, { action: 'SETTINGS_CHANGE', userId: req.user!.id, entity: 'FlightRoute', ip: req.ip, details: { added: entries.length, ignored } });
  res.json({ saved: entries.length, ignored });
}

export async function deleteFlight(req: Request, res: Response) {
  const flightNo = String(req.params.flightNo).toUpperCase();
  await prisma.flightRoute.delete({ where: { flightNo } });
  await audit(prisma, { action: 'SETTINGS_CHANGE', userId: req.user!.id, entity: 'FlightRoute', entityId: flightNo, ip: req.ip, details: { removed: true } });
  res.json({ ok: true });
}

// ───── E-mail padronizado: saldo principal (a BD operacional não tem esse campo; é definido por quem envia) ─────
const SALDO_DEFAULT = '1019899.25';
export async function getEmailSettings(_req: Request, res: Response) {
  res.json({ saldo: await getSetting<string>('emailSaldo', SALDO_DEFAULT) });
}
export async function saveEmailSettings(req: Request, res: Response) {
  const { saldo } = z.object({ saldo: z.string().trim().regex(/^\d+([.,]\d{1,2})?$/, 'Valor inválido (ex.: 1019899.25)') }).parse(req.body);
  await setSetting('emailSaldo', saldo.replace(',', '.'));
  await audit(prisma, { action: 'SETTINGS_CHANGE', userId: req.user!.id, ip: req.ip, details: { emailSaldo: true } });
  res.json({ ok: true });
}
