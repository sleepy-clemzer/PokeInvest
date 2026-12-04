import { fmtDate, t as tr } from './i18n.js';
import { useTheme } from './theme.js';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const shortDate = (d) => fmtDate(d, { day: '2-digit', month: 'short' });

/** Indice du marché, base 100 au premier jour : une seule série, un seul axe. */
export default function MarketIndexChart({ data }) {
  const dark = useTheme() === 'dark';
  const t = dark
    ? { line: '#338ced', grid: '#2a3040', ink: '#9aa1b2', surface: '#161a24' }
    : { line: '#257de0', grid: '#e6dff0', ink: '#625a73', surface: '#ffffff' };
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={t.grid} vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} stroke={t.ink} tick={{ fill: t.ink, fontSize: 12 }} tickLine={false} minTickGap={24} />
        <YAxis domain={['auto', 'auto']} stroke={t.ink} tick={{ fill: t.ink, fontSize: 12 }} tickLine={false} axisLine={false} width={44} />
        <ReferenceLine y={100} stroke={t.ink} strokeDasharray="3 3" />
        <Tooltip labelFormatter={(d) => fmtDate(d)}
                 formatter={(v) => [v.toFixed(1), tr('Indice')]}
                 contentStyle={{ background: t.surface, border: `1px solid ${t.grid}`, borderRadius: 8 }} />
        <Line type="monotone" dataKey="index" stroke={t.line} strokeWidth={2} dot={data.length < 15 ? { r: 4 } : false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
