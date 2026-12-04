import Papa from 'papaparse';
import { api } from './api.js';

// En production, on lit les données directement dans le repo (toujours à jour après le commit
// quotidien, sans redéployer la page). En dev, la copie locale de data/ (npm run copy-data).
const RAW_BASE = 'https://raw.githubusercontent.com/sleepy-clemzer/PokeInvest/main/data/';
export const DATA_BASE = import.meta.env.VITE_DATA_BASE
  || (import.meta.env.DEV ? `${import.meta.env.BASE_URL}data/` : RAW_BASE);

async function fetchText(file, optional = false) {
  const res = await fetch(`${DATA_BASE}${file}`, { cache: 'no-cache' });
  if (!res.ok) {
    if (optional) return '';
    throw new Error(`${file} : HTTP ${res.status}`);
  }
  return res.text();
}

const parseCsv = (text) => (text ? Papa.parse(text, { header: true, skipEmptyLines: true }).data : []);

/** Watchlist, prix et alertes : depuis l'API (privé) ou depuis les fichiers du repo. */
export async function loadData(mode = 'static') {
  if (mode === 'api') return api('/dashboard', { auth: true });
  const [watchlist, prices, alerts] = await Promise.all([
    fetchText('watchlist.json').then(JSON.parse),
    fetchText('prices.csv', true).then(parseCsv),
    fetchText('alerts.csv', true).then(parseCsv),
  ]);
  return { watchlist, prices, alerts };
}

/** Marché de la section Investir : { market: { date, usdEur, cards }, history: [{ date, card_id, trend }] }. */
export async function loadMarket(mode = 'static') {
  if (mode === 'api') {
    const m = await api('/market');
    return { market: { date: m.date, usdEur: m.usdEur, minPrice: m.minPrice, cards: m.cards }, history: m.history };
  }
  const res = await fetch(`${DATA_BASE}market.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(res.status === 404 ? 'premier scan du marché en cours' : `HTTP ${res.status}`);
  const market = await res.json();
  const d = new Date(`${market.date}T00:00:00Z`);
  const months = [new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7), market.date.slice(0, 7)];
  const files = await Promise.all(months.map((m) => fetch(`${DATA_BASE}market/${m}.csv`, { cache: 'no-cache' }).then((r) => (r.ok ? r.text() : ''))));
  const history = files
    .flatMap((t) => parseCsv(t))
    .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date || '') && r.card_id && Number(r.trend) > 0);
  return { market, history };
}
