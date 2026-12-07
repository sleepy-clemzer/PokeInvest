// Prix des cartes japonaises « pures » : PokemonPriceTracker (TCGplayer, cartes japonaises uniquement), converti en euros.
// Cardmarket mélange sur une même fiche les versions japonaise, coréenne et chinoise : sa tendance est souvent bien
// plus basse que le prix filtré « japonais ». On relève donc seulement les cartes japonaises présentes dans les classeurs,
// dans la limite de JP_CREDITS crédits par jour (1 crédit par carte une fois sa fiche PPT connue).
import type { Db } from 'mongodb';
import { COLLECTIONS as C, type JpPriceDoc } from '../server/model.js';
import * as repo from '../server/repo.js';
import { createRequire } from 'node:module';
const JP: { sets: { id: string; official?: number }[] } = createRequire(import.meta.url)('../shared/jp-sets.json');

const PPT = 'https://www.pokemonpricetracker.com/api/v2';
const REFRESH_DAYS = 2;   // une carte est re-relevée au plus tous les 2 jours
const SETS_DAYS = 7;      // liste des sets japonais PPT en cache une semaine
type Fetch = typeof fetch;

async function getJson(f: Fetch, url: string, key: string) {
  const r = await f(url, { headers: { Authorization: `Bearer ${key}` } });
  if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status} ${url.replace(PPT, '')}`), { status: r.status });
  return r.json() as Promise<any>;
}

/** « 142/103 » → 142 ; « 001 » → 1 ; « TG05 » → « TG05 ». */
export const numKey = (s: string) => { const n = String(s).split('/')[0].trim(); return /^\d+$/.test(n) ? String(Number(n)) : n.toUpperCase(); };
/** Code du set japonais au début du nom PPT : « M6a: MEGA Expansion 30th Celebration » → « m6a ». */
export const setCode = (name: string) => (name.includes(':') ? name.split(':')[0].trim().toLowerCase() : null);

/** Prix en dollars d'une fiche PPT : prix « market », sinon celui de la première variante. */
export function usdOf(card: any): number | null {
  const m = card?.prices?.market;
  if (typeof m === 'number' && m > 0) return m;
  for (const v of Object.values(card?.variants ?? {}) as any[]) if (typeof v?.marketPrice === 'number' && v.marketPrice > 0) return v.marketPrice;
  return null;
}

async function pptSets(db: Db, f: Fetch, key: string, force = false): Promise<Record<string, number>> {
  const meta: any = await db.collection(C.meta).findOne({ _id: 'pptJaSets' } as any);
  if (!force && meta?.at && Date.now() - Date.parse(meta.at) < SETS_DAYS * 864e5) return meta.sets;
  const sets: Record<string, number> = {};
  for (let offset = 0; offset < 2000; offset += 200) {
    const j = await getJson(f, `${PPT}/sets?language=japanese&limit=200&offset=${offset}`, key);
    const page = j.data ?? [];
    for (const s of page) { const c = setCode(s.name); if (c && !(c in sets)) sets[c] = s.tcgPlayerNumericId; }
    if (page.length < 200) break;
  }
  console.log(`sets PPT japonais : ${Object.keys(sets).length} codes (ex. ${Object.keys(sets).slice(0, 8).join(', ')})`);
  if (Object.keys(sets).length) await db.collection(C.meta).updateOne({ _id: 'pptJaSets' } as any, { $set: { sets, at: new Date().toISOString() } }, { upsert: true });
  return sets;
}

export async function refreshJpPrices(db: Db, f: Fetch, key: string, budget: number) {
  const usdEur = (await repo.marketMeta(db))?.usdEur ?? null;
  if (!usdEur) return { error: 'taux USD→EUR inconnu' };
  const owned: string[] = await db.collection(C.owned).distinct('card', { card: { $regex: '^ja\\.' } });
  if (!owned.length) return { cards: 0 };
  const col = db.collection<JpPriceDoc>(C.jpprices);
  const known = new Map((await col.find({ _id: { $in: owned } }).toArray()).map((d) => [d._id, d]));
  const fresh = (d?: JpPriceDoc) => d?.at && (d.eur != null || d.tcgPlayerId) && Date.now() - Date.parse(d.at) < REFRESH_DAYS * 864e5;
  // jamais relevées d'abord (les plus chères en tête, d'après Cardmarket), puis les plus anciennes
  const trend = new Map((await db.collection(C.setcards).find({ _id: { $in: owned } } as any, { projection: { trend: 1 } }).toArray()).map((d: any) => [d._id, d.trend ?? 0]));
  const hasPrice = (c: string) => (known.get(c)?.eur != null ? 1 : 0);
  const todo = owned.filter((c) => !fresh(known.get(c))).sort((a, b) =>
    hasPrice(a) - hasPrice(b)
    || (hasPrice(a) ? String(known.get(a)?.at ?? '').localeCompare(String(known.get(b)?.at ?? '')) : (trend.get(b) ?? 0) - (trend.get(a) ?? 0)));
  let spent = 0, done = 0, missing = 0, unknownSet = 0;
  let sets: Record<string, number> | null = null; let refetched = false; const probed = new Set<string>();
  for (const id of todo) {
    if (spent >= budget) break;
    const raw = id.slice(3); const cut = raw.lastIndexOf('-');
    const code = raw.slice(0, cut).toLowerCase(), local = raw.slice(cut + 1);
    const prev = known.get(id);
    try {
      let card: any = null;
      if (prev?.tcgPlayerId) {
        const j = await getJson(f, `${PPT}/cards?language=japanese&tcgPlayerId=${prev.tcgPlayerId}&limit=1`, key); spent += 1;
        card = j.data?.[0] ?? null;
      } else {
        if (!sets) { sets = await pptSets(db, f, key); spent += 1; }
        if (!(code in sets) && !refetched) { sets = await pptSets(db, f, key, true); spent += 1; refetched = true; }
        if (!(code in sets) && !probed.has(code)) {
          // set absent de la liste PPT (sets récents) : on le retrouve par une carte « n°/total officiel »
          probed.add(code);
          const off = JP.sets.find((x) => x.id.toLowerCase() === code)?.official;
          const j = await getJson(f, `${PPT}/cards?language=japanese&search=${encodeURIComponent(off ? `${local}/${off}` : local)}&limit=5`, key); spent += 5;
          const hit = (j.data ?? []).find((c: any) => setCode(String(c.setName ?? '')) === code);
          if (hit) {
            sets[code] = hit.setId;
            await db.collection(C.meta).updateOne({ _id: 'pptJaSets' } as any, { $set: { [`sets.${code}`]: hit.setId } }, { upsert: true });
          }
        }
        const setId = sets[code];
        if (!setId) { console.log(`set PPT introuvable pour ${id} (code « ${code} »)`); unknownSet++; continue; }
        {
          // « n°/total » exact d'abord (1 crédit), puis le numéro seul (3 crédits)
          const off = JP.sets.find((x) => x.id.toLowerCase() === code)?.official;
          const tries: [string, number][] = [...(off ? [[`${local}/${off}`, 1] as [string, number]] : []), [local, 3], ...(numKey(local) !== local ? [[numKey(local), 3] as [string, number]] : [])];
          for (const [q, lim] of tries) {
            const j = await getJson(f, `${PPT}/cards?language=japanese&setId=${setId}&search=${encodeURIComponent(q)}&limit=${lim}`, key); spent += lim;
            card = (j.data ?? []).find((c: any) => numKey(c.cardNumber) === numKey(local)) ?? null;
            if (card || spent >= budget) break;
          }
        }
      }
      const usd = card ? usdOf(card) : null;
      const at = new Date().toISOString();
      if (!card) missing++;
      await col.updateOne({ _id: id }, { $set: {
        at, usd, eur: usd != null ? Math.round(usd * usdEur * 100) / 100 : null,
        tcgPlayerId: card?.tcgPlayerId ?? prev?.tcgPlayerId ?? null, setName: card?.setName ?? null,
      } }, { upsert: true });
      done++;
    } catch (e: any) {
      console.error(`PPT ${id} :`, e.message);
      if (e.status === 429 || e.status === 401 || e.status === 403) break;
    }
  }
  return { owned: owned.length, refreshed: done, notFound: missing, unknownSet, credits: spent };
}

if (process.argv[1]?.endsWith('jp-prices.ts')) {
  const { getDb, closeDb } = await import('../server/db.js');
  const key = process.env.PPT_API_KEY;
  if (!key) { console.log('PPT_API_KEY absente : prix japonais non relevés'); process.exit(0); }
  const db = await getDb();
  console.log(JSON.stringify(await refreshJpPrices(db, fetch, key, Number(process.env.JP_CREDITS || 40))));
  await closeDb();
}
