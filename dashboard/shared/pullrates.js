// Moteur de la page « Taux de drop » : chances par rareté et par carte, valeur moyenne d'un booster, simulation.
// Les taux sont des estimations (échantillons de boosters ouverts par TCGplayer), pas des chiffres officiels.
import PULLRATES from './pullrates.json' with { type: 'json' };

export const DATA = PULLRATES;
export const PACKS = { booster: 1, etb: 9, display: 36 };

export const findSet = (id) => PULLRATES.sets.find((s) => s.set === id) || null;

/** Cartes (de setcards) correspondant à une rareté du tableau. */
export function cardsOfRate(rate, setId, cards) {
  if (rate.fromSet) return cards.filter((c) => c.set === rate.fromSet);
  if (!rate.tcgdex) return [];
  return cards.filter((c) => c.set === setId && c.rarity === rate.tcgdex);
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * Détail d'une extension : pour chaque rareté, chances, nombre de cartes, chance d'une carte précise,
 * prix moyen et contribution à la valeur d'un booster.
 */
export function analyzeSet(entry, cards = []) {
  const rows = entry.rates.map((r) => {
    const own = cardsOfRate(r, entry.set, cards);
    const count = own.length || r.count || 0;
    const p = r.pct != null ? r.pct / 100 : null;
    const prices = own.map((c) => c.trend).filter((v) => v > 0);
    const avgPrice = mean(prices);
    const counted = p != null && !r.variant && avgPrice != null;
    return {
      ...r,
      p,
      count,
      specific: p != null && count ? p / count : null,
      avgPrice,
      priced: prices.length,
      ev: counted ? p * avgPrice : null,
      cards: own,
    };
  });
  const evPerPack = rows.reduce((s, r) => s + (r.ev || 0), 0);
  const hasPrices = rows.some((r) => r.ev != null);
  return { ...entry, rows, evPerPack: hasPrices ? evPerPack : null };
}

/** Probabilité de tirer au moins une fois un événement de probabilité p en n boosters. */
export const atLeastOne = (p, n) => (p > 0 ? 1 - (1 - p) ** n : 0);

/** Nombre de boosters pour avoir `target` (ex. 0,5 ou 0,9) de chances d'obtenir l'événement. */
export const packsFor = (p, target) => (p > 0 && p < 1 ? Math.ceil(Math.log(1 - target) / Math.log(1 - p)) : null);

/** Cartes les plus chères de l'extension, avec leurs chances et le coût moyen pour les tirer. */
export function chaseCards(analysis, packPrice, n = 10) {
  const out = [];
  for (const r of analysis.rows) {
    if (r.specific == null || r.variant) continue;
    for (const c of r.cards) {
      if (!(c.trend > 0)) continue;
      out.push({
        card: c,
        rarity: r.rarity,
        p: r.specific,
        oneIn: Math.round(1 / r.specific),
        packs50: packsFor(r.specific, 0.5),
        packs90: packsFor(r.specific, 0.9),
        // coût moyen pour la tirer une fois en ouvrant des boosters (espérance : 1/p boosters)
        openCost: packPrice / r.specific,
      });
    }
  }
  return out.sort((a, b) => b.card.trend - a.card.trend).slice(0, n);
}

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Simule l'ouverture de `packs` boosters, `trials` fois. Modèle simplifié : au plus une carte « hit » par booster,
 * tirée selon les taux par rareté, puis une carte au hasard dans la rareté (prix connu ou prix moyen de la rareté).
 */
export function simulate(analysis, packs, cost, { trials = 10000, seed = 42 } = {}) {
  const slots = analysis.rows
    .filter((r) => r.p != null && !r.variant && r.avgPrice != null)
    .map((r) => ({ p: r.p, prices: r.cards.map((c) => (c.trend > 0 ? c.trend : r.avgPrice)) }));
  if (!slots.length || packs < 1) return null;
  const rand = rng(seed);
  const values = new Float64Array(trials);
  for (let t = 0; t < trials; t++) {
    let v = 0;
    for (let k = 0; k < packs; k++) {
      let x = rand();
      for (const s of slots) {
        if (x < s.p) {
          v += s.prices[Math.floor(rand() * s.prices.length)];
          break;
        }
        x -= s.p;
      }
    }
    values[t] = v;
  }
  values.sort();
  const q = (f) => values[Math.min(trials - 1, Math.floor(f * trials))];
  let wins = 0;
  for (const v of values) if (v >= cost) wins++;
  return { mean: values.reduce((a, b) => a + b, 0) / trials, p10: q(0.1), median: q(0.5), p90: q(0.9), pWin: wins / trials };
}

/** Résumé pour la liste des extensions. */
export function summary(entry, cards = []) {
  const a = analyzeSet(entry, cards);
  const sir = a.rows.find((r) => r.tcgdex === 'Special illustration rare');
  return { set: entry.set, packs: entry.packs, sirOneIn: sir?.oneIn ?? null, evPerPack: a.evPerPack, source: entry.source };
}
