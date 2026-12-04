import { getDb } from '../../server/db.js';
import { handler, jsonBody, send } from '../../server/http.js';
import { requireUser } from '../../server/auth.js';
import { addToWatchlist } from '../../server/services.js';

/** POST /api/watchlist { id, nom?, achat?, alerte?, prixMax? } : suivre une carte (privé). */
export default handler({
  POST: async (req, res) => {
    const user = requireUser(req);
    const out = await addToWatchlist(await getDb(), user, await jsonBody(req));
    send(res, out.status === 'created' ? 201 : 200, out);
  },
});
