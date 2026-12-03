import { addDays, isoToUtc } from '../../utils/dates.ts';

/**
 * Semana operacional: segunda-feira a domingo.
 *
 * Regras (ver docs/REGRAS.md):
 *  - Semana actual   = semana que contém a data de referência.
 *  - Semana passada  = 7 dias imediatamente anteriores à semana actual.
 *  - Semana homóloga = semana actual deslocada 52 semanas (364 dias) para trás.
 *    364 = 52 × 7, pelo que o dia da semana é sempre preservado, independentemente
 *    de mudanças de mês/ano e de anos com 53 semanas (nesses anos a homóloga cai
 *    uma semana ISO "antes" da mesma numeração; o alinhamento dos dias da semana
 *    é a propriedade que se pretende preservar).
 */
export interface Period {
  start: string; // segunda-feira (ISO)
  end: string; // domingo (ISO)
}

export interface Periods {
  referenceDate: string;
  current: Period;
  last: Period;
  homologous: Period;
}

export const WEEKDAYS_PT = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
  'Domingo',
] as const;

export function weekStart(iso: string): string {
  const dow = (isoToUtc(iso).getUTCDay() + 6) % 7; // 0 = segunda
  return addDays(iso, -dow);
}

export function weekOf(iso: string): Period {
  const start = weekStart(iso);
  return { start, end: addDays(start, 6) };
}

export function shiftWeek(p: Period, days: number): Period {
  return { start: addDays(p.start, days), end: addDays(p.end, days) };
}

export function buildPeriods(referenceDate: string): Periods {
  const current = weekOf(referenceDate);
  return {
    referenceDate,
    current,
    last: shiftWeek(current, -7),
    homologous: shiftWeek(current, -364),
  };
}

export function daysOfWeek(p: Period): { date: string; label: string }[] {
  return WEEKDAYS_PT.map((label, i) => ({ date: addDays(p.start, i), label }));
}

export function inPeriod(iso: string, p: Period): boolean {
  return iso >= p.start && iso <= p.end;
}
