// Client navigateur de l'API TCGdex (gratuite, sans clé, CORS ouvert) : https://tcgdex.dev

export const API = (import.meta.env?.VITE_TCGDEX_API || 'https://api.tcgdex.net/v2/en').replace(/\/$/, '');
const POCKET_SERIE = 'tcgp'; // Pokémon TCG Pocket (jeu mobile) : exclu des collections

const cache = new Map();

async function get(path) {
  if (cache.has(path)) return cache.get(path);
  const p = fetch(`${API}${path}`).then((res) => {
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`TCGdex HTTP ${res.status}`);
    return res.json();
  });
  cache.set(path, p);
  p.catch(() => cache.delete(path));
  return p;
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
    const id = normalizeSetId(s.id);
    return id === nq || id.startsWith(nq) || s.name.toLowerCase().includes(q);
  });
}

/** Toutes les collections, de la plus récente à la plus ancienne, sans TCG Pocket. */
export async function listSets() {
  const [sets, pocket] = await Promise.all([get('/sets'), get(`/series/${POCKET_SERIE}`).catch(() => null)]);
  const excluded = new Set((pocket?.sets || []).map((s) => s.id));
  return (sets || []).filter((s) => !excluded.has(s.id)).reverse();
}

/** Une collection avec ses cartes (id, localId, name, image). */
export const getSet = (id) => get(`/sets/${encodeURIComponent(id)}`);

/** Fiche complète d'une carte (rareté, illustrateur, set, prix Cardmarket/TCGplayer…). */
export const getCard = (id) => get(`/cards/${encodeURIComponent(id)}`);

/** Recherche par nom (contient, insensible à la casse), plus récentes d'abord. */
export async function searchCards(query) {
  const q = query.trim();
  if (q.length < 2) return [];
  const cards = await get(`/cards?name=${encodeURIComponent(q)}`);
  return (cards || []).slice().reverse();
}

/** Ligne à coller dans data/watchlist.json pour suivre une carte. */
export function watchlistEntry(card) {
  const nom = card.set?.name ? `${card.name} (${card.set.name})` : card.name;
  return JSON.stringify({ id: card.id, nom, achat: null, alerte: 15 });
}
