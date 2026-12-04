import { useEffect, useMemo, useState } from 'react';
import { loadData } from './loader.js';
import {
  buildRows, chartData, indexPrices, portfolio, recentAlerts, SELL_FEE_RATE, topMovers,
} from './data.js';
import PriceChart from './PriceChart.jsx';

const eur = (v) => (v == null ? '–' : v.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }));
const usd = (v) => (v == null ? '–' : v.toLocaleString('fr-FR', { style: 'currency', currency: 'USD' }));

/** Variation signée avec flèche : le sens ne repose jamais sur la couleur seule. */
function Delta({ value }) {
  if (value == null) return <span className="muted" title="Historique pas encore assez long">–</span>;
  const cls = value > 0 ? 'up' : value < 0 ? 'down' : 'muted';
  const arrow = value > 0 ? '▲' : value < 0 ? '▼' : '';
  return (
    <span className={`delta ${cls}`}>
      {arrow} {value > 0 ? '+' : ''}{value.toFixed(1).replace('.', ',')} %
    </span>
  );
}

function Kpi({ label, value, hint }) {
  return (
    <div className="kpi">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {hint && <div className="kpi-hint">{hint}</div>}
    </div>
  );
}

const COLUMNS = [
  { key: 'nom', label: 'Carte' },
  { key: 'price', label: 'Cardmarket' },
  { key: 'tcgPrice', label: 'TCGplayer' },
  { key: 'var7', label: '7 j' },
  { key: 'var30', label: '30 j' },
  { key: 'gainPct', label: 'vs achat' },
];

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [sort, setSort] = useState({ key: 'price', dir: -1 });
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    loadData().then(setData).catch((e) => setError(e.message));
  }, []);

  const computed = useMemo(() => {
    if (!data) return null;
    const series = indexPrices(data.prices);
    const rows = buildRows(data.watchlist, series);
    const days = [...new Set(data.prices.map((p) => p.date))].sort();
    const lastDate = days[days.length - 1] ?? null;
    return {
      series, rows, lastDate, historyDays: days.length,
      portfolio: portfolio(rows),
      movers: topMovers(rows),
      alerts: lastDate ? recentAlerts(data.alerts, lastDate, 30) : [],
      activeAlerts: lastDate ? recentAlerts(data.alerts, lastDate, 7).length : 0,
    };
  }, [data]);

  const sortedRows = useMemo(() => {
    if (!computed) return [];
    const { key, dir } = sort;
    return [...computed.rows].sort((a, b) => {
      const va = a[key]; const vb = b[key];
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return (typeof va === 'string' ? va.localeCompare(vb) : va - vb) * dir;
    });
  }, [computed, sort]);

  if (error) return <main className="page"><p className="error">Impossible de charger les données : {error}</p></main>;
  if (!computed) return <main className="page"><p className="muted">Chargement des prix…</p></main>;

  const selectedRow = computed.rows.find((r) => r.id === selected) || sortedRows[0];
  const chart = selectedRow ? chartData(computed.series, selectedRow.id) : null;
  const p = computed.portfolio;

  const toggleSort = (key) => setSort((s) => (s.key === key ? { key, dir: -s.dir } : { key, dir: key === 'nom' ? 1 : -1 }));

  return (
    <main className="page">
      <header className="header">
        <div>
          <h1>PokeInvest</h1>
          <p className="muted">
            Marché Pokémon TCG · {computed.rows.length} cartes suivies · {computed.historyDays} jour(s) d'historique
            {computed.lastDate && <> · prix du {new Date(computed.lastDate).toLocaleDateString('fr-FR')}</>}
          </p>
        </div>
      </header>

      <section className="kpis" aria-label="Indicateurs clés">
        <Kpi label="Valeur du portefeuille" value={p.count ? eur(p.value) : '–'}
             hint={p.count ? `${p.count} carte(s) avec prix d'achat` : 'Renseigne « achat » dans watchlist.json'} />
        <Kpi label="Plus-value nette" value={p.count ? eur(p.netGain) : '–'}
             hint={`après ${Math.round(SELL_FEE_RATE * 100)} % de frais de revente estimés`} />
        <Kpi label="Alertes (7 j)" value={computed.activeAlerts} hint="hausses confirmées, baisses, seuils" />
      </section>

      <div className="grid">
        <section className="card span-2">
          <h2>{selectedRow ? selectedRow.nom : 'Courbe'}</h2>
          {chart && <PriceChart data={chart} />}
        </section>

        <section className="card">
          <h2>Top 7 jours</h2>
          {computed.movers.up.length + computed.movers.down.length === 0
            ? <p className="muted">Disponible après 7 jours d'historique.</p>
            : (
              <ul className="movers">
                {[...computed.movers.up, ...computed.movers.down].map((r) => (
                  <li key={r.id}>
                    <button type="button" className="link" onClick={() => setSelected(r.id)}>{r.nom}</button>
                    <span>{eur(r.price)} <Delta value={r.var7} /></span>
                  </li>
                ))}
              </ul>
            )}
          <h2 className="mt">Alertes récentes</h2>
          {computed.alerts.length === 0
            ? <p className="muted">Aucune alerte sur les 30 derniers jours.</p>
            : (
              <ul className="alerts">
                {computed.alerts.slice(0, 8).map((a) => (
                  <li key={`${a.date}-${a.card_id}-${a.type}`}>
                    <span className="muted">{new Date(a.date).toLocaleDateString('fr-FR')}</span> {a.message}
                  </li>
                ))}
              </ul>
            )}
        </section>
      </div>

      <section className="card">
        <h2>Watchlist</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {COLUMNS.map((c) => (
                  <th key={c.key} aria-sort={sort.key === c.key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
                    <button type="button" onClick={() => toggleSort(c.key)}>
                      {c.label}{sort.key === c.key ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((r) => (
                <tr key={r.id} className={selectedRow?.id === r.id ? 'selected' : ''} onClick={() => setSelected(r.id)}>
                  <td>
                    <div className="card-cell">
                      <img src={r.image} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                      <div>
                        <div>{r.nom}</div>
                        <div className="muted small">{r.id}</div>
                      </div>
                    </div>
                  </td>
                  <td className="num">{eur(r.price)}</td>
                  <td className="num">{usd(r.tcgPrice)}</td>
                  <td className="num"><Delta value={r.var7} /></td>
                  <td className="num"><Delta value={r.var30} /></td>
                  <td className="num">{r.achat != null ? <Delta value={r.gainPct} /> : <span className="muted">–</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <footer className="muted small">
        Données <a href="https://tcgdex.dev">TCGdex</a> (Cardmarket trend en EUR, TCGplayer market en USD).
        Outil d'aide à la décision, pas un conseil financier.
      </footer>
    </main>
  );
}
