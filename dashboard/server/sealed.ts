// Page « Scellé » : prix des produits scellés par extension et par type, en euros.
import type { Db } from 'mongodb';
import { COLLECTIONS as C } from './model.js';
import * as repo from './repo.js';
import type { SealedDoc } from '../scripts/sealed.js';

const eur = (usd: number | null | undefined, rate: number | null) => (usd != null && rate ? Math.round(usd * rate * 100) / 100 : null);

export async function sealedView(db: Db) {
  const [docs, meta, run] = await Promise.all([
    db.collection<SealedDoc>(C.sealed).find({ order: { $gte: 0 } }).sort({ order: 1 }).toArray(),
    repo.marketMeta(db),
    db.collection<{ _id: string; at?: string }>(C.meta).findOne({ _id: 'sealed' }),
  ]);
  const rate = meta?.usdEur ?? null;
  return {
    at: run?.at ?? null, usdEur: rate,
    sets: docs.map((d) => {
      const types = new Set([...Object.keys(d.tcgplayer ?? {}), ...Object.keys(d.ebay ?? {})]);
      return {
        id: d._id, names: d.names, releaseDate: d.releaseDate, logo: d.logo,
        tcgplayerAt: d.tcgplayerAt ?? null, ebayAt: d.ebayAt ?? null,
        rows: [...types].map((type) => {
          const tp = d.tcgplayer?.[type];
          return {
            type,
            tcgplayer: eur(tp?.usd, rate),
            products: (tp?.products ?? []).map((p) => ({ name: p.name, eur: eur(p.usd, rate), url: p.url, image: p.image })),
            ebay: d.ebay?.[type] ?? null,
          };
        }),
      };
    }),
  };
}
