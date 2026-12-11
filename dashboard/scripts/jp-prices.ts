// Prix des cartes japonaises « pures » : TCGplayer (catégorie Pokémon Japan) via TCGCSV, fichiers JSON publics mis à
// jour chaque jour, sans clé ni quota (https://tcgcsv.com). Cardmarket mélange sur une même fiche les versions japonaise,
// coréenne et chinoise : sa tendance est souvent bien plus basse que le prix filtré « japonais ».
// Un fichier de prix par set : on relève tout le catalogue japonais du site (≈ 2 requêtes par set, 0,3 s entre deux).
import type { Db } from 'mongodb';
import { createRequire } from 'node:module';
import { COLLECTIONS as C, type JpPriceDoc } from '../server/model.js';
import * as repo from '../server/repo.js';
import { jpKey, numKey } from '../shared/jpkey.js';
import { enName } from '../shared/jpname.js';

const JP: { sets: { id: string }[] } = createRequire(import.meta.url)('../shared/jp-sets.json');
const BASE = process.env.TCGCSV || 'https://tcgcsv.com/tcgplayer/85';   // 85 = Pokémon Japan chez TCGplayer
const UA = { headers: { 'User-Agent': 'DresseurCapital/1.0 (+https://github.com/sleepy-clemzer/PokeInvest)' } };
const PAUSE = 300;
type Fetch = typeof fetch;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export { jpKey, numKey };
/** Code du set : abréviation TCGplayer, sinon début du nom (« M6a: MEGA Expansion… » → « m6a »). */
export const groupCode = (g: { abbreviation?: string; name: string }) =>
  (g.abbreviation?.trim() || (g.name.includes(':') ? g.name.split(':')[0] : '')).trim().toLowerCase() || null;

/** Prix d'un produit TCGplayer : prix « market » de la meilleure ligne (holo d'abord), sinon prix médian. */
export function usdOf(rows: any[]): number | null {
  const ok = rows.filter((r) => (r.marketPrice ?? r.midPrice) > 0);
  if (!ok.length) return null;
  const best = ok.find((r) => /holo/i.test(r.subTypeName ?? '')) ?? ok[0];
  return Math.round(Number(best.marketPrice ?? best.midPrice) * 100) / 100;
}

/** Cartes d'un set : numéro → produit (la version « simple » si plusieurs produits portent le même numéro). */
export function cardsOf(products: any[]) {
  const out = new Map<string, any>();
  for (const p of products) {
    const num = p.extendedData?.find((e: any) => e.name === 'Number')?.value;
    if (!num) continue; // boosters, displays…
    const k = numKey(num); const prev = out.get(k);
    if (!prev || (/\(/.test(prev.name) && !/\(/.test(p.name))) out.set(k, p);
  }
  return out;
}

async function getJson(f: Fetch, url: string) {
  const r = await f(url, UA);
  if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status} ${url}`), { status: r.status });
  return (await r.json() as any).results ?? [];
}

export async function refreshJpPrices(db: Db, f: Fetch, pause = PAUSE) {
  const usdEur = (await repo.marketMeta(db))?.usdEur ?? null;
  if (!usdEur) return { error: 'taux USD→EUR inconnu' };
  const groups = await getJson(f, `${BASE}/groups`);
  const byCode = new Map<string, any>();
  for (const g of groups) { const c = groupCode(g); if (c && !byCode.has(c)) byCode.set(c, g); }
  const at = new Date().toISOString();
  let sets = 0, cards = 0; const missing: string[] = [];
  for (const s of JP.sets) {
    // « SM5p » chez TCGdex = « SM5+ » chez TCGplayer
    const c = s.id.toLowerCase(); const g = byCode.get(c) ?? byCode.get(c.replace(/p$/, '+'));
    if (!g) { missing.push(s.id); continue; }
    try {
      const products = await getJson(f, `${BASE}/${g.groupId}/products`); await sleep(pause);
      const prices = await getJson(f, `${BASE}/${g.groupId}/prices`); await sleep(pause);
      const byProduct = new Map<number, any[]>();
      for (const p of prices) byProduct.set(p.productId, [...(byProduct.get(p.productId) ?? []), p]);
      const ops = [];
      for (const [num, p] of cardsOf(products)) {
        // nom anglais toujours gardé (traduction des cartes japonaises), prix quand il existe
        const usd = usdOf(byProduct.get(p.productId) ?? []);
        const doc: Omit<JpPriceDoc, '_id'> = { set: `ja.${s.id}`, at, usd, eur: usd != null ? Math.round(usd * usdEur * 100) / 100 : null, tcgPlayerId: String(p.productId), setName: g.name, en: enName(p.name) };
        ops.push({ updateOne: { filter: { _id: `ja.${s.id}-${num}` }, update: { $set: doc }, upsert: true } });
      }
      if (ops.length) await db.collection<JpPriceDoc>(C.jpprices).bulkWrite(ops as any, { ordered: false });
      sets++; cards += ops.filter((o: any) => o.updateOne.update.$set.eur != null).length;
    } catch (e: any) { console.error(`TCGCSV ${s.id} :`, e.message); }
  }
  return { sets, cards, sansCorrespondance: missing.length, exemples: missing.slice(0, 10) };
}

if (process.argv[1]?.endsWith('jp-prices.ts')) {
  const { getDb, closeDb } = await import('../server/db.js');
  const db = await getDb();
  console.log(JSON.stringify(await refreshJpPrices(db, fetch)));
  await closeDb();
}
