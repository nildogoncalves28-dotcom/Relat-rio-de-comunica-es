import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtInt } from '../utils/format';

const COLORS = ['#ea580c', '#475569', '#94a3b8'];

export interface GroupedDatum { name: string; [series: string]: string | number }

/** Barras agrupadas (ex.: canais × períodos). */
export function GroupedBarChart({ data, series, height = 320 }: { data: GroupedDatum[]; series: string[]; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label="Gráfico de barras agrupadas">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" />
          <YAxis tickFormatter={fmtInt} />
          <Tooltip formatter={(v: number) => fmtInt(v)} />
          <Legend />
          {series.map((s, i) => <Bar key={s} dataKey={s} fill={COLORS[i % COLORS.length]} radius={[3, 3, 0, 0]} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Barras horizontais (assistentes, top rotas). */
export function HorizontalBarChart({ data, dataKey, nameKey = 'name', height }: { data: Record<string, string | number>[]; dataKey: string; nameKey?: string; height?: number }) {
  const h = height ?? Math.max(220, data.length * 34 + 40);
  return (
    <div style={{ height: h }} role="img" aria-label="Gráfico de barras horizontais">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} />
          <XAxis type="number" tickFormatter={fmtInt} />
          <YAxis type="category" dataKey={nameKey} width={150} interval={0} tick={{ fontSize: 12 }} />
          <Tooltip formatter={(v: number) => fmtInt(v)} />
          <Bar dataKey={dataKey} fill="#ea580c" radius={[0, 3, 3, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
