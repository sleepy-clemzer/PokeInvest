// Quiz : comparaison tolérante des noms, scores, tirage déterministe du défi du jour.
// Partagé par le site (entraînement) et l'API (défi du jour, scores comptés côté serveur).

export const LAUNCH = '2026-12-05'; // défi n° 1
export const DAILY = { silhouettes: 5, prices: 5 };
export const HINT_POINTS = [100, 60, 30];
export const MAX_TRIES = 3;
export const PRICE_RANGE = { min: 5, max: 5000 };

/** Minuscules, sans accents ni ponctuation ; ♀/♂ deviennent f/m (Nidoran♀ → nidoranf). */
export function normalize(s) {
  return String(s ?? '')
    .replace(/♀/g, 'f').replace(/♂/g, 'm')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Bonne réponse si le nom correspond dans l'une des langues ; une faute admise au-delà de 5 lettres. */
export function nameMatches(guess, names) {
  const g = normalize(guess);
  if (!g) return false;
  return names.some((n) => {
    const t = normalize(n);
    return g === t || (t.length > 5 && levenshtein(g, t) <= 1);
  });
}

export const silhouetteScore = (solved, hints) => (solved ? HINT_POINTS[Math.min(hints, HINT_POINTS.length - 1)] : 0);

/** 100 si exact, ~63 à ×1,5 ou ÷1,5, 0 à partir de ×3 ou ÷3. */
export function priceScore(guess, price) {
  if (!(guess > 0) || !(price > 0)) return 0;
  const err = Math.abs(Math.log(guess / price)) / Math.log(3);
  return Math.round(100 * Math.max(0, 1 - err));
}

/** Curseur logarithmique : position 0..1000 ↔ prix. */
export const sliderToPrice = (pos) => {
  const { min, max } = PRICE_RANGE;
  const v = min * (max / min) ** (pos / 1000);
  return v < 100 ? Math.round(v) : Math.round(v / 5) * 5;
};
export const priceToSlider = (price) => {
  const { min, max } = PRICE_RANGE;
  const p = Math.min(max, Math.max(min, price));
  return Math.round((1000 * Math.log(p / min)) / Math.log(max / min));
};

/* ---------- Tirage ---------- */

export function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function rng(seed) {
  let a = typeof seed === 'number' ? seed : hashSeed(seed);
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** n éléments distincts de `items`, dans un ordre tiré par `rand`. */
export function pick(items, n, rand) {
  const pool = [...items];
  const out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  return out;
}

/** Cartes jouables au Juste Prix : un prix Cardmarket et une image. */
export const playableCards = (cards) =>
  cards.filter((c) => c.cm?.trend > 0 && c.image).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/**
 * Questions du défi du jour, identiques pour tous : 5 silhouettes puis 5 Juste Prix, mélangés.
 * `seed` doit être secret côté serveur (HMAC de la date) pour que le défi ne se devine pas.
 */
export function dailyQuestions(seed, pokemonIds, cards) {
  const rand = rng(seed);
  const mons = pick(pokemonIds, DAILY.silhouettes, rand).map((id) => ({ kind: 'silhouette', pokemon: id }));
  const prices = pick(playableCards(cards), DAILY.prices, rand).map((c) => ({ kind: 'price', card: c.id }));
  const qs = [];
  for (let i = 0; i < Math.max(mons.length, prices.length); i++) {
    if (mons[i]) qs.push(mons[i]);
    if (prices[i]) qs.push(prices[i]);
  }
  return qs;
}

/* ---------- Dates, séries, partage ---------- */

/** Date du jour à Paris (AAAA-MM-JJ) : le défi change à minuit, heure française. */
export const parisDate = (now = new Date()) => now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

const dayMs = 86400000;
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / dayMs);
export const dayNumber = (date) => daysBetween(LAUNCH, date) + 1;
export const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * dayMs).toISOString().slice(0, 10);

/** Jours d'affilée joués, en comptant jusqu'à aujourd'hui (ou hier si la partie du jour n'est pas encore jouée). */
export function streak(dates, today) {
  const set = new Set(dates);
  let d = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

export const scoreEmoji = (s) => (s >= 80 ? '🟩' : s >= 40 ? '🟨' : s > 0 ? '🟧' : '🟥');

export function shareText(date, scores, total) {
  return `Dresseur Capital #${dayNumber(date)} · ${total}/${scores.length * 100}\n${scores.map(scoreEmoji).join('')}`;
}
