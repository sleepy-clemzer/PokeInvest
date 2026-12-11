// Schéma MongoDB de Dresseur Capital et transformations pures (sans accès à la base), testées sans Mongo.

export const COLLECTIONS = {
  cards: 'cards', // une fiche par carte du marché (≥ 10 €), prix du jour
  history: 'history', // un document par carte et par mois : { s: { "cardmarket:trend": { "04": 291.05 } } }
  watchlist: 'watchlist', // cartes suivies, par utilisateur : { _id: "<user>|<carte>", user, card, achat… }
  users: 'users', // comptes (connexion Discord)
  alerts: 'alerts', // alertes déclenchées
  meta: 'meta', // { _id: 'market', date, usdEur, minPrice }
  setcards: 'setcards', // toutes les cartes des extensions de la page « Taux de drop » (prix même sous 10 €)
  quizdays: 'quizdays', // questions du défi du jour, figées au premier appel : { _id: "AAAA-MM-JJ", questions }
  quiz: 'quiz', // parties du défi : { _id: "<user>|<date>", user, date, answers, total, done }
  owned: 'owned', // classeur : cartes possédées { _id: "<user>|<carte>", user, card, set, addedAt }
  settotals: 'settotals', // nombre de cartes de chaque extension (vu par le site) : { _id: set, total }
  trades: 'trades', // doubles et cartes recherchées : { _id: "<user>|<carte>|<kind>", user, card, kind, name, image }
  push: 'push', // abonnements aux notifications : { _id: endpoint, user, sub }
  sealed: 'sealed', // produits scellés par extension : prix TCGplayer et annonces eBay par type (ETB, display…)
  sealedowned: 'sealedowned', // scellé possédé par chaque dresseur : { _id: 'user|set|type', qty, buy, price }
  jpprices: 'jpprices', // prix des cartes japonaises seules (TCGplayer JP via TCGCSV) : { _id: 'ja.…', eur, usd, at }
  graded: 'graded', // cote des cartes gradées (PokemonPriceTracker), en cache une semaine : { _id: carte, at, … }
} as const;

export interface TradeDoc { _id: string; user: string; card: string; kind: 'double' | 'wanted'; name: string; image?: string | null; addedAt: string }
export interface PushDoc { _id: string; user: string; sub: { endpoint: string; keys: { p256dh: string; auth: string } }; createdAt: string }

export interface SealedOwnedDoc {
  _id: string; user: string; set: string; type: string; qty: number; addedAt: string;
  buy?: number | null;   // prix d'achat unitaire (facultatif)
  price?: number | null; // cote saisie par le dresseur, prioritaire sur eBay / TCGplayer
}

export interface OwnedDoc {
  _id: string; user: string; card: string; set: string; addedAt: string;
  lang?: 'en' | 'fr' | null; // langue de l'exemplaire (cartes qui ont eu une 1re édition)
  variant?: string | null; // version possédée (ex. « shadowless|1st-edition »)
  priceAuto?: number | null; // prix de cette version (TCGdex), mis à jour à chaque ouverture de la fiche
  price?: number | null; // cote saisie par le dresseur (prioritaire)
  priceAt?: string;
}
/** Extension d'une carte TCGdex : tout ce qui précède le dernier tiret (sv03.5-199 → sv03.5). */
export const setOfCard = (id: string) => id.slice(0, id.lastIndexOf('-'));

export interface CardDoc {
  _id: string;
  name: string;
  localId?: string;
  set: string;
  setName?: string;
  serie?: string;
  release?: string;
  rarity?: string;
  image?: string;
  cm: { trend?: number; avg1?: number; avg7?: number; avg30?: number; low?: number };
  usd?: number;
  updated: string;
}

/** _id normalisé : « ja.M6a-17 » (numéro sans zéros devant), voir jpKey. */
export interface JpPriceDoc { _id: string; set?: string; at: string; usd: number | null; eur: number | null; tcgPlayerId: string | null; setName: string | null; en?: string | null }

export interface SetCardDoc {
  _id: string;
  set: string;
  name: string;
  localId?: string;
  rarity: string;
  image?: string;
  trend?: number;
  updated: string;
}

export interface HistoryDoc {
  _id: string; // "<carte>:<AAAA-MM>"
  card: string;
  month: string;
  s: Record<string, Record<string, number>>; // "source:métrique" → jour (JJ) → prix
}

export interface UserDoc {
  _id: string; // "discord:<id>"
  name: string;
  avatar?: string | null;
  createdAt: string;
  lastLogin: string;
  trainer?: { type: string; pokemon: number }; // type préféré (couleur du site) et Pokémon préféré
  showValue?: boolean; // valeur de la collection visible sur le profil public
}

export interface WatchDoc {
  _id: string; // "<user>|<carte>" (ancienne watchlist partagée : l'id de la carte, sans user)
  user?: string;
  card?: string;
  nom: string;
  achat?: number | null;
  alerte?: number | null;
  prixMax?: number | null;
  addedAt: string;
}

export interface AlertDoc {
  _id: string; // "<date>|<carte>|<type>"
  date: string;
  card_id: string;
  type: string;
  price: number;
  variation_pct: number | null;
  message: string;
}

/** Une ligne de prix « à plat », comme dans prices.csv. */
export interface PriceRow {
  date: string;
  card_id: string;
  source: string;
  metric: string;
  price: number;
  currency?: string;
}

export const historyId = (card: string, date: string) => `${card}:${date.slice(0, 7)}`;
export const seriesKey = (source: string, metric: string) => `${source}:${metric}`;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CARD_RE = /^[A-Za-z0-9._-]{1,40}-[A-Za-z0-9._-]{1,20}$/;

export const isDate = (s: unknown): s is string => typeof s === 'string' && DATE_RE.test(s);
export const isCardId = (s: unknown): s is string => typeof s === 'string' && CARD_RE.test(s);

/** Mise à jour « upsert » d'un document d'historique pour une ligne de prix. */
export function historyUpdate(row: PriceRow) {
  const day = row.date.slice(8, 10);
  return {
    updateOne: {
      filter: { _id: historyId(row.card_id, row.date) },
      update: {
        $set: { card: row.card_id, month: row.date.slice(0, 7), [`s.${seriesKey(row.source, row.metric)}.${day}`]: row.price },
      },
      upsert: true,
    },
  };
}

/** Documents d'historique → lignes à plat (date, carte, source, métrique, prix), triées par date. */
export function historyToRows(docs: HistoryDoc[], from?: string): PriceRow[] {
  const rows: PriceRow[] = [];
  for (const d of docs) {
    for (const [key, days] of Object.entries(d.s || {})) {
      const [source, metric] = key.split(':');
      for (const [day, price] of Object.entries(days)) {
        const date = `${d.month}-${day}`;
        if (!from || date >= from) {
          rows.push({ date, card_id: d.card, source, metric, price, currency: source === 'tcgplayer' ? 'USD' : 'EUR' });
        }
      }
    }
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.card_id.localeCompare(b.card_id));
}

/** Mois (AAAA-MM) couverts par une période se terminant à `date`. */
export function monthsBack(date: string, days: number): string[] {
  const end = new Date(`${date}T00:00:00Z`);
  const start = new Date(end.getTime() - days * 86_400_000);
  const months: string[] = [];
  const cur = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
  while (cur <= end) {
    months.push(cur.toISOString().slice(0, 7));
    cur.setUTCMonth(cur.getUTCMonth() + 1);
  }
  return months;
}

export const daysBefore = (date: string, days: number) =>
  new Date(new Date(`${date}T00:00:00Z`).getTime() - days * 86_400_000).toISOString().slice(0, 10);

/** Entrée de market.json → document `cards`. */
export function marketEntryToDoc(e: any): CardDoc {
  const { id, ...rest } = e;
  return { _id: id, ...rest };
}

export function docToMarketEntry(d: CardDoc) {
  const { _id, ...rest } = d;
  return { id: _id, ...rest };
}

/** Valide et normalise une entrée de watchlist reçue par l'API. */
export function parseWatchInput(body: any, partial = false): { ok: true; value: Partial<WatchDoc> } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'corps JSON attendu' };
  const out: Partial<WatchDoc> = {};
  if (!partial) {
    if (!isCardId(body.id)) return { ok: false, error: 'id de carte invalide' };
    out._id = body.id;
  }
  if (body.nom !== undefined) {
    if (typeof body.nom !== 'string' || body.nom.length > 120) return { ok: false, error: 'nom invalide' };
    out.nom = body.nom.trim();
  }
  for (const k of ['achat', 'alerte', 'prixMax'] as const) {
    if (body[k] === undefined) continue;
    if (body[k] === null || body[k] === '') { out[k] = null; continue; }
    const v = Number(body[k]);
    if (!Number.isFinite(v) || v < 0 || v > 1_000_000) return { ok: false, error: `${k} invalide` };
    out[k] = Math.round(v * 100) / 100;
  }
  if (!partial && !out.nom) out.nom = body.id;
  return { ok: true, value: out };
}
