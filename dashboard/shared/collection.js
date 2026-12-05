// Valeur du classeur dans le temps, reconstituée à partir des prix relevés chaque nuit et de la date d'ajout de chaque carte.
import { addDays } from './quiz.js';

const round = (v) => Math.round(v * 100) / 100;

/** Prix connu d'une série [[date, prix]…] (triée) au jour donné : le dernier relevé jusqu'à ce jour, sinon le premier. */
export function priceOn(series, date) {
  if (!series?.length) return null;
  let found = null;
  for (const [d, p] of series) { if (d <= date) found = p; else break; }
  return found ?? series[0][1];
}

/**
 * owned  : [{ card, addedAt, price?, priceAuto? }] (cote saisie, puis prix de la version : ils restent fixes)
 * series : Map carte → [[AAAA-MM-JJ, prix]…] triées (tendance Cardmarket)
 * current: Map carte → prix du jour (pour les cartes sans historique, et pour aujourd'hui)
 * Renvoie la courbe jour par jour (sur `maxDays` jours au plus) et la plus-value de chaque carte depuis son ajout.
 */
export function valueHistory({ owned, series, current, today, maxDays = 365 }) {
  const fixed = (o) => o.price ?? o.priceAuto ?? null;
  const priceAt = (o, date) => fixed(o) ?? (date >= today ? current.get(o.card) : priceOn(series.get(o.card), date)) ?? current.get(o.card) ?? null;
  const added = (o) => String(o.addedAt ?? today).slice(0, 10);
  if (!owned.length) return { points: [], cards: [], start: null };

  const first = owned.map(added).sort()[0];
  const start = first < addDays(today, -maxDays) ? addDays(today, -maxDays) : first;
  const points = [];
  for (let d = start; d <= today; d = addDays(d, 1)) {
    let value = 0; let cards = 0;
    for (const o of owned) {
      if (added(o) > d) continue;
      cards++;
      value += priceAt(o, d) ?? 0;
    }
    points.push({ date: d, value: round(value), cards });
  }
  const cards = owned.map((o) => {
    const at = added(o);
    const then = priceAt(o, at < start ? start : at);
    const now = priceAt(o, today);
    return { card: o.card, addedAt: at, then, now, gain: then != null && now != null ? round(now - then) : null };
  });
  return { points, cards, start };
}

/** Plus-value totale depuis l'ajout, et variation de la valeur sur `days` jours. */
export function valueSummary({ points, cards }, days = 30) {
  const priced = cards.filter((c) => c.gain != null);
  const last = points.at(-1)?.value ?? 0;
  const ref = points.length > days ? points.at(-1 - days).value : points[0]?.value ?? 0;
  const invested = round(priced.reduce((s, c) => s + c.then, 0));
  return {
    value: last, gain: round(priced.reduce((s, c) => s + c.gain, 0)), invested,
    change: round(last - ref), changePct: ref > 0 ? Math.round(((last - ref) / ref) * 1000) / 10 : null,
  };
}
