import { getDb } from '../../server/db.js';
import { handler, jsonBody, requireAccess, send } from '../../server/http.js';
import { addToWatchlist } from '../../server/services.js';

/** POST /api/watchlist { id, nom?, achat?, alerte?, prixMax? } : suivre une carte (privé). */
export default handler({
  POST: async (req, res) => {
    requireAccess(req);
    const out = await addToWatchlist(await getDb(), await jsonBody(req));
    send(res, out.status === 'created' ? 201 : 200, out);
  },
});
