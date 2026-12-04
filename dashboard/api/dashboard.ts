import { getDb } from '../server/db.js';
import { handler, send } from '../server/http.js';
import { requireUser } from '../server/auth.js';
import { dashboard } from '../server/services.js';

/** GET /api/dashboard : watchlist + 90 jours de prix + alertes 30 jours (privé). */
export default handler({
  GET: async (req, res) => {
    const user = requireUser(req);
    send(res, 200, await dashboard(await getDb(), user));
  },
});
