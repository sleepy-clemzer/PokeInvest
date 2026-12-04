import { getDb } from '../server/db.js';
import { handler, requireAccess, send } from '../server/http.js';
import { dashboard } from '../server/services.js';

/** GET /api/dashboard : watchlist + 90 jours de prix + alertes 30 jours (privé). */
export default handler({
  GET: async (req, res) => {
    requireAccess(req);
    send(res, 200, await dashboard(await getDb()));
  },
});
