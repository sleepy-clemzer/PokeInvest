import { getDb } from '../server/db.js';
import { handler, param, send } from '../server/http.js';
import { sealedView } from '../server/sealed.js';
import { market } from '../server/services.js';

/**
 * GET /api/market : cartes ≥ 10 €, taux USD→EUR, 60 jours de prix tendance (public, en cache 1 h).
 * GET /api/market?view=sealed : prix des produits scellés par extension (TCGplayer, eBay France).
 */
export default handler({
  GET: async (req, res) => {
    if (param(req, 'view') === 'sealed') return send(res, 200, await sealedView(await getDb()), 'public, s-maxage=3600, stale-while-revalidate=86400');
    send(res, 200, await market(await getDb()), 'public, s-maxage=3600, stale-while-revalidate=86400');
  },
});
