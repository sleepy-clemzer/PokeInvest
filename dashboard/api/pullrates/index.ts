import { getDb } from '../../server/db.js';
import { handler, send } from '../../server/http.js';
import { pullRatesList } from '../../server/services.js';

/** GET /api/pullrates : extensions documentées (SIR 1 booster sur X, valeur moyenne d'un booster). Public, cache 1 h. */
export default handler({
  GET: async (_req, res) => {
    send(res, 200, await pullRatesList(await getDb()), 'public, s-maxage=3600, stale-while-revalidate=86400');
  },
});
