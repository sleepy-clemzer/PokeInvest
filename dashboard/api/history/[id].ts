import { getDb } from '../../server/db.js';
import { HttpError, handler, param, send } from '../../server/http.js';
import { isCardId } from '../../server/model.js';
import { cardHistory } from '../../server/services.js';

/** GET /api/history/:id : un an de prix d'une carte (public, en cache 1 h). */
export default handler({
  GET: async (req, res) => {
    const id = param(req, 'id');
    if (!isCardId(id)) throw new HttpError(400, 'id de carte invalide');
    send(res, 200, await cardHistory(await getDb(), id), 'public, s-maxage=3600, stale-while-revalidate=86400');
  },
});
