// Produits scellés (boosters, displays, ETB, UPC…) : type d'un produit d'après son nom, tri des annonces eBay,
// statistiques de prix et liens de recherche vers les boutiques. Partagé entre la collecte (scripts/sealed.ts) et le site.

/** Types suivis, du plus petit au plus gros. */
export const SEALED_TYPES = ['booster', 'blister', 'bundle', 'tin', 'etb', 'etb-pc', 'display', 'upc'];

/** Nom du type dans une recherche en boutique (français pour Amazon.fr, la Fnac, Cardmarket FR…). */
export const SEARCH_WORDS = {
  booster: 'booster', blister: 'blister', bundle: 'bundle', tin: 'pokébox',
  etb: 'coffret dresseur d’élite', 'etb-pc': 'coffret dresseur d’élite pokémon center', display: 'display 36 boosters', upc: 'ultra premium collection',
};

const deaccent = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// l'ordre compte : le premier qui correspond gagne
const RULES = [
  ['upc', /ultra.?premium|\bupc\b/],
  ['etb-pc', /(pokemon center|\bpc\b).*(elite trainer|\betb\b|dresseur d.?elite)|(elite trainer|\betb\b|dresseur d.?elite).*(pokemon center|\bpc\b)/],
  ['etb', /elite trainer|\betb\b|dresseur d.?elite/],
  ['display', /booster box|\bdisplay\b|36 boosters|boite de (36 )?boosters|enhanced booster/],
  ['bundle', /booster bundle|\bbundle\b|lot de 6 boosters|6 boosters/],
  ['tin', /\btins?\b|pokebox|mini tin/],
  ['blister', /blister|checklane|tri.?pack|duo.?pack|3.?pack|2.?pack/],
  ['booster', /\bbooster( pack)?\b|sleeved/],
];

/** Produits à ignorer : vides, autres langues, lots, accessoires, cartes à code… */
const NOISE = /\bvide\b|\bempty\b|\bjap|japan|japonais|\bjp\b|\bjpn\b|core[e]?n|korean|\bkr\b|chin|\bcn\b|thai|indonesi|proxy|custom|\bcode\b|code card|sleeves?\b|protege|classeur|binder|portfolio|pochette|playmat|tapis|carte seule|single card|\blot\b|\bx ?[2-9]\b|\b[2-9] ?x\b|\bcase\b|caisse|\bouvert|opened|resealed|reconditionn|\bdisplay vide|deck box|\bdeck\b|theme deck|figurine|plush|peluche/;

/** Type d'un produit d'après son nom ou le titre d'une annonce, ou null si ce n'est pas un produit suivi. */
export function productType(name) {
  const s = deaccent(name);
  for (const [type, re] of RULES) if (re.test(s)) return type;
  return null;
}

/** Annonce exploitable : bon type, pas de bruit. */
export const isNoise = (title) => NOISE.test(deaccent(title));

/** Langue de l'exemplaire d'après le titre : fr, en ou null. */
export function listingLang(title) {
  const s = deaccent(title);
  if (/\bfr\b|francais|french|\bvf\b/.test(s)) return 'fr';
  if (/\ben\b|\beng\b|anglais|english|\bva\b|\bus\b|\buk\b/.test(s)) return 'en';
  return null;
}

/** Percentile (0 à 1) d'une liste de prix. */
export function percentile(values, p) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const i = (v.length - 1) * p;
  const lo = Math.floor(i); const hi = Math.ceil(i);
  return Math.round((v[lo] + (v[hi] - v[lo]) * (i - lo)) * 100) / 100;
}

/** « Prix bas » (1er quartile, moins sensible aux annonces trompeuses que le minimum), médiane et nombre d'annonces. */
export function priceStats(values) {
  const v = values.filter((x) => Number.isFinite(x) && x > 0);
  if (v.length < 2) return null;
  return { low: percentile(v, 0.25), median: percentile(v, 0.5), count: v.length };
}

/**
 * Trie les annonces eBay d'une extension par type et par langue.
 * items : [{ title, price (€, port compris), url }] → { etb: { fr: {low, median, count}, en: …, all: …, cheapest: [3 annonces] } }
 */
export function groupListings(items) {
  const by = {};
  for (const it of items) {
    if (!it?.title || !(it.price > 0) || isNoise(it.title)) continue;
    const type = productType(it.title);
    if (!type) continue;
    const lang = listingLang(it.title);
    const g = (by[type] ??= { fr: [], en: [], all: [] });
    g.all.push(it);
    if (lang) g[lang].push(it);
  }
  const out = {};
  for (const [type, g] of Object.entries(by)) {
    const stats = (l) => priceStats(l.map((i) => i.price));
    // annonces anormalement basses (souvent une photo ou un seul booster mal rangé) : sous 30 % de la médiane
    const med = percentile(g.all.map((i) => i.price), 0.5);
    const cheapest = g.all.filter((i) => i.price >= med * 0.3).sort((a, b) => a.price - b.price).slice(0, 3)
      .map(({ title, price, url }) => ({ title: title.slice(0, 120), price, url }));
    out[type] = { fr: stats(g.fr), en: stats(g.en), all: stats(g.all), cheapest };
  }
  return out;
}

/** Nom d'extension sans préfixe de série (« ME05: Pitch Black » → « pitch black »), pour rapprocher les sources. */
export const setKey = (name) => deaccent(String(name).replace(/^[^:]{1,12}:\s*/, '')).replace(/[^a-z0-9]+/g, ' ').trim();

/** Types affichés pour chaque extension, même sans prix relevé (les liens boutiques restent utiles). */
export const DEFAULT_TYPES = ['booster', 'bundle', 'etb', 'display', 'upc'];

/** Liens de recherche vers les boutiques, dans l'ordre d'affichage : [[nom, adresse]…] (prix à vérifier sur place). */
// mots-clés anglais : Cardmarket nomme les produits en anglais (« Delta Reign Elite Trainer Box »)
export const EN_WORDS = {
  booster: 'booster pack', blister: 'blister', bundle: 'booster bundle', tin: 'tin', etb: 'elite trainer box',
  'etb-pc': 'pokemon center elite trainer box', display: 'booster box', upc: 'ultra premium collection',
};

/** Liens précis pour un produit : Cardmarket (nom anglais) et eBay (achat immédiat, neuf). */
export function productLinks(names, type) {
  const en = `${names.en || names.fr} ${EN_WORDS[type] ?? ''}`.trim();
  const fr = encodeURIComponent(`pokemon ${names.fr || names.en} ${SEARCH_WORDS[type] ?? ''}`.trim());
  return [
    ['Cardmarket', `https://www.cardmarket.com/fr/Pokemon/Products/Search?searchString=${encodeURIComponent(en)}`],
    ['eBay', `https://www.ebay.fr/sch/i.html?_nkw=${fr}&LH_BIN=1&LH_ItemCondition=1000`],
  ];
}

/** Liens boutiques pour une extension : recherche large « pokemon <extension> » (les moteurs des boutiques
 *  ne trouvent rien avec une requête trop précise du genre « coffret dresseur d'élite Règne Delta »). */
export function storeLinks(name) {
  const q = encodeURIComponent(`pokemon ${name}`.trim());
  return [
    ['Amazon', `https://www.amazon.fr/s?k=${q}`],
    ['Fnac', `https://www.fnac.com/SearchResult/ResultList.aspx?Search=${q}`],
    ['Micromania', `https://www.micromania.fr/on/demandware.store/Sites-Micromania-Site/fr_FR/Search-Show?q=${q}`],
    ['Leclerc', `https://www.e.leclerc/recherche?q=${q}`],
    ['Carrefour', `https://www.carrefour.fr/s?q=${q}`],
    ['Philibert', `https://www.philibertnet.com/fr/recherche?search_query=${q}`],
  ];
}

/** Compatibilité : liens produit + boutiques. */
export function shopLinks(setName, type) {
  return [...productLinks({ fr: setName, en: setName }, type), ...storeLinks(setName)];
}

/** Meilleur prix connu d'une ligne (en €) et sa source. */
export function bestPrice(row) {
  const c = [
    ['tcgplayer', row.tcgplayer],
    ['ebay-fr', row.ebay?.fr?.low],
    ['ebay-en', row.ebay?.en?.low],
    ['ebay', row.ebay?.fr || row.ebay?.en ? null : row.ebay?.all?.low],
  ].filter(([, v]) => v > 0);
  if (!c.length) return null;
  const [source, price] = c.sort((a, b) => a[1] - b[1])[0];
  return { source, price };
}

/** Valeur d'un produit pour une collection : médiane des annonces eBay (VF, puis VA, puis toutes), sinon TCGplayer.
 *  La médiane plutôt que le prix le plus bas : une annonce isolée bradée ou fantaisiste ne fait pas la valeur. */
export function sealedValue(row) {
  for (const [source, g] of [['ebay-fr', row?.ebay?.fr], ['ebay-en', row?.ebay?.en], ['ebay', row?.ebay?.all]]) {
    if (g?.median > 0 && (g.count ?? 0) >= 2) return { eur: g.median, source, count: g.count };
  }
  if (row?.tcgplayer > 0) return { eur: row.tcgplayer, source: 'tcgplayer' };
  for (const [source, g] of [['ebay-fr', row?.ebay?.fr], ['ebay-en', row?.ebay?.en]]) if (g?.median > 0) return { eur: g.median, source, count: g.count };
  return null;
}
