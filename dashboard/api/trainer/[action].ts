import { getDb } from '../../server/db.js';
import { HttpError, handler, jsonBody, param, send } from '../../server/http.js';
import { requireUser } from '../../server/auth.js';
import { history, ofCards, ofSet, setCopy, summary, toggle } from '../../server/binder.js';
import { graded } from '../../server/graded.js';
import { sealedList, setSealed } from '../../server/sealedOwned.js';
import { cardStatus, profile, pushKey, saveSettings, setPush, setTrade, trades } from '../../server/trainer.js';

/**
 * Tout ce qui concerne un dresseur connecté, dans une seule fonction Vercel :
 *   GET  binder        → classeur : extensions commencées, nombre de cartes, valeur
 *   GET  binder-history → valeur du classeur jour par jour, plus-values depuis l'ajout
 *   GET  binder-set    → ?set=sv03.5 : cartes possédées et prix connus d'une extension
 *   POST binder-cards  → { cards: [id…] } : possédées et prix connus (Focus Pokémon, toutes extensions)
 *   POST binder-toggle → { cards: [id…], owned, total? }
 *   GET  card          → ?id=sv03.5-199 : possédée (version, cote), en double, recherchée
 *   POST copy          → { card, variant, priceAuto, price } : version possédée et cote
 *   GET  graded      → ?id=base1-4 : cote PSA 10 / PSA 9 (eBay via PokemonPriceTracker), en cache une semaine
 *   GET  sealed        → mon scellé (ETB, displays…) : quantités et valeur du jour
 *   POST sealed        → { set, type, qty, buy?, price? } (qty 0 = retirer)
 *   GET  trades        → mes doubles, mes recherches, échanges possibles
 *   POST trade         → { card, kind: double|wanted, on, name, image }
 *   GET  profile       → ?id=discord:… : profil public (badges, classeur, quiz)
 *   POST settings      → { showValue }
 *   GET  push-key      → clé publique des notifications
 *   POST push          → { subscription, on }
 */
export default handler({
  GET: async (req, res) => {
    const action = param(req, 'action');
    if (action === 'push-key') return send(res, 200, pushKey());
    const user = requireUser(req);
    const db = await getDb();
    if (action === 'binder') return send(res, 200, await summary(db, user));
    if (action === 'binder-history') return send(res, 200, await history(db, user));
    if (action === 'binder-set') return send(res, 200, await ofSet(db, user, String(param(req, 'set') ?? '')));
    if (action === 'card') return send(res, 200, await cardStatus(db, user, String(param(req, 'id') ?? '')));
    if (action === 'graded') return send(res, 200, await graded(db, String(param(req, 'id') ?? '')));
    if (action === 'trades') return send(res, 200, await trades(db, user));
    if (action === 'sealed') return send(res, 200, await sealedList(db, user));
    if (action === 'profile') return send(res, 200, await profile(db, user, String(param(req, 'id') || user)));
    throw new HttpError(404, 'action inconnue');
  },
  POST: async (req, res) => {
    const action = param(req, 'action');
    const user = requireUser(req);
    const db = await getDb();
    const body = await jsonBody(req);
    if (action === 'binder-cards') return send(res, 200, await ofCards(db, user, body));
    if (action === 'binder-toggle') return send(res, 200, await toggle(db, user, body));
    if (action === 'trade') return send(res, 200, await setTrade(db, user, body));
    if (action === 'copy') return send(res, 200, await setCopy(db, user, body));
    if (action === 'settings') return send(res, 200, await saveSettings(db, user, body));
    if (action === 'push') return send(res, 200, await setPush(db, user, body));
    if (action === 'sealed') return send(res, 200, await setSealed(db, user, body));
    throw new HttpError(404, 'action inconnue');
  },
});
