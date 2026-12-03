export const MS_DAY = 86_400_000;

export function isoToUtc(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

export function utcToIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function isValidIso(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = isoToUtc(iso);
  return !Number.isNaN(d.getTime()) && utcToIso(d) === iso;
}

export function addDays(iso: string, n: number): string {
  return utcToIso(new Date(isoToUtc(iso).getTime() + n * MS_DAY));
}

/** Interpreta DD/MM/AAAA (também com - ou . como separador) e AAAA-MM-DD. Devolve ISO ou null. */
export function parseDateText(text: string): string | null {
  const s = text.trim();
  let m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(s);
  if (m) {
    const iso = `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
    return isValidIso(iso) ? iso : null;
  }
  m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(s);
  if (m) {
    const iso = `${m[1]}-${m[2]}-${m[3]}`;
    return isValidIso(iso) ? iso : null;
  }
  return null;
}

/** Data do Excel (ExcelJS devolve Date em UTC) → ISO. */
export function dateObjectToIso(d: Date): string | null {
  if (Number.isNaN(d.getTime())) return null;
  return utcToIso(d);
}

/** Número de série do Excel (sistema 1900) → ISO. */
export function excelSerialToIso(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 20_000 || serial > 80_000) return null;
  return utcToIso(new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * MS_DAY));
}

export function formatBr(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
