import { collapseSpaces, normalizeText } from './text.ts';

/**
 * Normalização de nomes de pessoas.
 * Funde APENAS diferenças de maiúsculas/minúsculas, acentos e espaços, mais os
 * aliases configurados explicitamente pelo administrador. Nunca funde por
 * semelhança textual (ex.: "Pedro" ≠ "Pedro Silva").
 */
export type NameResolver = (raw: string | null | undefined) => string | null;

export function makeNameResolver(aliases: Record<string, string> = {}): NameResolver {
  const aliasMap = new Map<string, string>();
  for (const [alias, canonical] of Object.entries(aliases)) {
    aliasMap.set(normalizeText(alias), collapseSpaces(canonical));
  }
  const firstSeen = new Map<string, string>();
  return (raw) => {
    const clean = collapseSpaces(raw);
    if (!clean) return null;
    const key = normalizeText(clean);
    if (!key) return null;
    const aliased = aliasMap.get(key);
    if (aliased) return aliased;
    if (!firstSeen.has(key)) firstSeen.set(key, clean);
    return firstSeen.get(key)!;
  };
}
