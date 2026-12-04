// Calculs purs du dashboard (sans React), testés avec `npm test`.
import { cardImages } from './images.js';

/** Frais estimés à la revente (commission marketplace + port), appliqués à la plus-value nette. */
export const SELL_FEE_RATE = 0.15;
const LOOKBACK_TOLERANCE_DAYS = 3;
const DAY_MS = 86_400_000;

const toTime = (d) => Date.parse(`${d}T00:00:00Z`);

/** Regroupe les lignes de prices.csv par carte|source|métrique, triées par date. */
export function indexPrices(rows) {
  const series = new Map();
  for (const r of rows) {
    if (!r.date || !r.card_id) continue;
    const price = Number(r.price);
    if (!Number.isFinite(price)) continue;
    const key = `${r.card_id}|${r.source}|${r.metric}`;
    if (!series.has(key)) series.set(key, []);
    series.get(key).push({ date: r.date, price, currency: r.currency });
  }
  for (const s of series.values()) s.sort((a, b) => a.date.localeCompare(b.date));
  return series;
}

/** Dernier point d'une série au plus tard à `date`, dans la tolérance. */
export function pointOnOrBefore(series, date, tolerance = LOOKBACK_TOLERANCE_DAYS) {
  if (!series?.length) return null;
  const t = toTime(date);
  for (let i = series.length - 1; i >= 0; i--) {
    const pt = toTime(series[i].date);
    if (pt <= t) return t - pt <= tolerance * DAY_MS ? series[i] : null;
  }
  return null;
}

/** Variation en % entre le dernier point et celui d'il y a `days` jours (null si historique trop court). */
export function variation(series, days) {
  if (!series?.length) return null;
  const last = series[series.length - 1];
  const pastDate = new Date(toTime(last.date) - days * DAY_MS).toISOString().slice(0, 10);
  const past = pointOnOrBefore(series, pastDate);
  if (!past || past.price === 0) return null;
  return ((last.price - past.price) / past.price) * 100;
}

/** URL de l'image TCGdex : sv03.5-199 → assets.tcgdex.net/en/sv/sv03.5/199/low.webp */
export function imageUrl(cardId) {
  const i = cardId.lastIndexOf('-');
  const set = cardId.slice(0, i);
  const local = cardId.slice(i + 1);
  const serie = (set.match(/^[a-z]+/) || [set])[0];
  return `https://assets.tcgdex.net/en/${serie}/${set}/${local}/low.webp`;
}

/** Choisit la série TCGplayer « market » (holofoil en priorité). */
export function tcgplayerMarket(series, cardId) {
  const prefs = ['holofoil', 'normal', 'reverse-holofoil', 'reverse', 'holo'];
  for (const v of prefs) {
    const s = series.get(`${cardId}|tcgplayer|market-${v}`);
    if (s?.length) return s;
  }
  for (const [key, s] of series) {
    if (key.startsWith(`${cardId}|tcgplayer|market-`) && s.length) return s;
  }
  return null;
}

/** Une ligne par carte de la watchlist, prête pour le tableau. */
export function buildRows(watchlist, series) {
  return watchlist.map((card) => {
    const cm = series.get(`${card.id}|cardmarket|trend`) || [];
    const last = cm[cm.length - 1];
    const tcg = tcgplayerMarket(series, card.id);
    const price = last?.price ?? null;
    const achat = card.achat != null ? Number(card.achat) : null;
    return {
      id: card.id,
      nom: card.nom || card.id,
      image: cardImages(card.id, card.image),
      price,
      lastDate: last?.date ?? null,
      tcgPrice: tcg ? tcg[tcg.length - 1].price : null,
      var7: variation(cm, 7),
      var30: variation(cm, 30),
      achat,
      gainPct: achat && price != null ? ((price - achat) / achat) * 100 : null,
    };
  });
}

/** Indicateurs du portefeuille : cartes avec un prix d'achat renseigné. */
export function portfolio(rows, feeRate = SELL_FEE_RATE) {
  const owned = rows.filter((r) => r.achat != null && r.price != null);
  const value = owned.reduce((s, r) => s + r.price, 0);
  const cost = owned.reduce((s, r) => s + r.achat, 0);
  return { count: owned.length, value, cost, netGain: value * (1 - feeRate) - cost };
}

/** Plus fortes hausses et baisses sur 7 jours (cartes ≥ 5 €, comme les alertes). */
export function topMovers(rows, n = 5) {
  const withVar = rows.filter((r) => r.var7 != null && r.price >= 5);
  const sorted = [...withVar].sort((a, b) => b.var7 - a.var7);
  return {
    up: sorted.filter((r) => r.var7 > 0).slice(0, n),
    down: sorted.filter((r) => r.var7 < 0).reverse().slice(0, n),
  };
}

/** Alertes des `days` derniers jours, les plus récentes d'abord. */
export function recentAlerts(alerts, today, days = 7) {
  const from = toTime(today) - days * DAY_MS;
  return alerts
    .filter((a) => a.date && toTime(a.date) >= from)
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Données du graphique d'une carte : trend + moyenne 30 j Cardmarket, fusionnées par date. */
export function chartData(series, cardId) {
  const trend = series.get(`${cardId}|cardmarket|trend`) || [];
  const avg30 = series.get(`${cardId}|cardmarket|avg30`) || [];
  const byDate = new Map();
  for (const p of trend) byDate.set(p.date, { date: p.date, trend: p.price });
  for (const p of avg30) byDate.set(p.date, { ...(byDate.get(p.date) || { date: p.date }), avg30: p.price });
  const tcg = (tcgplayerMarket(series, cardId) || []).map((p) => ({ date: p.date, market: p.price }));
  return { cardmarket: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)), tcgplayer: tcg };
}
