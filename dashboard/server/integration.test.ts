// Tests d'intégration sur un vrai MongoDB (CI : conteneur mongo). Ignorés si MONGODB_URI_TEST n'est pas défini.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import type { Db } from 'mongodb';

const URI = process.env.MONGODB_URI_TEST;
const skip = !URI && 'MONGODB_URI_TEST non défini';
let db: Db;

const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

before(async () => {
  if (skip) return;
  process.env.MONGODB_URI = URI;
  process.env.MONGODB_DB = `pokeinvest_test_${process.pid}`;
  process.env.SESSION_SECRET = 'x'.repeat(40);
  const { getDb } = await import('./db.js');
  db = await getDb();
  await db.dropDatabase();
});

after(async () => {
  if (skip) return;
  await db.dropDatabase();
  (await import('./db.js')).closeDb();
});

/** Appelle un handler Vercel avec une fausse requête et renvoie { status, body }. */
async function call(mod: string, method: string, opts: { query?: any; body?: any; user?: string; cookie?: string } = {}) {
  const h = (await import(mod)).default;
  const { signSession } = await import('./auth.js');
  const req: any = Readable.from(opts.body ? [Buffer.from(JSON.stringify(opts.body))] : []);
  const cookie = opts.cookie ?? (opts.user ? `pi_session=${signSession(opts.user)}` : '');
  Object.assign(req, { method, query: opts.query || {}, headers: cookie ? { cookie } : {} });
  let status = 0; let raw = '';
  const headers: Record<string, any> = {};
  const res: any = {
    setHeader(k: string, v: any) { headers[k.toLowerCase()] = v; }, getHeader(k: string) { return headers[k.toLowerCase()]; },
    set statusCode(s: number) { status = s; }, get statusCode() { return status; }, end(b?: string) { raw = b || ''; },
  };
  await h(req, res);
  return { status, headers, body: raw ? JSON.parse(raw) : null };
}

test('migration des fichiers puis API complète', { skip }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pi-'));
  mkdirSync(join(dir, 'market'));
  writeFileSync(join(dir, 'watchlist.json'), JSON.stringify([{ id: 'sv03.5-199', nom: 'Charizard', achat: 250, alerte: 15 }]));
  writeFileSync(join(dir, 'prices.csv'), `date,card_id,source,metric,price,currency\n${today},sv03.5-199,cardmarket,trend,291.05,EUR\n${today},sv03.5-199,tcgplayer,market-holofoil,330.00,USD\n`);
  writeFileSync(join(dir, 'alerts.csv'), `date,card_id,type,price,variation_pct,message\n${today},sv03.5-199,HAUSSE,291.05,18.2,"📈 Charizard"\n`);
  writeFileSync(join(dir, 'market.json'), JSON.stringify({ date: today, minPrice: 10, usdEur: 0.86, cards: [
    { id: 'sv03.5-199', name: 'Charizard ex', set: 'sv03.5', setName: '151', cm: { trend: 291.05, avg30: 260 }, updated: today },
    { id: 'swsh7-215', name: 'Umbreon VMAX', set: 'swsh7', setName: 'Evolving Skies', cm: { trend: 1934 }, updated: today },
  ] }));
  writeFileSync(join(dir, 'market', `${today.slice(0, 7)}.csv`), `date,card_id,trend\n${today},sv03.5-199,291.05\n${today},swsh7-215,1934.00\n`);

  const sync = await import('../scripts/sync.js');
  const m: any = await sync.migrate(db, dir);
  assert.equal(m.watchlistAdded, 1);
  assert.equal(m.market.upserted, 2);
  assert.equal((await sync.migrate(db, dir) as any).watchlistAdded, 0, 'migration idempotente');

  // routes publiques
  assert.equal((await call('../api/health.js', 'GET')).body.db, true);
  const market = await call('../api/market.js', 'GET');
  assert.equal(market.status, 200);
  assert.equal(market.body.cards.length, 2);
  assert.equal(market.body.usdEur, 0.86);
  assert.equal(market.body.history.length, 2);
  const hist = await call('../api/history/[id].js', 'GET', { query: { id: 'sv03.5-199' } });
  assert.equal(hist.body.prices.length, 2);

  // routes privées : session obligatoire, signature vérifiée
  assert.equal((await call('../api/dashboard.js', 'GET')).status, 401);
  assert.equal((await call('../api/dashboard.js', 'GET', { cookie: 'pi_session=faux.jeton' })).status, 401);
  assert.equal((await call('../api/auth/[action].js', 'GET', { query: { action: 'me' } })).body.user, null);

  // premier compte : récupère l'ancienne watchlist partagée
  const { onLogin } = await import('./services.js');
  assert.deepEqual(await onLogin(db, { _id: 'discord:1', name: 'Clem' }), { created: true, claimed: 1 });
  assert.deepEqual(await onLogin(db, { _id: 'discord:2', name: 'Pote' }), { created: true, claimed: 0 });
  assert.equal((await call('../api/auth/[action].js', 'GET', { query: { action: 'me' }, user: 'discord:1' })).body.user.name, 'Clem');

  const dash = await call('../api/dashboard.js', 'GET', { user: 'discord:1' });
  assert.equal(dash.status, 200);
  assert.equal(dash.body.watchlist[0].id, 'sv03.5-199');
  assert.equal(dash.body.watchlist[0].achat, 250);
  assert.equal(dash.body.prices.length, 2);
  assert.equal(dash.body.alerts.length, 1);

  // chaque utilisateur a sa propre watchlist
  assert.equal((await call('../api/dashboard.js', 'GET', { user: 'discord:2' })).body.watchlist.length, 0);
  const add = await call('../api/watchlist/index.js', 'POST', { user: 'discord:2', body: { id: 'swsh7-215', nom: 'Umbreon', achat: 1800 } });
  assert.equal(add.status, 201);
  assert.equal((await call('../api/watchlist/index.js', 'POST', { user: 'discord:2', body: { id: 'x' } })).status, 400);
  assert.equal((await call('../api/dashboard.js', 'GET', { user: 'discord:1' })).body.watchlist.length, 1, 'pas de fuite entre comptes');
  const edit = await call('../api/watchlist/[id].js', 'PATCH', { user: 'discord:2', query: { id: 'swsh7-215' }, body: { achat: 1750, prixMax: 1500 } });
  assert.equal(edit.body.achat, 1750);
  assert.equal((await call('../api/watchlist/[id].js', 'PATCH', { user: 'discord:1', query: { id: 'swsh7-215' }, body: { achat: 1 } })).status, 404);

  // la collecte de nuit voit les cartes de tout le monde, sans doublon
  await call('../api/watchlist/index.js', 'POST', { user: 'discord:2', body: { id: 'sv03.5-199' } });
  const outAll = mkdtempSync(join(tmpdir(), 'pi-all-'));
  await sync.exportFiles(db, outAll);
  assert.deepEqual(JSON.parse(readFileSync(join(outAll, 'watchlist.json'), 'utf8')).map((w: any) => w.id).sort(), ['sv03.5-199', 'swsh7-215']);

  assert.equal((await call('../api/watchlist/[id].js', 'DELETE', { user: 'discord:2', query: { id: 'swsh7-215' } })).status, 200);
  assert.equal((await call('../api/watchlist/[id].js', 'DELETE', { user: 'discord:2', query: { id: 'swsh7-215' } })).status, 404);

  // déconnexion : cookie effacé
  const out1 = await call('../api/auth/[action].js', 'POST', { query: { action: 'logout' }, user: 'discord:1' });
  assert.match(String(out1.headers['set-cookie']), /pi_session=; .*Max-Age=0/);

  // taux de drop : toutes les cartes d'une extension suivie, prix même sous 10 €
  writeFileSync(join(dir, 'setcards.json'), JSON.stringify({ cards: [
    { id: 'sv10-200', set: 'sv10', name: 'A', rarity: 'Special illustration rare', trend: 100, updated: today },
    { id: 'sv10-001', set: 'sv10', name: 'B', rarity: 'Common', trend: 0.05, updated: today },
  ] }));
  assert.equal((await sync.importFiles(db, dir) as any).setcards, 2);
  const list = await call('../api/pullrates/index.js', 'GET');
  assert.equal(list.body.sets.length, 22);
  assert.ok(list.body.sets.find((s: any) => s.set === 'sv10').evPerPack > 0);
  const one = await call('../api/pullrates/[set].js', 'GET', { query: { set: 'sv10' } });
  assert.equal(one.body.cards.length, 2);
  assert.equal((await call('../api/pullrates/[set].js', 'GET', { query: { set: 'base1' } })).status, 404);

  // export pour les jobs Java
  const out = mkdtempSync(join(tmpdir(), 'pi-out-'));
  await sync.exportFiles(db, out);
  assert.equal(JSON.parse(readFileSync(join(out, 'watchlist.json'), 'utf8'))[0].id, 'sv03.5-199');
  assert.match(readFileSync(join(out, 'prices.csv'), 'utf8'), /sv03\.5-199,cardmarket,trend,291\.05,EUR/);
  assert.equal(JSON.parse(readFileSync(join(out, 'market.json'), 'utf8')).cards.length, 2);
  assert.equal(JSON.parse(readFileSync(join(out, 'setcards.json'), 'utf8')).cards.length, 2);
});
