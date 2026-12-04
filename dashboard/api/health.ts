import { getDb, mongoUri } from '../server/db.js';
import { handler, send } from '../server/http.js';

/** GET /api/health : l'API répond-elle, la base est-elle joignable ? (public, sans données) */
export default handler({
  GET: async (_req, res) => {
    const configured = { db: Boolean(mongoUri()), accessCode: Boolean(process.env.ACCESS_CODE) };
    let db = false;
    if (configured.db) {
      try {
        await (await getDb()).command({ ping: 1 });
        db = true;
      } catch { /* base injoignable */ }
    }
    send(res, 200, { ok: true, configured, db });
  },
});
