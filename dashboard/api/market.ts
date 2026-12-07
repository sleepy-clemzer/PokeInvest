import { getDb } from '../server/db.js';
import { handler, param, send } from '../server/http.js';
import { sealedView } from '../server/sealed.js';
import { market } from '../server/services.js';
import { COLLECTIONS } from '../server/model.js';
import { jpKey } from '../shared/jpkey.js';

/**
 * GET /api/market : cartes ≥ 10 €, taux USD→EUR, 60 jours de prix tendance (public, en cache 1 h).
 * GET /api/market?view=sealed : prix des produits scellés par extension (TCGplayer, eBay France).
 * GET /api/market?view=jp&id=ja.… : prix « japonais seul » d'une carte japonaise (TCGplayer JP via TCGCSV).
 */
export default handler({
  GET: async (req, res) => {
    if (param(req, 'view') === 'jp') {
      const id = String(param(req, 'id') ?? '');
      if (!/^ja\.[\w.-]+$/.test(id)) return send(res, 400, { error: 'id invalide' });
      const d = await (await getDb()).collection(COLLECTIONS.jpprices).findOne({ _id: jpKey(id) } as any, { projection: { eur: 1, usd: 1, at: 1 } });
      return send(res, 200, { id, eur: d?.eur ?? null, usd: d?.usd ?? null, at: d?.at ?? null }, 'public, s-maxage=3600, stale-while-revalidate=86400');
    }
    if (param(req, 'view') === 'sealed') return send(res, 200, await sealedView(await getDb()), 'public, s-maxage=3600, stale-while-revalidate=86400');
    send(res, 200, await market(await getDb()), 'public, s-maxage=3600, stale-while-revalidate=86400');
  },
});
