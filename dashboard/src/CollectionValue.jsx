// Mon classeur : valeur de la collection jour par jour, plus-value depuis l'ajout de chaque carte.
import { useEffect, useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { binderApi } from './api.js';
import { cardImages } from '../shared/images.js';
import { Img, eur } from './components.jsx';
import { fmtDate, locale, t } from './i18n.js';
import { useTheme } from './theme.js';

const PERIODS = [[30, '30 j'], [90, '90 j'], [365, '1 an']];
const signed = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${eur(Math.abs(v))}`;

function Gain({ value, pct }) {
  if (value == null) return <span className="muted">–</span>;
  const cls = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
  return (
    <span className={`gain ${cls}`}>
      <span aria-hidden="true">{value > 0 ? '▲' : value < 0 ? '▼' : '●'}</span> {signed(value)}
      {pct != null && <small> ({pct > 0 ? '+' : ''}{pct.toLocaleString(locale())} %)</small>}
    </span>
  );
}

export default function CollectionValue({ onOpen }) {
  const dark = useTheme() === 'dark';
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [days, setDays] = useState(90);
  useEffect(() => { binderApi.history().then(setData).catch(setError); }, []);

  const points = useMemo(() => (data?.points ?? []).slice(-days - 1), [data, days]);
  if (error || !data || data.points.length < 2) return null; // il faut au moins deux jours pour une courbe
  const c = dark
    ? { line: '#6fb0f2', fill: '#6fb0f2', grid: '#2a3040', ink: '#9aa1b2', surface: '#161a24' }
    : { line: '#257de0', fill: '#257de0', grid: '#e6dff0', ink: '#625a73', surface: '#ffffff' };
  const first = points[0]?.value ?? 0;
  const last = points.at(-1)?.value ?? 0;
  const change = Math.round((last - first) * 100) / 100;
  const pct = first > 0 ? Math.round((change / first) * 1000) / 10 : null;
  const s = data.summary;
  const up = data.movers.filter((m) => m.gain > 0).sort((a, b) => b.gain - a.gain);
  const down = data.movers.filter((m) => m.gain < 0).sort((a, b) => a.gain - b.gain);

  return (
    <section className="collection-value card-box">
      <div className="cv-head">
        <div>
          <h3>{t('Valeur de ma collection')}</h3>
          <p className="cv-value">{eur(s.value)} <Gain value={change} pct={pct} /></p>
          <p className="muted small">{t('Plus-value depuis l’ajout de tes cartes : {g}', { g: signed(s.gain) })}</p>
        </div>
        <div className="segmented" role="group" aria-label={t('Période')}>
          {PERIODS.map(([d, l]) => (
            <button key={d} type="button" className={days === d ? 'on' : ''} aria-pressed={days === d} onClick={() => setDays(d)}>{t(l)}</button>
          ))}
        </div>
      </div>
      <ResponsiveContainer width="100%" height={220}>
        <AreaChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="cvFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.fill} stopOpacity={0.22} />
              <stop offset="100%" stopColor={c.fill} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={c.grid} vertical={false} />
          <XAxis dataKey="date" tickFormatter={(d) => fmtDate(d, { day: '2-digit', month: 'short' })} stroke={c.ink}
                 tick={{ fill: c.ink, fontSize: 12 }} tickLine={false} minTickGap={28} />
          <YAxis domain={['auto', 'auto']} stroke={c.ink} tick={{ fill: c.ink, fontSize: 12 }} tickLine={false} axisLine={false} width={76}
                 tickFormatter={(v) => `${Math.round(v).toLocaleString(locale())} €`} />
          <Tooltip labelFormatter={(d) => fmtDate(d)} formatter={(v, _n, p) => [`${eur(v)} · ${t('{n} cartes', { n: p.payload.cards })}`, t('Valeur')]}
                   contentStyle={{ background: c.surface, border: `1px solid ${c.grid}`, borderRadius: 8 }} />
          <Area type="monotone" dataKey="value" stroke={c.line} strokeWidth={2} fill="url(#cvFill)" isAnimationActive={false}
                activeDot={{ r: 5, stroke: c.surface, strokeWidth: 2 }} />
        </AreaChart>
      </ResponsiveContainer>
      {(up.length > 0 || down.length > 0) && (
        <div className="cv-movers">
          {[[t('Plus belles hausses depuis leur ajout'), up], [t('Plus fortes baisses depuis leur ajout'), down]].map(([title, list]) => list.length > 0 && (
            <div key={title}>
              <h4>{title}</h4>
              <ul>
                {list.map((m) => (
                  <li key={m.card}>
                    <button type="button" className="cv-card" onClick={() => onOpen?.(m.card)}>
                      <Img src={cardImages(m.card, m.image ?? undefined)} alt="" className="cv-thumb" />
                      <span className="cv-name">{m.name}<small className="muted">{t('{a} → {b} depuis le {d}', { a: eur(m.then), b: eur(m.now), d: fmtDate(m.addedAt) })}</small></span>
                      <Gain value={m.gain} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      <p className="muted small">{t('cv.note')}</p>
    </section>
  );
}
