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
  process.env.TCGDEX_API = 'http://127.0.0.1:9/v2'; // pas d'appel réseau vers TCGdex pendant les tests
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
  // et la watchlist de chacun, avec ses propres seuils, pour le bilan Discord du jour
  const subs = JSON.parse(readFileSync(join(outAll, 'subscriptions.json'), 'utf8'));
  const mine = subs.find((x: any) => x.user === 'discord:2' && x.id === 'swsh7-215');
  assert.equal(mine.prixMax, 1500);
  assert.ok(mine.name);
  // bilan déjà publié : la date est gardée en base puis réexportée
  writeFileSync(join(outAll, 'digest-sent.txt'), `${today}\n`);
  await sync.importFiles(db, outAll);
  const again = mkdtempSync(join(tmpdir(), 'pi-digest-'));
  await sync.exportFiles(db, again);
  assert.equal(readFileSync(join(again, 'digest-sent.txt'), 'utf8').trim(), today);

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

test('défi du jour : questions figées, correction serveur, une partie par jour, classement', { skip }, async () => {
  const cards = db.collection('cards');
  await cards.insertMany(Array.from({ length: 8 }, (_, i) => ({
    _id: `quiz-${i}`, name: `Carte ${i}`, set: 'sv01', setName: 'Écarlate et Violet', image: `https://img/${i}`,
    cm: { trend: 20 + i * 10, avg30: 18 + i * 10 }, updated: today,
  })) as any[]);
  await db.collection('users').insertOne({ _id: 'discord:9', name: 'Sacha', avatar: null } as any);

  assert.equal((await call('../api/quiz/[action].js', 'GET', { query: { action: 'daily' } })).status, 401);
  const d1 = await call('../api/quiz/[action].js', 'GET', { query: { action: 'daily' }, user: 'discord:9' });
  assert.equal(d1.status, 200);
  assert.equal(d1.body.questions.length, 10);
  const raw = JSON.stringify(d1.body);
  assert.ok(!/"price":\d/.test(raw) && !/"reveal":\{/.test(raw), 'aucune réponse envoyée avant de jouer');

  // le marché change dans la journée : les questions restent les mêmes
  await cards.deleteMany({ _id: { $in: ['quiz-0', 'quiz-1'] } } as any);
  const d2 = await call('../api/quiz/[action].js', 'GET', { query: { action: 'daily' }, user: 'discord:9' });
  assert.deepEqual(d2.body.questions.map((q: any) => q.card?.id ?? q.image), d1.body.questions.map((q: any) => q.card?.id ?? q.image));

  const day: any = await db.collection('quizdays').findOne({ _id: today } as any);
  const { pokemonById } = await import('../shared/pokedex.js');
  const play = (body: any) => call('../api/quiz/[action].js', 'POST', { query: { action: 'play' }, body, user: 'discord:9' });

  let last: any;
  for (const [i, q] of day.questions.entries()) {
    if (q.kind === 'price') {
      last = await play({ index: i, action: 'price', price: q.card.price });
      assert.equal(last.body.question.result.score, 100);
    } else if (i === 0) {
      assert.equal((await play({ index: i, action: 'guess', guess: 'zzzz' })).body.question.state.wrong, true);
      const h = await play({ index: i, action: 'hint' });
      assert.equal(h.body.question.state.hints[0].kind, 'types');
      last = await play({ index: i, action: 'guess', guess: pokemonById(q.pokemon)!.names.en.toUpperCase() });
      assert.equal(last.body.question.state.status, 'won');
      assert.equal(last.body.question.state.score, 60);
    } else {
      last = await play({ index: i, action: 'giveup' });
      assert.equal(last.body.question.state.status, 'lost');
    }
  }
  assert.equal((await play({ index: 1, action: 'price', price: 5 })).status, 409, 'une seule réponse par question');
  assert.equal(last.body.done, true);
  assert.equal(last.body.total, 60 + 5 * 100);
  assert.match(last.body.share, /^Dresseur Capital #\d+ · 560\/1000\n/);
  assert.equal(last.body.streak, 1);

  const lb = await call('../api/quiz/[action].js', 'GET', { query: { action: 'leaderboard', period: 'week' }, user: 'discord:9' });
  assert.deepEqual(lb.body.rows.map((r: any) => [r.name, r.score, r.me]), [['Sacha', 560, true]]);

  const silIndex = day.questions.findIndex((q: any) => q.kind === 'silhouette');
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
  assert.equal((await call('../api/quiz/[action].js', 'GET', { query: { action: 'img', date: tomorrow, i: String(silIndex) } })).status, 404, 'pas de défi à l’avance');
});

test('profil de dresseur : type et Pokémon préférés', { skip }, async () => {
  await db.collection('users').insertOne({ _id: 'discord:42', name: 'Ondine', avatar: null } as any);
  const post = (body: any, user?: string) => call('../api/auth/[action].js', 'POST', { query: { action: 'profile' }, body, user });
  assert.equal((await post({ type: 'water', pokemon: 121 })).status, 401);
  assert.equal((await post({ type: 'lumière', pokemon: 121 }, 'discord:42')).status, 400);
  assert.equal((await post({ type: 'water', pokemon: 2000 }, 'discord:42')).status, 400);
  assert.equal((await post({ type: 'water', pokemon: 121 }, 'discord:42')).status, 200);
  const me = await call('../api/auth/[action].js', 'GET', { query: { action: 'me' }, user: 'discord:42' });
  assert.deepEqual(me.body.user.trainer, { type: 'water', pokemon: 121 });
});

test('classeur : cartes possédées, progression et valeur', { skip }, async () => {
  await db.collection('setcards').insertMany([
    { _id: 'sv08-100', set: 'sv08', name: 'X', rarity: 'Common', trend: 0.5, updated: today },
    { _id: 'sv08-238', set: 'sv08', name: 'Pikachu ex', rarity: 'Special illustration rare', trend: 420, updated: today },
  ] as any[]);
  const get = (action: string, query: any = {}, user = 'discord:77') => call('../api/trainer/[action].js', 'GET', { query: { action: action === 'summary' ? 'binder' : 'binder-set', ...query }, user });
  const post = (body: any, user = 'discord:77') => call('../api/trainer/[action].js', 'POST', { query: { action: 'binder-toggle' }, body, user });

  assert.equal((await call('../api/trainer/[action].js', 'GET', { query: { action: 'binder' } })).status, 401);
  assert.equal((await post({ cards: ['pas une carte'] })).status, 400);
  assert.equal((await post({ cards: ['sv08-100', 'sv08-238', 'sv08-001'] })).body.count, 3);
  assert.equal((await post({ cards: ['sv08-100'] })).body.count, 3, 'cocher deux fois ne double pas');

  const set = await get('set', { set: 'sv08' });
  assert.deepEqual(set.body.owned.sort(), ['sv08-001', 'sv08-100', 'sv08-238']);
  assert.equal(set.body.prices['sv08-238'], 420);

  const sum = await get('summary');
  assert.equal(sum.body.cards, 3);
  assert.equal(sum.body.value, 420.5);
  assert.deepEqual(sum.body.sets.map((s: any) => [s.set, s.owned, s.priced]), [['sv08', 3, 2]]);

  assert.equal((await post({ cards: ['sv08-238'], owned: false })).body.count, 2);
  assert.equal((await get('summary', {}, 'discord:78')).body.cards, 0, 'chacun son classeur');
});

test('échanges, statut de carte, badges et profil public, notifications', { skip }, async () => {
  await db.collection('users').insertMany([
    { _id: 'discord:501', name: 'Sacha', avatar: null, trainer: { type: 'electric', pokemon: 25 } },
    { _id: 'discord:502', name: 'Pierre', avatar: null },
  ] as any[]);
  const api = (method: string, action: string, user: string | undefined, extra: any = {}) =>
    call('../api/trainer/[action].js', method, { query: { action, ...(extra.query || {}) }, body: extra.body, user });
  const trade = (user: string, card: string, kind: string, on = true) => api('POST', 'trade', user, { body: { card, kind, on, name: card } });

  assert.equal((await api('GET', 'trades', undefined)).status, 401);
  assert.equal((await trade('discord:501', 'x', 'double')).status, 400);
  assert.equal((await trade('discord:501', 'sv03.5-199', 'troc')).status, 400);

  // Sacha a un Dracaufeu en double et cherche un Évoli ; Pierre l'inverse
  const st = await trade('discord:501', 'sv03.5-199', 'double');
  assert.deepEqual([st.body.owned, st.body.double, st.body.wanted], [true, true, false], 'un double est coché dans le classeur');
  await trade('discord:501', 'sv08.5-161', 'wanted');
  await trade('discord:502', 'sv08.5-161', 'double');
  await trade('discord:502', 'sv03.5-199', 'wanted');

  const t = await api('GET', 'trades', 'discord:501');
  assert.equal(t.body.mine.doubles.length, 1);
  assert.equal(t.body.matches.length, 1);
  assert.equal(t.body.matches[0].user.name, 'Pierre');
  assert.equal(t.body.matches[0].mutual, true);
  assert.deepEqual(t.body.matches[0].give.map((c: any) => c.card), ['sv03.5-199']);
  assert.deepEqual(t.body.matches[0].get.map((c: any) => c.card), ['sv08.5-161']);

  const card = await api('GET', 'card', 'discord:502', { query: { id: 'sv08.5-161' } });
  assert.deepEqual([card.body.owned, card.body.double, card.body.wanted], [true, true, false]);

  // profil public : badges, valeur masquée aux autres tant que le réglage est désactivé
  const p = await api('GET', 'profile', 'discord:502', { query: { id: 'discord:501' } });
  assert.equal(p.body.name, 'Sacha');
  assert.equal(p.body.me, false);
  assert.equal(p.body.binder.value, null);
  const got = p.body.badges.filter((b: any) => b.earned).map((b: any) => b.id);
  assert.ok(got.includes('first-card') && got.includes('trader'), got.join(','));
  assert.equal((await api('POST', 'settings', 'discord:501', { body: { showValue: true } })).body.showValue, true);
  assert.notEqual((await api('GET', 'profile', 'discord:502', { query: { id: 'discord:501' } })).body.binder.value, null);
  assert.equal((await api('GET', 'profile', 'discord:502', { query: { id: 'discord:999' } })).status, 404);

  // retirer une recherche fait disparaître l'échange
  await trade('discord:501', 'sv08.5-161', 'wanted', false);
  assert.equal((await api('GET', 'trades', 'discord:501')).body.matches[0].mutual, false);

  // notifications
  assert.equal((await api('GET', 'push-key', undefined)).status, 200);
  assert.equal((await api('POST', 'push', 'discord:501', { body: { subscription: { endpoint: 'http://x' } } })).status, 400);
  const sub = { endpoint: 'https://push.example/abc', keys: { p256dh: 'k', auth: 'a' } };
  assert.equal((await api('POST', 'push', 'discord:501', { body: { subscription: sub } })).body.on, true);
  assert.equal(await db.collection('push').countDocuments({ user: 'discord:501' }), 1);
  await api('POST', 'push', 'discord:501', { body: { subscription: sub, on: false } });
  assert.equal(await db.collection('push').countDocuments({ user: 'discord:501' }), 0);
});

test('rappel du Défi du jour : seulement ceux qui n’ont pas joué, abonnements expirés oubliés', { skip }, async () => {
  const { sendDailyReminders } = await import('../scripts/push-daily.js');
  const date = '2026-12-20';
  await db.collection('push').insertMany([
    { _id: 'https://p/a', user: 'discord:701', sub: { endpoint: 'https://p/a', keys: { p256dh: 'k', auth: 'a' } } },
    { _id: 'https://p/b', user: 'discord:702', sub: { endpoint: 'https://p/b', keys: { p256dh: 'k', auth: 'a' } } },
    { _id: 'https://p/gone', user: 'discord:703', sub: { endpoint: 'https://p/gone', keys: { p256dh: 'k', auth: 'a' } } },
  ] as any[]);
  await db.collection('quiz').insertOne({ _id: `discord:702|${date}`, user: 'discord:702', date, done: true, total: 500, answers: [] } as any);
  const seen: string[] = [];
  const r = await sendDailyReminders(db, async (sub: any, payload: string) => {
    if (sub.endpoint.endsWith('gone')) throw Object.assign(new Error('gone'), { statusCode: 410 });
    seen.push(sub.endpoint);
    assert.match(JSON.parse(payload).url, /tab=quiz&game=daily/);
  }, date);
  assert.deepEqual(seen, ['https://p/a']);
  assert.equal(r.skipped, 1);
  assert.equal(r.removed, 1);
  assert.equal(await db.collection('push').countDocuments({ _id: 'https://p/gone' } as any), 0);
});

test('version possédée et cote : comptées dans la valeur du classeur', { skip }, async () => {
  await db.collection('cards').insertOne({ _id: 'base1-4', name: 'Charizard', set: 'base1', setName: 'Base Set', image: 'x', cm: { trend: 287 }, updated: today } as any);
  const api = (method: string, action: string, extra: any = {}) =>
    call('../api/trainer/[action].js', method, { query: { action, ...(extra.query || {}) }, body: extra.body, user: 'discord:901' });

  assert.equal((await api('POST', 'copy', { body: { card: 'base1-4', variant: 'x y' } })).status, 400);
  assert.equal((await api('POST', 'copy', { body: { card: 'base1-4', price: -5 } })).status, 400);

  // sans version : prix du marché
  await api('POST', 'binder-toggle', { body: { cards: ['base1-4'] } });
  assert.equal((await api('GET', 'binder')).body.value, 287);

  // 1re édition : prix de la version, puis cote saisie (prioritaire)
  await api('POST', 'copy', { body: { card: 'base1-4', variant: 'shadowless|1st-edition', priceAuto: 3096.21 } });
  assert.equal((await api('GET', 'binder')).body.value, 3096.21);
  await api('POST', 'copy', { body: { card: 'base1-4', variant: 'shadowless|1st-edition', priceAuto: 3096.21, price: 8500 } });
  assert.equal((await api('GET', 'binder')).body.value, 8500);

  const status = await api('GET', 'card', { query: { id: 'base1-4' } });
  assert.deepEqual(status.body.copy, { lang: null, variant: 'shadowless|1st-edition', price: 8500, priceAuto: 3096.21 });
  // exemplaire français : 1re édition sans prix automatique, cote saisie
  assert.equal((await api('POST', 'copy', { body: { card: 'base1-4', lang: 'de' } })).status, 400);
  await api('POST', 'copy', { body: { card: 'base1-4', lang: 'fr', variant: '1st-edition', priceAuto: null, price: 4200 } });
  assert.equal((await api('GET', 'binder')).body.value, 4200);
  assert.equal((await api('GET', 'card', { query: { id: 'base1-4' } })).body.copy.lang, 'fr');
  const set = await api('GET', 'binder-set', { query: { set: 'base1' } });
  assert.equal(set.body.copies['base1-4'].price, 4200);
  assert.equal((await api('GET', 'profile', { query: { id: 'discord:901' } })).status, 404, 'profil : utilisateur absent de la base de test');
});

test('rappel la veille d’une sortie : tous les abonnés', { skip }, async () => {
  const { sendReleaseReminders } = await import('../scripts/push-daily.js');
  await db.collection('push').insertOne({ _id: 'https://p/r', user: 'discord:801', sub: { endpoint: 'https://p/r', keys: { p256dh: 'k', auth: 'a' } } } as any);
  const list = [{ id: 'x1', names: { fr: 'Poings Test', en: 'Test Fists' }, date: '2027-02-06' }];
  const payloads: any[] = [];
  const none = await sendReleaseReminders(db, async () => { throw new Error('rien à envoyer'); }, '2027-02-04', list);
  assert.equal(none.releases, 0);
  const r = await sendReleaseReminders(db, async (_s: any, p: string) => { payloads.push(JSON.parse(p)); }, '2027-02-05', list);
  assert.equal(r.releases, 1);
  assert.ok(r.sent >= 1);
  assert.match(payloads[0].title, /Demain : Poings Test/);
  assert.equal(payloads[0].url, '/?tab=calendar');
});

test('focus Pokémon : cartes possédées de plusieurs extensions', { skip }, async () => {
  const api = (method: string, action: string, extra: any = {}) =>
    call('../api/trainer/[action].js', method, { query: { action, ...(extra.query || {}) }, body: extra.body, user: 'discord:950' });
  await api('POST', 'binder-toggle', { body: { cards: ['base1-35'] } });
  await api('POST', 'binder-toggle', { body: { cards: ['sv03.5-129'] } });
  const r = await api('POST', 'binder-cards', { body: { cards: ['base1-35', 'sv03.5-129', 'me1-20'] } });
  assert.equal(r.status, 200);
  assert.deepEqual([...r.body.owned].sort(), ['base1-35', 'sv03.5-129']);
  assert.equal((await api('POST', 'binder-cards', { body: { cards: ['pas une carte !'] } })).status, 400);
});

test('cote gradée : sans clé on ne cherche rien, avec clé on met en cache', { skip }, async () => {
  const { graded } = await import('./graded.js');
  await db.collection('meta').updateOne({ _id: 'market' } as any, { $set: { usdEur: 0.9 } }, { upsert: true });
  assert.deepEqual(await graded(db, 'base1-4', async () => { throw new Error('pas d’appel'); }, ''), { enabled: false, found: false });
  let calls = 0;
  const fake = async (url: string) => {
    calls++;
    if (url.includes('tcgdex')) return { ok: true, status: 200, json: async () => ({ name: 'Charizard', localId: '4', set: { name: 'Base Set' } }) };
    assert.match(url, /includeEbay=true/);
    return { ok: true, status: 200, json: async () => ({ data: [
      { externalCatalogId: 'base1-4', name: 'Charizard', cardNumber: '4/102', prices: { market: 400 },
        ebay: { salesByGrade: { psa10: { count: 12, smartMarketPrice: { price: 10000 } }, psa9: { count: 30, medianPrice: 2000 } } } },
    ] }) };
  };
  const r: any = await graded(db, 'base1-4', fake as any, 'cle');
  assert.equal(r.found, true);
  assert.deepEqual(r.eur, { raw: 360, psa10: 9000, psa9: 1800 });
  assert.equal(r.sales.psa10, 12);
  await graded(db, 'base1-4', fake as any, 'cle'); // en cache
  assert.equal(calls, 2);
});

test('produits scellés : extensions TCGdex, prix TCGplayer et annonces eBay, vue en euros', { skip }, async () => {
  const { collectSealed } = await import('../scripts/sealed.js');
  await db.collection('meta').updateOne({ _id: 'market' } as any, { $set: { usdEur: 0.9 } }, { upsert: true });
  const urls: string[] = [];
  const ok = (body: any) => ({ ok: true, status: 200, json: async () => body });
  const fake = async (url: string) => {
    urls.push(url);
    if (url.endsWith('/en/sets')) return ok([{ id: 'me04', name: 'Chaos Rising' }, { id: 'mep', name: 'Mega Evolution Promos' }, { id: 'me05', name: 'Pitch Black', logo: 'L' }]);
    if (url.endsWith('/fr/sets')) return ok([{ id: 'me05', name: 'Nuit Noire' }, { id: 'me04', name: 'Chaos Ascendant' }]);
    if (url.includes('/series/tcgp')) return ok({ sets: [] });
    if (url.includes('tcgdex.net/v2/en/sets/')) return ok({ releaseDate: url.includes('me05') ? '2026-07-17' : '2026-05-22' });
    if (url.includes('pokemonpricetracker.com/api/v2/sets')) {
      return ok({ data: [{ name: url.includes('Pitch') ? 'ME05: Pitch Black' : 'ME04: Chaos Rising', tcgPlayerNumericId: url.includes('Pitch') ? 5 : 4 }], metadata: { apiCallsConsumed: 1 } });
    }
    if (url.includes('sealed-products')) {
      return ok({ data: [
        { name: 'Pitch Black Elite Trainer Box', unopenedPrice: 60, tcgPlayerUrl: 'u1' },
        { name: 'Pitch Black Pokemon Center Elite Trainer Box', unopenedPrice: 120 },
        { name: 'Pitch Black Code Card', unopenedPrice: 0.5 },
      ], metadata: { apiCallsConsumed: 3 } });
    }
    if (url.includes('oauth2/token')) return ok({ access_token: 'tok' });
    if (url.includes('item_summary/search')) {
      assert.match(decodeURIComponent(url), /pokemon \((Pitch Black, Nuit Noire|Chaos Rising, Chaos Ascendant)\)/);
      return ok({ itemSummaries: [
        { title: 'Coffret Dresseur d’Élite Nuit Noire FR', price: { value: '59.90', currency: 'EUR' }, itemWebUrl: 'e1', shippingOptions: [{ shippingCostType: 'FIXED', shippingCost: { value: '5.00', currency: 'EUR' } }] },
        { title: 'ETB Nuit Noire FR neuf', price: { value: '70', currency: 'EUR' }, itemWebUrl: 'e2' },
        { title: 'Display 36 boosters Nuit Noire', price: { value: '200', currency: 'USD' }, itemWebUrl: 'e3' },
      ] });
    }
    throw new Error(`URL inattendue ${url}`);
  };
  const r: any = await collectSealed(db, fake as any, { PPT_API_KEY: 'k', SEALED_CREDITS: '4', EBAY_CLIENT_ID: 'i', EBAY_CLIENT_SECRET: 's' });
  assert.equal(r.sets, 2); // la promo est ignorée
  assert.equal(r.tcgplayer.sets, 1); // budget de 4 crédits : une seule extension aujourd'hui
  assert.equal(r.ebay.calls, 2);
  const { sealedView } = await import('./sealed.js');
  const v: any = await sealedView(db);
  assert.equal(v.sets[0].id, 'me05');
  assert.equal(v.sets[0].names.fr, 'Nuit Noire');
  const etb = v.sets[0].rows.find((x: any) => x.type === 'etb');
  assert.equal(etb.tcgplayer, 54); // 60 $ × 0,9
  assert.equal(etb.ebay.fr.count, 2);
  assert.equal(etb.ebay.cheapest[0].price, 64.9); // port compris
  assert.ok(v.sets[0].rows.find((x: any) => x.type === 'etb-pc'));
  assert.ok(!v.sets[0].rows.find((x: any) => x.type === null));
  // le lendemain, l'extension pas encore relevée passe en premier
  urls.length = 0;
  await collectSealed(db, fake as any, { PPT_API_KEY: 'k', SEALED_CREDITS: '4' });
  assert.ok(urls.some((u) => u.includes('Chaos')));
});

test('valeur du classeur dans le temps et plus-values depuis l’ajout', { skip }, async () => {
  const { history } = await import('./binder.js');
  const { writePriceRows } = await import('./repo.js');
  const user = 'discord:960';
  await db.collection('cards').insertOne({ _id: 'sv77-901', name: 'Charizard ex', set: 'sv77', image: 'img', cm: { trend: 120 }, updated: '2026-12-05' } as any);
  await writePriceRows(db, [
    { date: '2026-12-01', card_id: 'sv77-901', source: 'cardmarket', metric: 'trend', price: 100 },
    { date: '2026-12-03', card_id: 'sv77-901', source: 'cardmarket', metric: 'trend', price: 110 },
  ] as any);
  await db.collection('owned').insertMany([
    { _id: `${user}|sv77-901`, user, card: 'sv77-901', set: 'sv77', addedAt: '2026-12-01T09:00:00Z' },
    { _id: `${user}|base77-4`, user, card: 'base77-4', set: 'base77', addedAt: '2026-12-04T09:00:00Z', price: 900 },
  ] as any[]);
  const r: any = await history(db, user, '2026-12-05');
  assert.deepEqual(r.points.map((p: any) => p.value), [100, 100, 110, 1010, 1020]);
  assert.equal(r.summary.value, 1020);
  assert.equal(r.summary.gain, 20);
  assert.equal(r.movers[0].name, 'Charizard ex');
  assert.equal(r.movers[0].gain, 20);
});

test('export : liste des extensions présentes dans les classeurs pour le scan du marché', { skip }, async () => {
  const { exportFiles } = await import('../scripts/sync.js');
  const { mkdtempSync, readFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  await db.collection('owned').insertOne({ _id: 'discord:970|me06-001', user: 'discord:970', card: 'me06-001', set: 'me06' } as any);
  const dir = mkdtempSync(join(tmpdir(), 'pi-export-'));
  await exportFiles(db, dir);
  const sets = JSON.parse(readFileSync(join(dir, 'binder-sets.json'), 'utf8'));
  assert.ok(sets.includes('me06'));
  assert.deepEqual(sets, [...sets].sort());
});
