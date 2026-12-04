import { getDb } from '../../server/db.js';
import { HttpError, handler, param, send } from '../../server/http.js';
import { pullRatesSet } from '../../server/services.js';

/** GET /api/pullrates/:set : taux, source et toutes les cartes de l'extension avec leur prix. Public, cache 1 h. */
export default handler({
  GET: async (req, res) => {
    const id = param(req, 'set');
    if (!id || !/^[a-z0-9.-]{2,20}$/i.test(id)) throw new HttpError(400, 'extension invalide');
    send(res, 200, await pullRatesSet(await getDb(), id), 'public, s-maxage=3600, stale-while-revalidate=86400');
  },
});
