import { getDb } from '../server/db.js';
import { handler, send } from '../server/http.js';
import { market } from '../server/services.js';

/** GET /api/market : cartes ≥ 10 €, taux USD→EUR, 60 jours de prix tendance (public, en cache 1 h). */
export default handler({
  GET: async (_req, res) => {
    send(res, 200, await market(await getDb()), 'public, s-maxage=3600, stale-while-revalidate=86400');
  },
});
