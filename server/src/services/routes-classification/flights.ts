import type { FlightEntry } from './classify.ts';
import { normalizeText } from '../../utils/text.ts';

export const FLIGHT_RE = /^[A-Z0-9]{2}\d{2,5}$/;

export function normalizeCategory(raw: string): FlightEntry['category'] | null {
  const k = normalizeText(raw);
  if (k === 'nacional' || k === 'domestico') return 'Nacional';
  if (k === 'internacional') return 'Internacional';
  return null;
}

export interface ParsedFlights { flights: Record<string, FlightEntry>; ignored: number }

/** Lê linhas «Voo ⇥ Origem ⇥ Destino ⇥ Categoria» (tabulação ou ponto e vírgula). Voos repetidos: prevalece o último. */
export function parseFlights(text: string): ParsedFlights {
  const flights: Record<string, FlightEntry> = {};
  let ignored = 0;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const c = line.split(/\t|;/).map((x) => x.trim());
    const flightNo = (c[0] ?? '').toUpperCase().replace(/\s/g, '');
    const category = normalizeCategory(c[3] ?? '');
    if (c.length < 4 || !FLIGHT_RE.test(flightNo) || !category || !c[1] || !c[2]) { ignored++; continue; }
    flights[flightNo] = { origin: c[1], destination: c[2], category };
  }
  return { flights, ignored };
}
