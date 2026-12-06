// Catalogue japonais : les cartes japonaises ont leurs propres fiches TCGdex (api.tcgdex.net/v2/ja) et leur propre
// prix Cardmarket. Dans le site, leurs identifiants portent le préfixe « ja. » (ja.SV2a-201) pour ne jamais se mélanger
// avec les cartes internationales (neo1-1 existe dans les deux catalogues, avec deux prix différents).
import JP from './jp-sets.json' with { type: 'json' };
import EXTRA from './jp-extra.json' with { type: 'json' };

export const JA_PREFIX = 'ja.';

/** Carte ou extension du catalogue japonais ? */
export const isJa = (id) => typeof id === 'string' && id.startsWith(JA_PREFIX);
/** Identifiant TCGdex sans le préfixe : ja.SV2a-201 → SV2a-201. */
export const jaRaw = (id) => (isJa(id) ? id.slice(JA_PREFIX.length) : id);
/** Identifiant du site : SV2a-201 → ja.SV2a-201. */
export const jaId = (raw) => (isJa(raw) ? raw : JA_PREFIX + raw);

const SERIES = {
  M: 'MEGA', SV: 'Écarlate et Violet', S: 'Épée et Bouclier', SM: 'Soleil et Lune', XY: 'XY', BW: 'Noir et Blanc',
  PCG: 'PCG', ADV: 'ADV', e: 'e-Series', web: 'web', VS: 'VS', neo: 'Neo', PMCG: 'Pokémon Card Game (1996-1999)',
};

/** Extensions japonaises (plus récentes d'abord), au format des extensions TCGdex utilisé par le site. */
export const JP_SETS = JP.sets.map((s) => ({
  id: jaId(s.id),
  raw: s.id,
  name: s.name,
  releaseDate: s.releaseDate,
  serie: { id: s.serie, name: SERIES[s.serie] || s.serie },
  cardCount: { official: s.official, total: s.total },
  pair: s.pair ?? null,
  logoOf: s.logoOf ?? null, // extension internationale dont on emprunte seulement le logo (équivalence approximative)
  lang: 'ja',
}));

const BY_ID = new Map(JP_SETS.map((s) => [s.id, s]));

/** Extension japonaise par identifiant (avec ou sans préfixe). */
export const jpSet = (id) => BY_ID.get(jaId(String(id ?? '')));

/** Extensions japonaises qui reprennent les cartes d'une extension internationale (sv03.5 → [ja.SV2a]). */
export const jpSetsOf = (intlSetId) => JP_SETS.filter((s) => s.pair === intlSetId);

/** Base d'image TCGdex d'une carte japonaise : ja.SV2a-201 → https://assets.tcgdex.net/ja/SV/SV2a/201 */
export function jaImageBase(cardId) {
  const raw = jaRaw(cardId);
  const i = raw.lastIndexOf('-');
  const set = jpSet(raw.slice(0, i));
  return set ? `https://assets.tcgdex.net/ja/${set.serie.id}/${set.raw}/${raw.slice(i + 1)}` : null;
}

/** Extensions japonaises déjà sorties mais pas encore dans TCGdex (jp-extra.json) : liste de cartes sans prix automatique. */
export function jpExtraSet(raw) {
  const e = EXTRA[raw];
  if (!e || typeof e !== 'object' || !e.cards) return null;
  return { id: raw, name: e.name, releaseDate: e.releaseDate, cards: e.cards.map(([localId, name]) => ({ id: `${raw}-${localId}`, localId, name })) };
}
export function jpExtraCard(rawId) {
  const i = rawId.lastIndexOf('-'); const set = rawId.slice(0, i); const local = rawId.slice(i + 1);
  const e = EXTRA[set];
  const c = e?.cards?.find(([l]) => l === local);
  if (!c) return null;
  return { id: rawId, localId: c[0], name: c[1], rarity: c[2], set: { id: set, name: e.name }, pricing: {} };
}
