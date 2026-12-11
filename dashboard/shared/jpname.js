// Traduction des noms des cartes japonaises : TCGplayer (catalogue Pokémon Japan, via TCGCSV) donne le nom anglais
// de chaque carte (« Lugia », « Maxie's Hot-Bloodedness », « Mega Lucario ex ») ; on remplace ensuite les noms de
// Pokémon par ceux de la langue du site.
import { POKEMON } from './pokedex.js';

/** « Lugia - 142/103 » → « Lugia » ; « Pikachu - 001/103 (Master Ball) » → « Pikachu (Master Ball) ». */
export const enName = (product) => String(product).replace(/\s+-\s+[\w/-]+(?=\s*(\(|$))/, '').replace(/\s+/g, ' ').trim();

// noms anglais → nom dans chaque langue, les plus longs d'abord (« Mr. Mime » avant « Mime Jr. »)
const RX = new Map();
function tableFor(lang) {
  if (!RX.has(lang)) {
    const pairs = POKEMON.map((p) => [p.names.en, p.names[lang] ?? p.names.en]).filter(([en, l]) => en && l && en !== l)
      .sort((a, b) => b[0].length - a[0].length);
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    RX.set(lang, { rx: new RegExp(`(?<![\\p{L}])(${pairs.map(([en]) => esc(en)).join('|')})(?![\\p{L}])`, 'gu'), map: new Map(pairs) });
  }
  return RX.get(lang);
}

const WORDS = {
  fr: [[/\bMega /g, 'Méga-'], [/\bAlolan /g, "d'Alola "], [/\bGalarian /g, 'de Galar '], [/\bHisuian /g, 'de Hisui '], [/\bPaldean /g, 'de Paldea '], [/\bRadiant /g, 'Radieux '], [/\bShining /g, 'Shiny ']],
  es: [[/\bMega /g, 'Mega-']],
};

/** Nom anglais TCGplayer → nom dans la langue du site (seuls les noms de Pokémon et quelques mots sont traduits). */
export function translateJa(en, lang) {
  if (!en) return null;
  if (lang === 'en' || !lang) return en;
  const { rx, map } = tableFor(lang);
  let s = en.replace(rx, (m) => map.get(m) ?? m);
  for (const [a, b] of WORDS[lang] ?? []) s = s.replace(a, b);
  return s;
}
