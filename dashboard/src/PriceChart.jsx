import { useEffect, useState } from 'react';
import { fmtDate, locale, t as tr } from './i18n.js';
import {
  CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

// Palette catégorielle validée (slots 1 et 2), une variante par mode.
const THEMES = {
  light: { s1: '#257de0', s2: '#f47230', grid: '#e6e6e6', ink: '#666666', surface: '#ffffff' },
  dark: { s1: '#338ced', s2: '#e76624', grid: '#2e2e2e', ink: '#9c9c9c', surface: '#191919' },
};

function useTheme() {
  const query = '(prefers-color-scheme: dark)';
  const [dark, setDark] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = (e) => setDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return dark ? THEMES.dark : THEMES.light;
}

const shortDate = (d) => fmtDate(d, { day: '2-digit', month: 'short' });
const money = (currency) => (v) => v.toLocaleString(locale(), { style: 'currency', currency, maximumFractionDigits: 0 });

function Chart({ data, lines, currency, height, t }) {
  const fmt = money(currency);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={t.grid} vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} stroke={t.ink} tick={{ fill: t.ink, fontSize: 12 }}
               tickLine={false} axisLine={{ stroke: t.grid }} minTickGap={24} />
        <YAxis tickFormatter={fmt} stroke={t.ink} tick={{ fill: t.ink, fontSize: 12 }} width={84}
               tickLine={false} axisLine={false} domain={['auto', 'auto']} />
        <Tooltip
          labelFormatter={(d) => fmtDate(d)}
          formatter={(v, name) => [fmt(v), name]}
          contentStyle={{ background: t.surface, border: `1px solid ${t.grid}`, borderRadius: 8 }}
          cursor={{ stroke: t.ink, strokeDasharray: '3 3' }}
        />
        {lines.length > 1 && <Legend wrapperStyle={{ color: t.ink, fontSize: 12 }} />}
        {lines.map((l) => (
          <Line key={l.key} type="monotone" dataKey={l.key} name={l.name} stroke={l.color}
                strokeWidth={2} strokeDasharray={l.dashed ? '6 4' : undefined}
                dot={data.length < 15 ? { r: 4, strokeWidth: 2, stroke: t.surface, fill: l.color } : false}
                activeDot={{ r: 5, stroke: t.surface, strokeWidth: 2 }} connectNulls isAnimationActive={false} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

/**
 * Courbe d'une carte. Cardmarket (EUR) et TCGplayer (USD) sont dans deux graphiques séparés :
 * deux devises sur un même axe (ou deux axes) induiraient en erreur.
 */
export default function PriceChart({ data, compact = false }) {
  const t = useTheme();
  if (data.cardmarket.length < 2) {
    return (
      <p className="muted">
        {tr("Historique en construction : la courbe apparaît après deux jours de collecte ({n} point pour l'instant).", { n: data.cardmarket.length })}
      </p>
    );
  }
  return (
    <div>
      <h3 className="chart-title">Cardmarket (EUR)</h3>
      <Chart data={data.cardmarket} currency="EUR" height={compact ? 180 : 260} t={t} lines={[
        { key: 'trend', name: tr('Prix tendance'), color: t.s1 },
        { key: 'avg30', name: tr('Moyenne 30 j'), color: t.s2, dashed: true },
      ]} />
      {data.tcgplayer.length > 1 && (
        <>
          <h3 className="chart-title">TCGplayer market (USD)</h3>
          <Chart data={data.tcgplayer} currency="USD" height={compact ? 110 : 140} t={t} lines={[
            { key: 'market', name: 'Market', color: t.s1 },
          ]} />
        </>
      )}
    </div>
  );
}
