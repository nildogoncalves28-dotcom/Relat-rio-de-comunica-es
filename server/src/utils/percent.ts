/**
 * Regra dos 100% exactos: as quotas de um mesmo quadro somam SEMPRE 100,00.
 * Método do maior resto: calcula as quotas em centésimos, trunca e reparte as unidades que sobram
 * pelas maiores partes decimais (desempate: maior valor, depois a ordem original).
 * Cada quota difere do valor real em menos de 0,01 pontos percentuais.
 */
export function exactShares(values: number[], decimals = 2): number[] {
  const total = values.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return values.map(() => 0);
  const unit = 10 ** decimals;
  const scale = 100 * unit;
  const raw = values.map((v) => (v / total) * scale);
  const floor = raw.map(Math.floor);
  const rest = scale - floor.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - floor[i]!, v: values[i]! })).sort((a, b) => b.frac - a.frac || b.v - a.v || a.i - b.i);
  for (let k = 0; k < rest; k++) floor[order[k % order.length]!.i]!++;
  return floor.map((f) => f / unit);
}
