/** Remove acentos, símbolos ordinais, pontuação e normaliza espaços/maiúsculas. */
export function normalizeText(input: unknown): string {
  if (input === null || input === undefined) return '';
  return String(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[ºª°]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function collapseSpaces(input: unknown): string {
  if (input === null || input === undefined) return '';
  return String(input).replace(/\s+/g, ' ').trim();
}
