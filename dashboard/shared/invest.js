// Moteur de la section « Investir » : score d'opportunité, répartition d'un budget, point mort, scénarios.
// Fonctions pures, testées avec `npm test`. Aucune promesse de gain : ce sont des statistiques sur des prix passés.

export const MIN_PRICE = 10;
export const SELL_FEES = 0.15; // commission marketplace + emballage/port à la revente (estimation)
export const MAX_PICKS = 8;
export const MAX_PER_SET = 2;
const DAY_MS = 86_400_000;

export const PROFILES = {
  prudent: { label: 'Prudent', hint: 'cartes stables et faciles à revendre', w: { trend: 0.15, stability: 0.3, cycle: 0.2, liquidity: 0.25, gap: 0.1 } },
  equilibre: { label: 'Équilibré', hint: 'tendance et stabilité à parts égales', w: { trend: 0.3, stability: 0.2, cycle: 0.2, liquidity: 0.15, gap: 0.15 } },
  dynamique: { label: 'Dynamique', hint: 'privilégie les cartes qui montent, plus risqué', w: { trend: 0.45, stability: 0.1, cycle: 0.15, liquidity: 0.1, gap: 0.2 } },
};

export const HORIZONS = {
  court: { label: 'Moins de 6 mois', shift: { trend: 0.1, cycle: -0.1 } },
  moyen: { label: '6 à 18 mois', shift: {} },
  long: { label: '2 ans et plus', shift: { trend: -0.1, cycle: 0.1 } },
};

export const CRITERIA = {
  trend: 'Tendance',
  stability: 'Stabilité',
  cycle: "Cycle de l'extension",
  liquidity: 'Liquidité',
  gap: 'Décote EU/US',
};

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const lerp01 = (x, at0, at1) => clamp01((x - at0) / (at1 - at0));

/** Poids du profil ajustés par l'horizon, normalisés à 1. */
export function weights(profile, horizon) {
  const w = { ...PROFILES[profile].w };
  for (const [k, d] of Object.entries(HORIZONS[horizon]?.shift || {})) w[k] = Math.max(0.05, w[k] + d);
  const sum = Object.values(w).reduce((a, b) => a + b, 0);
  return Object.fromEntries(Object.entries(w).map(([k, v]) => [k, v / sum]));
}

/** Frais de port estimés à l'achat : lettre suivie sous 100 €, envoi suivi et assuré au-delà. */
export const shipping = (price) => (price < 100 ? 3 : 8);

/** Hausse nécessaire (en %) pour ne pas perdre d'argent après frais d'achat et de revente. */
export function breakEven(price) {
  return ((price + shipping(price)) / (price * (1 - SELL_FEES)) - 1) * 100;
}

const stdev = (xs) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
};

/**
 * Score d'une carte de market.json.
 * @param card     { cm: {trend, avg1, avg7, avg30, low}, usd, release, … }
 * @param ctx      { usdEur, today: 'AAAA-MM-JJ', history?: number[] (prix tendance quotidiens, du plus ancien au plus récent) }
 * @returns { score 0–100, parts {critère: 0–1}, metrics, flags[], excluded? }
 */
export function scoreCard(card, profile, horizon, ctx) {
  const cm = card.cm || {};
  const price = cm.trend;
  const flags = [];
  if (!price || price < MIN_PRICE) return { excluded: 'prix' };

  // Tendance : prix actuel vs moyenne 30 j, et moyenne 7 j vs moyenne 30 j
  const m30 = cm.avg30 ? price / cm.avg30 - 1 : 0;
  const m7 = cm.avg7 && cm.avg30 ? cm.avg7 / cm.avg30 - 1 : 0;
  let trend = lerp01(0.6 * m30 + 0.4 * m7, -0.1, 0.2);
  const spike = cm.avg7 ? price / cm.avg7 - 1 : 0;
  if (spike > 0.4 || m30 > 0.8) {
    flags.push({ kind: 'bulle', params: { pct: Math.round(Math.max(spike, m30) * 100) } });
    trend *= 0.4;
  }

  // Stabilité : volatilité de notre historique si assez long, sinon dispersion des moyennes TCGdex
  let stability;
  const h = ctx.history || [];
  if (h.length >= 14) {
    const rets = h.slice(1).map((v, i) => Math.log(v / h[i]));
    stability = 1 - lerp01(stdev(rets), 0.005, 0.05);
  } else {
    const pts = [cm.avg1, cm.avg7, cm.avg30, price].filter(Boolean);
    const mean = pts.reduce((a, b) => a + b, 0) / pts.length;
    stability = 1 - lerp01(stdev(pts) / mean, 0.02, 0.25);
  }

  // Cycle : une extension de 1 à 3 ans est souvent en fin d'impression
  let cycle = 0.6;
  if (card.release) {
    const years = (Date.parse(`${ctx.today}T00:00:00Z`) - Date.parse(`${card.release}T00:00:00Z`)) / (365.25 * DAY_MS);
    cycle = years < 0.5 ? 0.3 : years < 1 ? 0.6 : years <= 3 ? 1 : years <= 8 ? 0.8 : 0.65;
    if (years < 0.5) flags.push({ kind: 'reimpression' });
  }

  // Liquidité : un prix bas proche de la tendance signale beaucoup d'offres
  const spread = cm.low ? 1 - cm.low / price : 0.5;
  let liquidity = 1 - lerp01(spread, 0.1, 0.7);
  if (price > 1000) liquidity *= 0.8;
  if (liquidity < 0.3) flags.push({ kind: 'liquidite' });

  // Décote EU/US : la carte coûte-t-elle moins cher en Europe qu'aux États-Unis ?
  let gap = 0.5;
  let gapPct = null;
  if (card.usd && ctx.usdEur) {
    const ratio = (card.usd * ctx.usdEur) / price;
    if (ratio > 3 || ratio < 1 / 3) return { excluded: 'anomalie' };
    gapPct = (ratio - 1) * 100;
    gap = lerp01(ratio - 1, -0.2, 0.3);
  }

  const parts = { trend, stability, cycle, liquidity, gap };
  const w = weights(profile, horizon);
  // Les frais (port + revente) pèsent lourd sur les petites cartes : pénalité si le point mort dépasse +25 %
  const be = breakEven(price);
  const feePenalty = 0.35 * lerp01(be, 25, 60);
  if (be > 40) flags.push({ kind: 'frais', params: { be: be.toFixed(0) } });
  const raw = Object.keys(parts).reduce((s, k) => s + parts[k] * w[k], 0);
  const score = Math.round(100 * raw * (1 - feePenalty));
  return { score, parts, flags, metrics: { price, m30: m30 * 100, m7: m7 * 100, gapPct, breakEven: be } };
}

/** Raisons « pourquoi cette carte » (clés de traduction why.* + paramètres), à partir des meilleurs critères. */
export function reasons(result) {
  const { parts, metrics } = result;
  const params = {
    trend: { m30: `${metrics.m30 >= 0 ? '+' : ''}${metrics.m30.toFixed(0)}` },
    gap: metrics.gapPct != null ? { gap: metrics.gapPct.toFixed(0) } : null,
  };
  return Object.entries(parts)
    .filter(([k, v]) => v >= 0.6 && (k !== 'gap' || params.gap))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => ({ key: `why.${k}`, params: params[k] || undefined }));
}

/**
 * Classe tout le marché et répartit le budget.
 * options : { budget, profile, horizon, query, excludeIds:Set, usdEur, today, histories:Map }
 */
export function buildPlan(cards, options) {
  const { budget, profile, horizon, query = '', excludeIds = new Set(), usdEur, today, histories = new Map() } = options;
  const q = query.toLowerCase().trim();
  const ranked = [];
  for (const card of cards) {
    if (excludeIds.has(card.id)) continue;
    if (q && !`${card.name} ${card.setName} ${card.set}`.toLowerCase().includes(q)) continue;
    const r = scoreCard(card, profile, horizon, { usdEur, today, history: histories.get(card.id) });
    if (!r.excluded) ranked.push({ card, ...r });
  }
  ranked.sort((a, b) => b.score - a.score || b.metrics.price - a.metrics.price);

  // Plafond par carte : 30 % du budget quand il permet d'en acheter au moins 3, sinon tout le budget
  const maxShare = budget >= 3 * (MIN_PRICE + shipping(MIN_PRICE)) / 0.3 ? 0.3 : budget >= 60 ? 0.5 : 1;
  // Nombre de cartes visé selon le budget (environ 100 € par carte, 3 à 8 cartes),
  // puis deux passes : d'abord des cartes d'au moins 35 % de la part visée, ensuite on complète.
  const targetCount = Math.max(1, Math.min(MAX_PICKS, Math.round(budget / 100), Math.floor(budget / (MIN_PRICE + 3))));
  const minFirstPass = Math.max(MIN_PRICE, (0.35 * budget) / Math.max(3, targetCount));
  const picks = [];
  const perSet = new Map();
  let remaining = budget;
  for (const pass of [minFirstPass, MIN_PRICE]) {
    for (const r of ranked) {
      if (picks.length >= Math.max(targetCount, pass === MIN_PRICE ? MAX_PICKS : 0)) break;
      if (pass !== MIN_PRICE && picks.length >= targetCount) break;
      const price = r.metrics.price;
      const cost = price + shipping(price);
      if (price < pass || price > budget * maxShare || cost > remaining) continue;
      if (picks.some((p) => p.card.id === r.card.id) || (perSet.get(r.card.set) || 0) >= MAX_PER_SET) continue;
      picks.push({ ...r, cost });
      perSet.set(r.card.set, (perSet.get(r.card.set) || 0) + 1);
      remaining -= cost;
    }
    if (remaining < MIN_PRICE + shipping(MIN_PRICE)) break;
  }
  picks.sort((a, b) => b.score - a.score);
  const invested = picks.reduce((s, p) => s + p.metrics.price, 0);
  const fees = picks.reduce((s, p) => s + shipping(p.metrics.price), 0);
  return { picks, ranked, invested, fees, remaining, maxShare };
}

/** Valeur de revente du panier, après frais, si le marché bouge de x %. */
export function scenarios(picks, moves = [-20, 0, 20, 50]) {
  const spent = picks.reduce((s, p) => s + p.cost, 0);
  return moves.map((m) => {
    const value = picks.reduce((s, p) => s + p.metrics.price * (1 + m / 100) * (1 - SELL_FEES), 0);
    return { move: m, value, gain: value - spent, spent };
  });
}

/**
 * Hausses et baisses sur 30 jours (prix tendance vs moyenne 30 j) dans tout l'univers.
 * On écarte le bruit des cartes peu vendues : prix plus que doublé ou divisé par plus de deux (`maxAbs`), et mouvements
 * que la moyenne de la semaine ne confirme pas (elle doit aller dans le même sens).
 */
export function movers30(cards, n = 10, maxAbs = 100) {
  const list = cards
    .filter((c) => c.cm?.trend >= 20 && c.cm?.avg30)
    .map((c) => ({ card: c, change: (c.cm.trend / c.cm.avg30 - 1) * 100 }))
    .filter(({ card, change }) => change <= maxAbs && change >= (-100 * maxAbs) / (100 + maxAbs)
      && (!card.cm.avg7 || Math.sign(card.cm.avg7 - card.cm.avg30) === Math.sign(change)));
  list.sort((a, b) => b.change - a.change);
  return { up: list.slice(0, n), down: list.slice(-n).reverse() };
}

/** Indice du marché : moyenne des prix ramenés à 100 le premier jour, cartes présentes tous les jours. */
export function marketIndex(historyRows) {
  const byDate = new Map();
  for (const r of historyRows) {
    if (!byDate.has(r.date)) byDate.set(r.date, new Map());
    byDate.get(r.date).set(r.card_id, Number(r.trend));
  }
  const dates = [...byDate.keys()].sort();
  if (dates.length < 2) return [];
  const first = byDate.get(dates[0]);
  const ids = [...first.keys()].filter((id) => dates.every((d) => byDate.get(d).has(id)));
  if (!ids.length) return [];
  return dates.map((d) => ({
    date: d,
    index: (100 * ids.reduce((s, id) => s + byDate.get(d).get(id) / first.get(id), 0)) / ids.length,
  }));
}

/** Liens vers les vendeurs (le site n'achète rien lui-même). */
export function sellerLinks(card, lang = 'fr') {
  const q = encodeURIComponent(`${card.name} ${card.setName}`);
  const qNum = encodeURIComponent(`${card.name} ${card.localId} ${card.setName}`);
  const ebay = { fr: 'www.ebay.fr', en: 'www.ebay.com', es: 'www.ebay.es' }[lang] || 'www.ebay.com';
  return [
    { label: 'Cardmarket', href: `https://www.cardmarket.com/${lang}/Pokemon/Products/Search?searchString=${encodeURIComponent(card.name)}` },
    { label: 'eBay', href: `https://${ebay}/sch/i.html?_nkw=${qNum}` },
    { label: 'TCGplayer', href: `https://www.tcgplayer.com/search/pokemon/product?q=${q}` },
  ];
}

/* ---------- Lecture « en clair » pour l'interface ---------- */

/** Niveau d'un critère (0..1) : high, mid ou low. */
export const level = (v) => (v >= 0.66 ? 'high' : v >= 0.33 ? 'mid' : 'low');

/** Appréciation globale du score sur 100 (clé de traduction score.*). */
export const scoreLabel = (score) => (score >= 75 ? 'top' : score >= 60 ? 'good' : score >= 45 ? 'ok' : 'weak');

/**
 * Chaque critère expliqué en une phrase : { key, level, text: { key, params } }.
 * Le texte dépend du niveau, et des chiffres de la carte quand il y en a.
 */
export function explain(result) {
  const { parts, metrics } = result;
  const pct = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(0)}`;
  return Object.keys(CRITERIA).map((k) => {
    const lvl = level(parts[k]);
    let params;
    if (k === 'trend') params = { m30: pct(metrics.m30) };
    if (k === 'gap') {
      if (metrics.gapPct == null) return { key: k, level: 'mid', value: parts[k], text: { key: 'crit.gap.none' } };
      params = { gap: Math.abs(metrics.gapPct).toFixed(0) };
    }
    return { key: k, level: lvl, value: parts[k], text: { key: `crit.${k}.${lvl}`, params } };
  });
}

/** Hausse du marché nécessaire pour que la revente du panier (après frais) couvre la dépense, en %. */
export function breakEvenMove(picks) {
  const spent = picks.reduce((s, p) => s + p.cost, 0);
  const resale = picks.reduce((s, p) => s + p.metrics.price * (1 - SELL_FEES), 0);
  return resale > 0 ? (spent / resale - 1) * 100 : null;
}

/** Combien de cartes montent, baissent ou restent stables (prix actuel vs moyenne 30 j, seuil ±5 %). */
export function marketBreadth(cards, threshold = 5) {
  const out = { up: 0, down: 0, flat: 0 };
  for (const c of cards) {
    if (!c.cm?.trend || !c.cm?.avg30) continue;
    const ch = (c.cm.trend / c.cm.avg30 - 1) * 100;
    out[ch >= threshold ? 'up' : ch <= -threshold ? 'down' : 'flat'] += 1;
  }
  return out;
}
