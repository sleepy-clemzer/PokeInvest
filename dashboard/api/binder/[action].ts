import { getDb } from '../../server/db.js';
import { HttpError, handler, jsonBody, param, send } from '../../server/http.js';
import { requireUser } from '../../server/auth.js';
import { ofSet, summary, toggle } from '../../server/binder.js';

/**
 * GET  /api/binder/summary        → extensions commencées, nombre de cartes, valeur
 * GET  /api/binder/set?set=sv03.5 → cartes possédées et prix connus d'une extension
 * POST /api/binder/toggle         → { cards: [id…], owned: true|false }
 * (connexion requise : chaque dresseur a son classeur)
 */
export default handler({
  GET: async (req, res) => {
    const user = requireUser(req);
    const action = param(req, 'action');
    if (action === 'summary') return send(res, 200, await summary(await getDb(), user));
    if (action === 'set') return send(res, 200, await ofSet(await getDb(), user, String(param(req, 'set') ?? '')));
    throw new HttpError(404, 'action inconnue');
  },
  POST: async (req, res) => {
    if (param(req, 'action') !== 'toggle') throw new HttpError(404, 'action inconnue');
    send(res, 200, await toggle(await getDb(), requireUser(req), await jsonBody(req)));
  },
});
