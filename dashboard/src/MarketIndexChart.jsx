import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const shortDate = (d) => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });

/** Indice du marché, base 100 au premier jour : une seule série, un seul axe. */
export default function MarketIndexChart({ data }) {
  const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const t = dark
    ? { line: '#338ced', grid: '#2e2e2e', ink: '#9c9c9c', surface: '#191919' }
    : { line: '#257de0', grid: '#e6e6e6', ink: '#666666', surface: '#ffffff' };
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={t.grid} vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} stroke={t.ink} tick={{ fill: t.ink, fontSize: 12 }} tickLine={false} minTickGap={24} />
        <YAxis domain={['auto', 'auto']} stroke={t.ink} tick={{ fill: t.ink, fontSize: 12 }} tickLine={false} axisLine={false} width={44} />
        <ReferenceLine y={100} stroke={t.ink} strokeDasharray="3 3" />
        <Tooltip labelFormatter={(d) => new Date(d).toLocaleDateString('fr-FR')}
                 formatter={(v) => [v.toFixed(1), 'Indice']}
                 contentStyle={{ background: t.surface, border: `1px solid ${t.grid}`, borderRadius: 8 }} />
        <Line type="monotone" dataKey="index" stroke={t.line} strokeWidth={2} dot={data.length < 15 ? { r: 4 } : false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
