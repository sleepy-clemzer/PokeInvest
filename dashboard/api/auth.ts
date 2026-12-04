import { handler, requireAccess, send } from '../server/http.js';

/** GET /api/auth : vérifie le code d'accès (Authorization: Bearer <code>). */
export default handler({
  GET: async (req, res) => {
    requireAccess(req);
    send(res, 200, { ok: true });
  },
});
