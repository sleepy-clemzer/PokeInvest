// Versions d'une carte (1re édition, Shadowless, Unlimited…) et leur prix, à partir de `variants_detailed` de TCGdex.
//
// Points d'attention, vérifiés sur le set de base :
// - chaque version peut avoir sa propre fiche Cardmarket (prix en euros) ou des prix TCGplayer par version
//   (« 1st-edition-holofoil », « unlimited-holofoil » : dollars, convertis en euros) ;
// - Cardmarket range parfois plusieurs versions dans la même fiche (set de base : 1re édition et Shadowless) :
//   le prix est alors « mixte », on l'indique et on laisse le dresseur saisir sa propre cote.

const FIRST = '1st-edition';
// filet de sécurité si des données traduites arrivent quand même (« 1re Édition », « 1.ª edición », « Standard »)
const isFirstStamp = (s) => s === FIRST || /^(1st|1re|1ère|1\.ª|first)/i.test(String(s));
const isStandard = (v) => !v.size || String(v.size).toLowerCase() === 'standard';
const SUBTYPE_KEYS = {
  unlimited: 'variant.unlimited',
  shadowless: 'variant.shadowless',
  'shadowless-red-cheek': 'variant.red-cheek',
  '1999-2000-copyright': 'variant.copyright',
  'missing-expansion-symbol': 'variant.no-symbol',
};
const TYPE_KEYS = { holo: 'variant.holo', normal: 'variant.normal', reverse: 'variant.reverse' };

/** Clé stable d'une version : sous-type (ou type) puis tampons, ex. « shadowless|1st-edition ». */
export const variantKey = (v) => [v.subtype || v.type || 'normal', ...[...(v.stamp || [])].map((s) => (isFirstStamp(s) ? FIRST : s)).sort()].join('|');

function tcgUsd(tcg, first) {
  if (!tcg) return null;
  const keys = first ? ['1st-edition-holofoil', '1st-edition', '1st-edition-normal'] : ['unlimited-holofoil', 'unlimited', 'unlimited-normal'];
  for (const k of keys) if (tcg[k]?.marketPrice > 0) return tcg[k].marketPrice;
  return null;
}

/**
 * Versions d'une carte TCGdex avec leur prix en euros.
 * Renvoie [] si la carte n'existe qu'en une version (rien à choisir).
 * Chaque version : { key, labels: [clé de traduction…], first, eur, source: 'cardmarket'|'tcgplayer'|null, mixed }
 */
export function cardVariants(card, usdEur) {
  const list = (card?.variants_detailed || []).filter(isStandard);
  // fiches Cardmarket partagées entre une 1re édition et une version sans tampon : prix mixte
  const cmFirst = new Set(); const cmOther = new Set();
  for (const v of list) {
    const id = v.thirdParty?.cardmarket;
    if (id) ((v.stamp || []).some(isFirstStamp) ? cmFirst : cmOther).add(id);
  }
  const out = new Map();
  for (const v of list) {
    const key = variantKey(v);
    if (out.has(key)) continue;
    const first = (v.stamp || []).some(isFirstStamp);
    const labels = [];
    if (first) labels.push('variant.first');
    if (v.subtype && SUBTYPE_KEYS[v.subtype]) labels.push(SUBTYPE_KEYS[v.subtype]);
    else if (v.subtype) labels.push(v.subtype);
    else if (!first) labels.push(TYPE_KEYS[v.type] || v.type || 'variant.normal');
    for (const s of v.stamp || []) if (!isFirstStamp(s)) labels.push(s);

    const cmId = v.thirdParty?.cardmarket;
    const mixed = Boolean(cmId && cmFirst.has(cmId) && cmOther.has(cmId));
    const usd = tcgUsd(v.pricing?.tcgplayer, first);
    const cm = v.pricing?.cardmarket?.trend > 0 ? v.pricing.cardmarket.trend : null;
    let eur = null; let source = null;
    // un prix TCGplayer propre à la version vaut mieux qu'une fiche Cardmarket qui mélange les versions
    if (usd && usdEur && (mixed || first)) { eur = usd * usdEur; source = 'tcgplayer'; }
    else if (cm) { eur = cm; source = 'cardmarket'; }
    else if (usd && usdEur) { eur = usd * usdEur; source = 'tcgplayer'; }
    out.set(key, { key, labels, first, eur: eur == null ? null : Math.round(eur * 100) / 100, source, mixed: mixed && source === 'cardmarket' });
  }
  const variants = [...out.values()];
  return variants.length > 1 ? variants : [];
}

/** Valeur retenue pour un exemplaire : ta cote, sinon le prix de la version, sinon le prix du marché. */
export const copyValue = (copy, marketPrice) => copy?.price ?? copy?.priceAuto ?? marketPrice ?? null;

/* ---------- Langue de l'exemplaire ---------- */

/** Langues proposées pour les cartes qui ont eu une 1re édition (époque Wizards). */
export const COPY_LANGS = ['en', 'fr'];

/** La carte a-t-elle eu une 1re édition ? (alors la langue change les versions possibles) */
export const hasFirstEdition = (card) => Boolean(card?.variants?.firstEdition)
  || (card?.variants_detailed || []).some((v) => (v.stamp || []).some(isFirstStamp));

/**
 * Versions proposées pour un exemplaire dans une langue.
 * - anglais : versions TCGdex (Unlimited, Shadowless, 1st Edition…) avec leurs prix ;
 * - français : 1re édition et Illimitée seulement (pas de Shadowless en français). Cardmarket ne sépare pas
 *   les langues : l'illimitée reprend le prix Cardmarket toutes langues (approximatif), la 1re édition n'a pas de
 *   prix automatique fiable → cote à saisir.
 */
export function copyOptions(card, usdEur, lang = 'en') {
  if (lang !== 'fr' || !hasFirstEdition(card)) return cardVariants(card, usdEur);
  const en = cardVariants(card, usdEur);
  const unlimited = en.find((v) => !v.first && /unlimited|holo|normal/.test(v.key) && !/shadowless/.test(v.key));
  const trend = card?.pricing?.cardmarket?.trend > 0 ? card.pricing.cardmarket.trend : null;
  return [
    { key: 'unlimited', labels: ['variant.unlimited-fr'], first: false, eur: unlimited?.eur ?? trend, source: 'cardmarket', mixed: false, allLangs: true },
    { key: '1st-edition', labels: ['variant.first'], first: true, eur: null, source: null, mixed: false },
  ];
}
