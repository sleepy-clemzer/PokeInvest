import { getDb } from '../../server/db.js';
import { HttpError, handler, jsonBody, param, send } from '../../server/http.js';
import { currentUser, requireUser } from '../../server/auth.js';
import { act, daily, leaderboard, silhouetteOf, type Period } from '../../server/quiz.js';
import { silhouettePng } from '../../server/silhouette.js';
import { parisDate } from '../../shared/quiz.js';

const ARTWORK = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/';
const cache = new Map<number, Buffer>();

/**
 * GET  /api/quiz/daily              → défi du jour (connecté)
 * POST /api/quiz/play               → { index, action: guess|hint|giveup|price, guess?, price? } (connecté)
 * GET  /api/quiz/leaderboard?period → classement day|week|all
 * GET  /api/quiz/img?date&i         → silhouette (PNG noir) d'une question du jour
 */
export default handler({
  GET: async (req, res) => {
    const action = param(req, 'action');
    const today = parisDate();
    if (action === 'daily') return send(res, 200, await daily(await getDb(), requireUser(req), today));
    if (action === 'leaderboard') {
      const p = param(req, 'period');
      const period: Period = p === 'week' || p === 'all' ? p : 'day';
      return send(res, 200, await leaderboard(await getDb(), period, today, currentUser(req)));
    }
    if (action === 'img') {
      const id = await silhouetteOf(await getDb(), String(param(req, 'date')), Number(param(req, 'i')), today);
      let png = cache.get(id);
      if (!png) {
        const r = await fetch(`${ARTWORK}${id}.png`);
        if (!r.ok) throw new HttpError(502, 'image indisponible');
        png = silhouettePng(Buffer.from(await r.arrayBuffer()));
        cache.set(id, png);
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'private, max-age=86400');
      return void res.end(png);
    }
    throw new HttpError(404, 'action inconnue');
  },
  POST: async (req, res) => {
    if (param(req, 'action') !== 'play') throw new HttpError(404, 'action inconnue');
    send(res, 200, await act(await getDb(), requireUser(req), parisDate(), await jsonBody(req)));
  },
});
