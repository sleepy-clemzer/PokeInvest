// Benchmark des produits scellés (boosters, ETB, displays, UPC…) des extensions récentes, une fois par jour.
//   TCGdex          : liste des extensions (noms anglais et français, date, logo), gratuit.
//   TCGplayer       : prix du marché américain via PokemonPriceTracker (PPT_API_KEY), dans la limite de SEALED_CREDITS par jour.
//   eBay France     : annonces « achat immédiat » neuves en cours, via l'API Browse (EBAY_CLIENT_ID, EBAY_CLIENT_SECRET).
// Lancé par .github/workflows/market.yml. Sans clé, l'étape correspondante est simplement sautée.
import type { Db } from 'mongodb';
import { COLLECTIONS as C } from '../server/model.js';
import * as repo from '../server/repo.js';
import { type Group, groupListings, productType, setKey } from '../shared/sealed.js';

type Fetch = (url: string, init?: any) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

export interface SealedDoc {
  _id: string; names: { en: string; fr: string }; releaseDate: string | null; logo: string | null; order: number;
  ppt?: { setId: number | null; at: string };
  tcgplayer?: Record<string, { usd: number; products: { name: string; usd: number; url: string | null; image: string | null }[] }>;
  tcgplayerAt?: string;
  ebay?: Record<string, Group>;
  ebayAt?: string; ebayCount?: number;
}

const TCGDEX = 'https://api.tcgdex.net/v2';
const PPT = 'https://www.pokemonpricetracker.com/api/v2';
const EBAY = 'https://api.ebay.com';
/** Extensions suivies : les plus récentes, hors promos, kits et TCG Pocket. */
export const TRACKED = Number(process.env.SEALED_SETS || 24);
const SKIP = /promo|trainer kit|kit du dresseur|mcdonald|energ|jumbo|world championship|futsal|trick or trade|my first battle/i;
const WEEK = 7 * 86400_000;

const getJson = async (f: Fetch, url: string, init?: any) => {
  const r = await f(url, init);
  if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status} ${url.split('?')[0]}`), { status: r.status });
  return r.json();
};

/** Extensions récentes d'après TCGdex, enregistrées (noms, date, logo) dans la collection sealed. */
export async function trackedSets(db: Db, f: Fetch, n = TRACKED) {
  const [en, fr, pocket] = await Promise.all([
    getJson(f, `${TCGDEX}/en/sets`), getJson(f, `${TCGDEX}/fr/sets`).catch(() => []), getJson(f, `${TCGDEX}/en/series/tcgp`).catch(() => ({ sets: [] })),
  ]);
  const excluded = new Set((pocket?.sets ?? []).map((s: any) => s.id));
  const frName = new Map((fr as any[]).map((s) => [s.id, s.name]));
  const list = (en as any[]).filter((s) => !excluded.has(s.id) && !SKIP.test(s.name)).slice(-n).reverse();
  const col = db.collection<SealedDoc>(C.sealed);
  const known = new Map((await col.find({ _id: { $in: list.map((s) => s.id) } }).toArray()).map((d) => [d._id, d]));
  for (const [i, s] of list.entries()) {
    let releaseDate = known.get(s.id)?.releaseDate ?? null;
    if (!releaseDate) releaseDate = (await getJson(f, `${TCGDEX}/en/sets/${encodeURIComponent(s.id)}`).catch(() => null))?.releaseDate ?? null;
    await col.updateOne({ _id: s.id }, { $set: { names: { en: s.name, fr: frName.get(s.id) || s.name }, releaseDate, logo: s.logo ?? null, order: i } }, { upsert: true });
  }
  // les extensions sorties de la liste ne sont plus affichées
  await col.updateMany({ _id: { $nin: list.map((s) => s.id) } }, { $set: { order: -1 } });
  return col.find({ order: { $gte: 0 } }).sort({ order: 1 }).toArray();
}

/** Prix TCGplayer des produits scellés, quelques extensions par jour selon le budget de crédits. */
export async function refreshTcgplayer(db: Db, f: Fetch, key: string, sets: SealedDoc[], budget: number) {
  const col = db.collection<SealedDoc>(C.sealed);
  const auth = { headers: { Authorization: `Bearer ${key}` } };
  // jamais relevées d'abord (les plus récentes en premier), puis les plus anciennes mises à jour
  const queue = [...sets].sort((a, b) => (a.tcgplayerAt ?? '').localeCompare(b.tcgplayerAt ?? '') || a.order - b.order);
  let spent = 0; let done = 0;
  for (const s of queue) {
    if (spent >= budget) break;
    if (s.ppt && s.ppt.setId == null && Date.now() - Date.parse(s.ppt.at) < WEEK) continue; // introuvable récemment
    try {
      let setId = s.ppt?.setId ?? null;
      if (setId == null) {
        const r = await getJson(f, `${PPT}/sets?${new URLSearchParams({ search: s.names.en, limit: '5' })}`, auth);
        spent += r?.metadata?.apiCallsConsumed ?? 1;
        const want = setKey(s.names.en);
        const hit = (r?.data ?? []).find((x: any) => setKey(x.name) === want) ?? (r?.data ?? []).find((x: any) => setKey(x.name).endsWith(want));
        setId = hit?.tcgPlayerNumericId ?? null;
        await col.updateOne({ _id: s._id }, { $set: { ppt: { setId, at: new Date().toISOString() } } });
        if (setId == null) continue;
      }
      const r = await getJson(f, `${PPT}/sealed-products?${new URLSearchParams({ setId: String(setId), fetchAllInSet: 'true' })}`, auth);
      const list: any[] = Array.isArray(r?.data) ? r.data : [];
      spent += r?.metadata?.apiCallsConsumed ?? list.length;
      const byType: NonNullable<SealedDoc['tcgplayer']> = {};
      for (const p of list) {
        const type = productType(p.name ?? '');
        if (!type || !(p.unopenedPrice > 0)) continue;
        const g = (byType[type] ??= { usd: Infinity, products: [] });
        g.usd = Math.min(g.usd, p.unopenedPrice);
        g.products.push({ name: p.name, usd: p.unopenedPrice, url: p.tcgPlayerUrl ?? null, image: p.imageCdnUrl200 ?? p.imageCdnUrl ?? null });
      }
      await col.updateOne({ _id: s._id }, { $set: { tcgplayer: byType, tcgplayerAt: new Date().toISOString() } });
      done++;
    } catch (e: any) {
      console.error(`TCGplayer ${s._id} :`, e.message);
      if (e.status === 429 || e.status === 401 || e.status === 403) break;
    }
  }
  return { sets: done, credits: spent };
}

export async function ebayToken(f: Fetch, id: string, secret: string) {
  const r = await getJson(f, `${EBAY}/identity/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope',
  });
  return r.access_token as string;
}

/** Prix en euros d'une annonce, port compris quand il est fixe. */
export function listingEur(it: any, usdEur: number | null) {
  const conv = (m: any) => (m?.currency === 'EUR' ? Number(m.value) : m?.currency === 'USD' && usdEur ? Number(m.value) * usdEur : NaN);
  const price = conv(it?.price);
  const ship = it?.shippingOptions?.find((o: any) => o.shippingCostType === 'FIXED')?.shippingCost;
  const total = price + (ship ? conv(ship) || 0 : 0);
  return Number.isFinite(total) ? Math.round(total * 100) / 100 : null;
}

/** Annonces eBay France en cours pour chaque extension (une recherche par extension, triées par type). */
export async function refreshEbay(db: Db, f: Fetch, token: string, sets: SealedDoc[], usdEur: number | null) {
  const col = db.collection<SealedDoc>(C.sealed);
  let calls = 0;
  for (const s of sets) {
    const names = [...new Set([s.names.en, s.names.fr])].map((n) => n.replace(/[(),]/g, ' ').trim());
    const q = `pokemon ${names.length > 1 ? `(${names.join(', ')})` : names[0]}`;
    // encodeURIComponent (espaces en %20) plutôt que URLSearchParams (espaces en +)
    const url = `${EBAY}/buy/browse/v1/item_summary/search?q=${encodeURIComponent(q)}&limit=200`
      + `&filter=${encodeURIComponent('buyingOptions:{FIXED_PRICE},conditions:{NEW}')}`;
    try {
      const r = await getJson(f, url, { headers: { Authorization: `Bearer ${token}`, 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_FR', 'Accept-Language': 'fr-FR' } });
      calls++;
      const items = (r?.itemSummaries ?? []).map((it: any) => ({ title: it.title, price: listingEur(it, usdEur), url: it.itemWebUrl }))
        .filter((it: any) => it.price != null);
      await col.updateOne({ _id: s._id }, { $set: { ebay: groupListings(items), ebayAt: new Date().toISOString(), ebayCount: items.length } });
    } catch (e: any) {
      console.error(`eBay ${s._id} :`, e.message);
      if (e.status === 429 || e.status === 401) break;
    }
  }
  return { calls };
}

export async function collectSealed(db: Db, f: Fetch, env: Record<string, string | undefined> = process.env) {
  const sets = await trackedSets(db, f);
  const usdEur = (await repo.marketMeta(db))?.usdEur ?? null;
  const out: Record<string, unknown> = { sets: sets.length };
  if (env.PPT_API_KEY) out.tcgplayer = await refreshTcgplayer(db, f, env.PPT_API_KEY, sets, Number(env.SEALED_CREDITS || 50));
  else out.tcgplayer = 'PPT_API_KEY absente';
  if (env.EBAY_CLIENT_ID && env.EBAY_CLIENT_SECRET) {
    try {
      out.ebay = await refreshEbay(db, f, await ebayToken(f, env.EBAY_CLIENT_ID, env.EBAY_CLIENT_SECRET), sets, usdEur);
    } catch (e) {
      // clés refusées (401) ou API indisponible : on garde les prix TCGplayer
      out.ebay = `eBay indisponible : ${(e as Error).message}`;
      console.error(out.ebay);
    }
  } else out.ebay = 'EBAY_CLIENT_ID / EBAY_CLIENT_SECRET absentes';
  await db.collection(C.meta).updateOne({ _id: 'sealed' } as any, { $set: { at: new Date().toISOString() } }, { upsert: true });
  return out;
}

if (process.argv[1]?.endsWith('sealed.ts')) {
  const { getDb, closeDb } = await import('../server/db.js');
  const db = await getDb();
  console.log(JSON.stringify(await collectSealed(db, fetch as any)));
  await closeDb();
}
