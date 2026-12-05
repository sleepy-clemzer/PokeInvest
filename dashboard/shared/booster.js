// Ouverture d'un booster virtuel : 10 cartes tirées avec les taux de drop de l'extension.
// Modèle des boosters Écarlate et Violet / Méga-Évolution : 4 communes, 3 peu communes, 2 reverses,
// puis la dernière carte : une « hit » selon les taux par rareté (au plus une par booster), sinon une rare.

/** Générateur pseudo-aléatoire reproductible (mulberry32), ou Math.random. */
export function makeRng(seed) {
  if (seed == null) return Math.random;
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (list, rand) => (list.length ? list[Math.floor(rand() * list.length)] : null);
const norm = (r) => String(r ?? '').toLowerCase();

/**
 * analysis : résultat de analyzeSet (rows avec p, cards, variant) ; cards : toutes les cartes de l'extension (rarity, trend…).
 * Renvoie [{ card, slot: 'common'|'uncommon'|'reverse'|'rare'|'hit', rarity, price }] (10 cartes, la meilleure en dernier).
 */
export function openBooster(analysis, cards, rand = Math.random) {
  const own = cards.filter((c) => c.set === analysis.set);
  const base = own.length ? own : cards;
  const of = (r) => base.filter((c) => norm(c.rarity) === r);
  const commons = of('common'); const uncommons = of('uncommon'); const rares = of('rare');
  const any = base.filter((c) => ['common', 'uncommon', 'rare'].includes(norm(c.rarity)));
  const fill = (list) => (list.length ? list : any.length ? any : base);
  const out = [];
  const add = (card, slot, rarity) => card && out.push({ card, slot, rarity: rarity ?? card.rarity ?? null, price: card.trend > 0 ? card.trend : null });

  for (let i = 0; i < 4; i++) add(pick(fill(commons), rand), 'common');
  for (let i = 0; i < 3; i++) add(pick(fill(uncommons), rand), 'uncommon');
  // reverses : une commune, peu commune ou rare au hasard, en version brillante (prix de la carte normale)
  for (let i = 0; i < 2; i++) add(pick(fill([...commons, ...uncommons, ...rares]), rand), 'reverse');

  // dernière carte : une seule « hit » au plus, tirée selon les taux par rareté
  const hits = (analysis.rows ?? []).filter((r) => r.p != null && !r.variant && r.cards?.length);
  let x = rand(); let hit = null;
  for (const r of hits) {
    if (x < r.p) { hit = { card: pick(r.cards, rand), rarity: r.rarity }; break; }
    x -= r.p;
  }
  if (hit?.card) add(hit.card, 'hit', hit.rarity);
  else add(pick(fill(rares), rand), 'rare');
  return out;
}

/** Valeur du booster (prix connus) et meilleure carte. */
export function boosterValue(pulls) {
  const value = Math.round(pulls.reduce((s, p) => s + (p.price ?? 0), 0) * 100) / 100;
  const best = [...pulls].sort((a, b) => (b.price ?? 0) - (a.price ?? 0))[0] ?? null;
  return { value, best, unpriced: pulls.filter((p) => p.price == null).length };
}
