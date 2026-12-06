import { getDb } from '../../server/db.js';
import { HttpError, handler, jsonBody, param, send } from '../../server/http.js';
import {
  SESSION_COOKIE, STATE_COOKIE, appUrl, avatarUrl, cookies, currentUser, discordIdentity, loginUrl, newState, requireUser, setCookie,
  signSession,
} from '../../server/auth.js';
import { me, onLogin, saveTrainer } from '../../server/services.js';

/**
 * /api/auth/login    → redirige vers Discord
 * /api/auth/callback → retour de Discord : crée la session puis revient sur le site
 * /api/auth/me       → utilisateur connecté (ou null)
 * /api/auth/logout   → supprime la session (POST)
 * /api/auth/profile  → enregistre le profil de dresseur { type, pokemon } (POST)
 */
export default handler({
  GET: async (req, res) => {
    const action = param(req, 'action');
    if (action === 'login') {
      // le cookie « state » est lié au domaine : on démarre toujours la connexion sur l'adresse officielle (APP_URL),
      // sinon un visiteur arrivé par une autre adresse du site revient de Discord sans ce cookie
      const canonical = process.env.APP_URL ? new URL(process.env.APP_URL).host : null;
      const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
      if (canonical && host && host !== canonical) {
        res.statusCode = 302;
        res.setHeader('Location', `${appUrl(req)}/api/auth/login`);
        return void res.end();
      }
      const state = newState();
      setCookie(res, STATE_COOKIE, state, 600);
      res.statusCode = 302;
      res.setHeader('Location', loginUrl(req, state));
      return void res.end();
    }
    if (action === 'callback') {
      const code = param(req, 'code');
      const state = param(req, 'state');
      if (!code || !state || state !== cookies(req)[STATE_COOKIE]) throw new HttpError(400, 'connexion expirée ou invalide, réessaie');
      const u = await discordIdentity(req, code);
      const uid = `discord:${u.id}`;
      await onLogin(await getDb(), { _id: uid, name: u.global_name || u.username, avatar: avatarUrl(u) });
      setCookie(res, STATE_COOKIE, '', 0);
      setCookie(res, SESSION_COOKIE, signSession(uid), 30 * 86_400);
      res.statusCode = 302;
      res.setHeader('Location', `${appUrl(req)}/`);
      return void res.end();
    }
    if (action === 'me') return send(res, 200, await me(await getDb(), currentUser(req)));
    throw new HttpError(404, 'action inconnue');
  },
  POST: async (req, res) => {
    if (param(req, 'action') === 'profile') return send(res, 200, await saveTrainer(await getDb(), requireUser(req), await jsonBody(req)));
    if (param(req, 'action') !== 'logout') throw new HttpError(404, 'action inconnue');
    setCookie(res, SESSION_COOKIE, '', 0);
    send(res, 200, { ok: true });
  },
});
