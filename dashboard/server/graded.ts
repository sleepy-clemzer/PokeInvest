// Cote des cartes gradées (PSA 10 / PSA 9) : ventes eBay agrégées par PokemonPriceTracker, en cache une semaine.
// Sans clé PPT_API_KEY, le site propose seulement de saisir le prix PSA 10 à la main.
// Offre gratuite : 100 crédits par jour, usage personnel sans revenus (https://www.pokemonpricetracker.com/licensing).
import type { Db } from 'mongodb';
import { COLLECTIONS as C, isCardId } from './model.js';
import { HttpError } from './http.js';
import * as repo from './repo.js';

const PPT = 'https://www.pokemonpricetracker.com/api/v2';
const TCGDEX = 'https://api.tcgdex.net/v2/en';
const WEEK = 7 * 86400_000;
const MISS_TTL = 3 * 86400_000;
/** Recherches par jour, partagées par tous les dresseurs (chacune coûte 4 crédits sur 100 ; le reste va aux produits scellés). */
export const DAILY_LOOKUPS = Number(process.env.PPT_DAILY_LOOKUPS || 10);

export interface GradedDoc {
  _id: string; at: string; found: boolean;
  usd?: { raw: number | null; psa10: number | null; psa9: number | null };
  sales?: { psa10: number; psa9: number };
  url?: string | null; name?: string;
}

type Fetch = (url: string, init?: any) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

const gradePrice = (g: any): number | null => {
  const v = g?.smartMarketPrice?.price ?? g?.marketPrice7Day ?? g?.medianPrice ?? g?.averagePrice;
  return typeof v === 'number' && v > 0 ? Math.round(v * 100) / 100 : null;
};

/** Choisit la bonne fiche PPT : même identifiant TCGdex, sinon même numéro. */
export function pickCard(list: any[], id: string, number: string) {
  const n = String(number).replace(/^0+/, '');
  return list.find((c) => c?.externalCatalogId === id)
    ?? list.find((c) => String(c?.cardNumber ?? '').split('/')[0].replace(/^0+/, '') === n) ?? null;
}

export function toDoc(id: string, card: any, at = new Date().toISOString()): GradedDoc {
  if (!card) return { _id: id, at, found: false };
  const s = card.ebay?.salesByGrade ?? {};
  return {
    _id: id, at, found: true, name: card.name,
    usd: { raw: typeof card.prices?.market === 'number' ? card.prices.market : null, psa10: gradePrice(s.psa10), psa9: gradePrice(s.psa9) },
    sales: { psa10: s.psa10?.count ?? 0, psa9: s.psa9?.count ?? 0 },
    url: card.tcgPlayerUrl ?? null,
  };
}

const eurOf = (v: number | null | undefined, rate: number | null) => (v != null && rate ? Math.round(v * rate * 100) / 100 : null);

function view(doc: GradedDoc | null, usdEur: number | null, enabled: boolean) {
  if (!doc) return { enabled, found: false };
  return {
    enabled, found: doc.found, at: doc.at, sales: doc.sales ?? null,
    eur: doc.usd ? { raw: eurOf(doc.usd.raw, usdEur), psa10: eurOf(doc.usd.psa10, usdEur), psa9: eurOf(doc.usd.psa9, usdEur) } : null,
    usd: doc.usd ?? null, url: doc.url ?? null,
  };
}

export async function graded(db: Db, id: string, doFetch: Fetch = fetch as any, key = process.env.PPT_API_KEY) {
  if (!isCardId(id)) throw new HttpError(400, 'carte invalide');
  const col = db.collection<GradedDoc>(C.graded);
  const [cached, meta] = await Promise.all([col.findOne({ _id: id }), repo.marketMeta(db)]);
  const usdEur = meta?.usdEur ?? null;
  const fresh = cached && Date.now() - Date.parse(cached.at) < (cached.found ? WEEK : MISS_TTL);
  if (!key || fresh) return view(cached, usdEur, Boolean(key));

  // quota du jour, partagé par tout le site
  const day = new Date().toISOString().slice(0, 10);
  const quota = await db.collection<{ _id: string; n: number }>(C.meta)
    .findOneAndUpdate({ _id: `ppt-${day}` }, { $inc: { n: 1 } }, { upsert: true, returnDocument: 'after' });
  if ((quota?.n ?? 0) > DAILY_LOOKUPS) return { ...view(cached, usdEur, true), quota: true };

  const card = await doFetch(`${TCGDEX}/cards/${encodeURIComponent(id)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!card?.name) return view(cached, usdEur, true);
  const q = new URLSearchParams({ search: `${card.name} ${card.localId}`, set: card.set?.name ?? '', includeEbay: 'true', limit: '2' });
  const res = await doFetch(`${PPT}/cards?${q}`, { headers: { Authorization: `Bearer ${key}` } });
  if (!res.ok) {
    if (res.status === 429) return { ...view(cached, usdEur, true), quota: true };
    throw new HttpError(502, `cote gradée indisponible (HTTP ${res.status})`);
  }
  const body = await res.json();
  const list = Array.isArray(body?.data) ? body.data : body?.data ? [body.data] : [];
  const doc = toDoc(id, pickCard(list, id, card.localId));
  await col.replaceOne({ _id: id }, doc, { upsert: true });
  return view(doc, usdEur, true);
}
