import { getDb } from '../../server/db.js';
import { HttpError, handler, jsonBody, param, requireAccess, send } from '../../server/http.js';
import { isCardId } from '../../server/model.js';
import { editWatch, unwatch } from '../../server/services.js';

const cardId = (req: Parameters<typeof param>[0]) => {
  const id = param(req, 'id');
  if (!isCardId(id)) throw new HttpError(400, 'id de carte invalide');
  return id;
};

/** PATCH /api/watchlist/:id (achat, alerte, prixMax, nom) et DELETE /api/watchlist/:id (privé). */
export default handler({
  PATCH: async (req, res) => {
    requireAccess(req);
    send(res, 200, await editWatch(await getDb(), cardId(req), await jsonBody(req)));
  },
  DELETE: async (req, res) => {
    requireAccess(req);
    send(res, 200, await unwatch(await getDb(), cardId(req)));
  },
});
