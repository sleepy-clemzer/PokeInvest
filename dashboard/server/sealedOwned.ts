// Scellé du dresseur : ETB, displays, boosters, UPC… qu'il possède, avec leur valeur du jour.
// Valeur d'un produit : médiane des annonces eBay (VF, sinon VA, sinon toutes), sinon prix TCGplayer ; « ma cote » l'emporte.
import type { Db } from 'mongodb';
import { COLLECTIONS as C, type SealedOwnedDoc } from './model.js';
import { HttpError } from './http.js';
import * as repo from './repo.js';
import { SEALED_TYPES, sealedValue } from '../shared/sealed.js';
import type { SealedDoc } from '../scripts/sealed.js';

const money = (v: unknown) => (v == null || v === '' ? null : Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) < 1_000_000 ? Math.round(Number(v) * 100) / 100 : NaN);

export async function sealedList(db: Db, user: string) {
  const owned = await db.collection<SealedOwnedDoc>(C.sealedowned).find({ user }).sort({ addedAt: 1 }).toArray();
  if (!owned.length) return { items: [], qty: 0, value: 0, buy: 0 };
  const [docs, meta] = await Promise.all([
    db.collection<SealedDoc>(C.sealed).find({ _id: { $in: [...new Set(owned.map((o) => o.set))] } }).toArray(),
    repo.marketMeta(db),
  ]);
  const rate = meta?.usdEur ?? null;
  const bySet = new Map(docs.map((d) => [d._id, d]));
  const items = owned.map((o) => {
    const d = bySet.get(o.set);
    const tp = d?.tcgplayer?.[o.type];
    const row = { tcgplayer: tp?.usd != null && rate ? Math.round(tp.usd * rate * 100) / 100 : null, ebay: d?.ebay?.[o.type] ?? null };
    const market = sealedValue(row);
    const unit = o.price ?? market?.eur ?? null;
    return {
      set: o.set, type: o.type, qty: o.qty, buy: o.buy ?? null, price: o.price ?? null,
      names: d?.names ?? { en: o.set, fr: o.set }, logo: d?.logo ?? null, image: tp?.products?.[0]?.image ?? null,
      market, unit, value: unit != null ? Math.round(unit * o.qty * 100) / 100 : null,
    };
  });
  const sum = (f: (i: (typeof items)[number]) => number | null) => Math.round(items.reduce((a, i) => a + (f(i) ?? 0), 0) * 100) / 100;
  return { items, qty: items.reduce((a, i) => a + i.qty, 0), value: sum((i) => i.value), buy: sum((i) => (i.buy != null ? i.buy * i.qty : null)) };
}

/** { set, type, qty, buy?, price? } : qty 0 retire le produit. */
export async function setSealed(db: Db, user: string, body: any) {
  const set = String(body?.set ?? ''); const type = String(body?.type ?? '');
  if (!/^[\w.-]{1,40}$/.test(set) || !SEALED_TYPES.includes(type)) throw new HttpError(400, 'produit invalide');
  const qty = Number(body?.qty);
  if (!Number.isInteger(qty) || qty < 0 || qty > 999) throw new HttpError(400, 'quantité invalide');
  const col = db.collection<SealedOwnedDoc>(C.sealedowned);
  const _id = `${user}|${set}|${type}`;
  if (qty === 0) { await col.deleteOne({ _id }); return sealedList(db, user); }
  const $set: Partial<SealedOwnedDoc> = { qty };
  for (const k of ['buy', 'price'] as const) {
    if (k in (body ?? {})) { const v = money(body[k]); if (Number.isNaN(v)) throw new HttpError(400, 'prix invalide'); $set[k] = v; }
  }
  await col.updateOne({ _id }, { $set, $setOnInsert: { user, set, type, addedAt: new Date().toISOString() } }, { upsert: true });
  return sealedList(db, user);
}
