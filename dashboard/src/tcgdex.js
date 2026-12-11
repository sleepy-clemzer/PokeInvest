// Client navigateur de l'API TCGdex (gratuite, sans clé, CORS ouvert) : https://tcgdex.dev

import { getLang } from './i18n.js';
import { JP_SETS, isJa, jaId, jaRaw, jpExtraCard, jpExtraSet, jpSet } from '../shared/japan.js';
import { POKEMON, allNames, nameIn, pokemonById } from '../shared/pokedex.js';
import { numKey } from '../shared/jpkey.js';
import { translateJa } from '../shared/jpname.js';

// noms anglais (TCGplayer) des cartes d'un set japonais, servis par notre API ; rien si le site tourne sans API
const NAMES = new Map();
function jaNames(setId) {
  if (!NAMES.has(setId)) {
    NAMES.set(setId, fetch(`/api/market?view=jp-names&set=${encodeURIComponent(setId)}`)
      .then((r) => (r.ok ? r.json() : null)).then((j) => j?.names ?? {}).catch(() => ({})));
  }
  return NAMES.get(setId);
}
/** Nom traduit d'une carte japonaise (« ja.M6a-142 » → « Lugia »), ou null. */
const jaLocal = (names, id) => translateJa(names[numKey(id.slice(id.lastIndexOf('-') + 1))], getLang());

// Racine de l'API sans la langue (VITE_TCGDEX_API peut encore finir par /en : on l'enlève).
export const API_ROOT = (import.meta.env?.VITE_TCGDEX_API || 'https://api.tcgdex.net/v2').replace(/\/(en|fr|es)?\/?$/, '');
const POCKET_SERIE = 'tcgp'; // Pokémon TCG Pocket (jeu mobile) : exclu des collections

const cache = new Map();

async function get(path, lang = 'en') {
  const url = `${API_ROOT}/${lang}${path}`;
  if (cache.has(url)) return cache.get(url);
  const p = fetch(url).then((res) => {
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`TCGdex HTTP ${res.status}`);
    return res.json();
  });
  cache.set(url, p);
  p.catch(() => cache.delete(url));
  return p;
}

/** Même requête dans la langue du site et en anglais (référence la plus complète). */
async function both(path) {
  const lang = getLang();
  if (lang === 'en') return [null, await get(path, 'en')];
  const [local, en] = await Promise.all([get(path, lang).catch(() => null), get(path, 'en').catch(() => null)]);
  return [local, en];
}

/** Image d'une carte : l'API donne une base sans extension. */
export const cardImage = (image, quality = 'low') => (image ? `${image}/${quality}.webp` : null);
export const setLogo = (logo) => (logo ? `${logo}.webp` : null);

/** Normalise un identifiant ou une saisie de set : « ME06 » → « me6 », « sv03.5 » → « sv3.5 ». */
export function normalizeSetId(s) {
  return String(s).toLowerCase().trim().replace(/([a-z])0+(\d)/g, '$1$2');
}

/** Collections correspondant à une saisie (id « me6 » / « me06 », ou morceau du nom). */
export function matchSets(sets, query) {
  const q = query.toLowerCase().trim();
  if (!q) return sets;
  const nq = normalizeSetId(q);
  return sets.filter((s) => {
    const ids = [s.id, s.raw].filter(Boolean).map(normalizeSetId);
    return ids.some((id) => id === nq || id.startsWith(nq)) || s.name.toLowerCase().includes(q);
  });
}

/** Toutes les collections (noms et logos traduits quand ils existent), plus récentes d'abord, sans TCG Pocket. */
export async function listSets() {
  const [[local, en], pocket] = await Promise.all([both('/sets'), get(`/series/${POCKET_SERIE}`).catch(() => null)]);
  const excluded = new Set((pocket?.sets || []).map((s) => s.id));
  const tr = new Map((local || []).map((s) => [s.id, s]));
  return (en || local || [])
    .filter((s) => !excluded.has(s.id))
    .map((s) => ({ ...s, name: tr.get(s.id)?.name || s.name, logo: tr.get(s.id)?.logo || s.logo }))
    .reverse();
}

/** Toutes les cartes d'un Pokémon (numéro du Pokédex national), sans TCG Pocket, de la plus ancienne à la plus récente. */
export async function listPokemonCards(dexId) {
  const n = Number(dexId);
  if (!Number.isInteger(n) || n < 1) return [];
  const [[local, en], sets] = await Promise.all([both(`/cards?dexId=eq:${n}`), listSets()]);
  const order = new Map(sets.map((s, i) => [s.id, { i, name: s.name, logo: s.logo }])); // listSets : plus récentes d'abord
  const tr = new Map((local || []).map((c) => [c.id, c]));
  const setOf = (id) => id.slice(0, id.lastIndexOf('-'));
  return (en || local || [])
    .filter((c) => order.has(setOf(c.id)))
    .map((c) => {
      const set = order.get(setOf(c.id));
      return { ...c, name: tr.get(c.id)?.name || c.name, image: tr.get(c.id)?.image || c.image, set: setOf(c.id), setName: set.name, setIndex: set.i };
    })
    .sort((a, b) => b.setIndex - a.setIndex || String(a.localId).localeCompare(String(b.localId), undefined, { numeric: true }));
}

/** Extensions japonaises (catalogue à part, identifiants « ja.… »), plus récentes d'abord. */
export const listJaSets = () => JP_SETS;

/** Extensions japonaises ajoutées à TCGdex depuis la dernière mise à jour du site : ajoutées en tête de liste automatiquement. */
export async function newJaSets() {
  const all = await get('/sets', 'ja').catch(() => null);
  const known = new Set(JP_SETS.map((s) => s.raw));
  // TCGdex liste aussi de vieux sets (ADV, PCG…) absents de notre catalogue : on ne garde que les sets
  // de la série en cours (même préfixe que la dernière sortie, ex. « M8 » après « M7 »).
  const latest = [...JP_SETS].sort((a, b) => String(b.releaseDate).localeCompare(String(a.releaseDate)))[0];
  const head = latest?.raw.match(/^[A-Za-z]+/)?.[0];
  const current = head ? new RegExp(`^${head}\\d`) : /^$/;
  return (all || []).filter((s) => current.test(s.id) && !known.has(s.id) && (s.cardCount?.total ?? 0) > 1)
    .map((s) => ({ id: jaId(s.id), raw: s.id, name: s.name, releaseDate: null, serie: { id: '', name: '' }, cardCount: s.cardCount, pair: null, lang: 'ja' }));
}

/** Carte japonaise au format du site : identifiants préfixés, nom du Pokémon dans la langue du site en plus. */
function jaCard(c) {
  if (!c) return c;
  const set = jpSet(c.set?.id ?? jaRaw(c.id).slice(0, jaRaw(c.id).lastIndexOf('-')));
  const poke = c.dexId?.length ? pokemonById(c.dexId[0]) : null;
  const local = poke ? nameIn(poke, getLang()) : null;
  return {
    ...c, id: jaId(c.id), lang: 'ja', nameJa: c.name, nameLocal: local,
    name: local && !c.name.includes(local) ? `${c.name} (${local})` : c.name,
    set: set ? { ...c.set, ...set } : c.set,
  };
}

/** Une collection avec ses cartes (id, localId, name, image), traduite quand c'est possible. */
export async function getSet(id) {
  if (isJa(id)) {
    const set = (await get(`/sets/${encodeURIComponent(jaRaw(id))}`, 'ja')) || jpExtraSet(jaRaw(id));
    if (!set) return null;
    const names = await jaNames(jaId(set.id ?? jaRaw(id)));
    return {
      ...set, ...jpSet(id),
      cards: (set.cards || []).map((c) => {
        const cid = jaId(c.id); const local = jaLocal(names, cid);
        return { ...c, id: cid, nameJa: c.name, nameLocal: local, name: local || c.name };
      }),
    };
  }
  const [local, en] = await both(`/sets/${encodeURIComponent(id)}`);
  if (!local || !en) return local || en;
  const tr = new Map((local.cards || []).map((c) => [c.id, c]));
  return {
    ...en, ...local,
    cards: (en.cards || []).map((c) => ({ ...c, name: tr.get(c.id)?.name || c.name, image: tr.get(c.id)?.image || c.image })),
  };
}

/** Fiche complète d'une carte ; les prix viennent de la version anglaise si la traduction n'en a pas. */
export async function getCard(id) {
  if (isJa(id)) {
    const [c, names] = await Promise.all([get(`/cards/${encodeURIComponent(jaRaw(id))}`, 'ja'), jaNames(id.slice(0, id.lastIndexOf('-')))]);
    const card = jaCard(c || jpExtraCard(jaRaw(id)));
    const local = card && jaLocal(names, card.id);
    return local ? { ...card, nameLocal: local, name: `${local} · ${card.nameJa}` } : card;
  }
  const [local, en] = await both(`/cards/${encodeURIComponent(id)}`);
  if (!local) return en;
  return {
    ...local, image: local.image || en?.image, pricing: local.pricing || en?.pricing, set: local.set || en?.set,
    // versions : toujours en anglais (TCGdex traduit « Standard », « sans ombre », « 1re Édition »…)
    variants_detailed: en?.variants_detailed || local.variants_detailed,
  };
}

/** Recherche par nom dans la langue du site et en anglais (« Dracaufeu » comme « Charizard »), plus récentes d'abord. */
export async function searchCards(query) {
  const q = query.trim();
  if (q.length < 2) return [];
  // texte en japonais (kana, kanji) : on cherche aussi dans le catalogue japonais
  // ou nom exact d'un Pokémon (« Dracaufeu », « Charizard ») : ses cartes japonaises via le numéro du Pokédex
  const jp = /[\u3040-\u30ff\u4e00-\u9fff]/.test(q);
  const lq = q.toLowerCase();
  const poke = jp ? null : POKEMON.find((p) => allNames(p).some((n) => n?.toLowerCase() === lq));
  const jaPath = jp ? `/cards?name=${encodeURIComponent(q)}` : poke ? `/cards?dexId=eq:${poke.id}` : null;
  const [[local, en], ja] = await Promise.all([both(`/cards?name=${encodeURIComponent(q)}`), jaPath ? get(jaPath, 'ja').catch(() => null) : null]);
  const seen = new Set();
  const merged = [];
  const jaCards = (ja || []).map((c) => ({ ...c, id: jaId(c.id) })).filter((c) => jpSet(c.id.slice(0, c.id.lastIndexOf('-'))));
  for (const c of [...(local || []).slice().reverse(), ...(en || []).slice().reverse(), ...jaCards.slice().reverse()]) {
    if (!seen.has(c.id)) { seen.add(c.id); merged.push(c); }
  }
  return merged;
}

/** Ligne à coller dans data/watchlist.json pour suivre une carte. */
export function watchlistEntry(card) {
  const nom = card.set?.name ? `${card.name} (${card.set.name})` : card.name;
  return JSON.stringify({ id: card.id, nom, achat: null, alerte: 15 });
}
