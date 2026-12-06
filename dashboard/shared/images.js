// Images de cartes et de logos, avec repli : TCGdex d'abord, puis pokemontcg.io quand TCGdex n'a pas l'image
// (promos, sous-séries « Gallery », vieilles extensions… environ 11 % des cartes à 10 € ou plus).

// Identifiants d'extension qui ne suivent pas la règle générale (TCGdex → pokemontcg.io).
import { isJa, jaImageBase, jaRaw } from './japan.js';

const PTCG_SETS = {
  hgssp: 'hsp', bog: 'bp', cel25cc: 'cel25c',
  'sm3.5': 'sm35', 'sm7.5': 'sm75', 'sm11.5': 'sm115', 'swsh3.5': 'swsh35', 'swsh4.5': 'swsh45', 'swsh4.5sv': 'swsh45sv',
  'swsh12.5gg': 'swsh12pt5gg', '30th': 'me55', '30th-c': 'me55c',
  '2011bw': 'mcd11', '2012bw': 'mcd12', '2014xy': 'mcd14', '2015xy': 'mcd15', '2016xy': 'mcd16', '2017sm': 'mcd17',
  '2018sm': 'mcd18', '2019sm': 'mcd19', '2021swsh': 'mcd21', '2022swsh': 'mcd22',
};

/** sv03.5 → sv3pt5, me02.5 → me2pt5, swsh7 → swsh7, me06 → me6 (avec les exceptions ci-dessus). */
export function ptcgSetId(setId) {
  if (PTCG_SETS[setId]) return PTCG_SETS[setId];
  return setId.replace(/([a-z])0+(\d)/g, '$1$2').replace(/\.5$/, 'pt5');
}

const splitId = (cardId) => {
  const i = cardId.lastIndexOf('-');
  return [cardId.slice(0, i), cardId.slice(i + 1)];
};

/** Adresse TCGdex déduite de l'identifiant (quand l'API n'en fournit pas) : sv03.5-199 → …/en/sv/sv03.5/199 */
export function tcgdexBase(cardId) {
  const [set, local] = splitId(cardId);
  const serie = set.match(/^[a-z]+/)?.[0];
  return serie ? `https://assets.tcgdex.net/en/${serie}/${set}/${local}` : null;
}

/**
 * Adresses à essayer dans l'ordre pour l'image d'une carte.
 * @param cardId   identifiant TCGdex (ex. sv03.5-199)
 * @param apiImage base d'image renvoyée par TCGdex (sans extension) ; undefined = inconnue, null = TCGdex n'en a pas
 * @param quality  'low' | 'high'
 * @param lang     langue voulue (fr, es) : l'image de la carte imprimée dans cette langue d'abord, sinon l'anglaise
 */
export function cardImages(cardId, apiImage, quality = 'low', lang = 'en') {
  const out = [];
  // carte japonaise : TCGdex (scan souvent absent, même quand l'API n'en donne pas on essaie l'adresse déduite),
  // puis le CDN de Limitless TCG (cartes japonaises depuis Soleil et Lune : tpc/M4/M4_1_R_JP_SM.png)
  if (isJa(cardId)) {
    const out = [];
    const jb = apiImage || jaImageBase(cardId);
    if (jb) out.push(`${jb}/${quality}.webp`);
    const [set, local] = splitId(jaRaw(cardId));
    const n = local.replace(/^0+(\d)/, '$1');
    out.push(`https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpc/${set}/${set}_${n}_R_JP_${quality === 'high' ? 'LG' : 'SM'}.png`);
    return out;
  }
  const base = apiImage === undefined ? tcgdexBase(cardId) : apiImage;
  if (base && lang !== 'en' && base.includes('assets.tcgdex.net/en/')) out.push(`${base.replace('/en/', `/${lang}/`)}/${quality}.webp`);
  if (base) out.push(`${base}/${quality}.webp`);
  const [set, local] = splitId(cardId);
  const suffix = quality === 'high' ? '_hires' : '';
  const ptcg = ptcgSetId(set);
  const nums = [...new Set([local, local.replace(/^([A-Za-z]*)0+(\d)/, '$1$2')])];
  for (const n of nums) out.push(`https://images.pokemontcg.io/${ptcg}/${encodeURIComponent(n)}${suffix}.png`);
  return out;
}

// Logos fournis à la main pour les extensions dont TCGdex n'a pas (encore) de logo (dossier public/logos).
const LOCAL_LOGOS = { me05: 'me05', me06: 'me06', '30th': '30th', '30th-c': '30th' };
const BASE = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';

/** Logo d'une extension : logo local, sinon TCGdex, sinon pokemontcg.io. */
export function setLogos(set) {
  // extension japonaise : logo de l'extension internationale équivalente quand il y en a une
  if (isJa(set.id)) {
    // pas de logo (set propre au Japon, ou pas encore sorti ailleurs) : la première carte du set en couverture
    const cover = cardImages(`${set.id}-001`, undefined, 'low');
    if (!set.pair) return cover;
    const serie = set.pair.match(/^[a-z]+/)?.[0];
    return [...setLogos({ id: set.pair, logo: serie === 'sv' || serie === 'me' ? `https://assets.tcgdex.net/en/${serie}/${set.pair}/logo` : null }), ...cover];
  }
  const out = [];
  const local = LOCAL_LOGOS[set.id];
  if (local) out.push(`${BASE}logos/${local}.webp`);
  if (set.logo) out.push(`${set.logo}.webp`);
  out.push(`https://images.pokemontcg.io/${ptcgSetId(set.id)}/logo.png`);
  return out;
}
