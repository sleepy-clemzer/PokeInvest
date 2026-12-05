// Synchronisation entre MongoDB et les fichiers de travail des jobs Java (GitHub Actions).
//
//   npx tsx scripts/sync.ts export  <dossier>   Mongo → watchlist.json, subscriptions.json, binder-sets.json, prices.csv, alerts.csv, market.json
//   npx tsx scripts/sync.ts import  <dossier>   prices.csv, alerts.csv, market.json, market/*.csv → Mongo
//   npx tsx scripts/sync.ts migrate <dossier>   import + watchlist.json (cartes absentes seulement)
//
// Les jobs Java restent inchangés : ils lisent et écrivent des fichiers, ce script fait le lien avec la base.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import Papa from 'papaparse';
import type { Db } from 'mongodb';
import { closeDb, ensureIndexes, getDb } from '../server/db.js';
import * as repo from '../server/repo.js';
import { COLLECTIONS, docToMarketEntry, isCardId, isDate, marketEntryToDoc, type AlertDoc, type PriceRow, type UserDoc, type WatchDoc } from '../server/model.js';

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
const csv = (text: string) => Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true }).data;
const q = (s: string) => `"${s.replace(/"/g, "'")}"`;

export async function exportFiles(db: Db, dir: string) {
  mkdirSync(dir, { recursive: true });
  // toutes les cartes suivies par au moins un utilisateur (seuils d'alerte : ceux du premier à l'avoir ajoutée)
  const watch = await repo.allWatched(db);
  writeFileSync(join(dir, 'watchlist.json'), JSON.stringify(watch.map((w) => ({
    id: repo.cardOf(w), nom: w.nom, achat: null, alerte: w.alerte ?? null, prixMax: null,
  })), null, 2) + '\n');

  // watchlist de chaque dresseur (ses propres seuils) pour le bilan Discord du jour
  const [docs, users] = await Promise.all([
    db.collection<WatchDoc>(COLLECTIONS.watchlist).find({ user: { $exists: true } }).toArray(),
    db.collection<UserDoc>(COLLECTIONS.users).find({}, { projection: { name: 1 } }).toArray(),
  ]);
  const names = new Map(users.map((u) => [u._id, u.name]));
  writeFileSync(join(dir, 'subscriptions.json'), JSON.stringify(docs.map((w) => ({
    user: w.user, name: names.get(w.user!) ?? w.user, id: repo.cardOf(w), nom: w.nom, alerte: w.alerte ?? null, prixMax: w.prixMax ?? null,
  })), null, 2) + '\n');
  // extensions présentes dans au moins un classeur : le scan du marché y relève le prix de toutes les cartes
  const binderSets = (await db.collection(COLLECTIONS.owned).distinct('set')).filter(Boolean).sort();
  writeFileSync(join(dir, 'binder-sets.json'), JSON.stringify(binderSets) + '\n');
  const digest = await db.collection<{ _id: string; date: string }>(COLLECTIONS.meta).findOne({ _id: 'digest' });
  if (digest) writeFileSync(join(dir, 'digest-sent.txt'), `${digest.date}\n`);

  const rows = watch.length ? await repo.priceRows(db, watch.map(repo.cardOf), today(), 45) : [];
  writeFileSync(join(dir, 'prices.csv'), ['date,card_id,source,metric,price,currency',
    ...rows.map((r) => `${r.date},${r.card_id},${r.source},${r.metric},${r.price.toFixed(2)},${r.currency}`)].join('\n') + '\n');

  const from = new Date(Date.now() - 60 * 86_400_000).toISOString().slice(0, 10);
  const alerts = await repo.recentAlertsFrom(db, from);
  writeFileSync(join(dir, 'alerts.csv'), ['date,card_id,type,price,variation_pct,message',
    ...alerts.reverse().map((a) => `${a.date},${a.card_id},${a.type},${a.price.toFixed(2)},${a.variation_pct ?? ''},${q(a.message)}`)].join('\n') + '\n');

  const sc = await repo.setCards(db);
  if (sc.length) {
    writeFileSync(join(dir, 'setcards.json'), `{"cards":[\n${sc.map(({ _id, ...c }) => JSON.stringify({ id: _id, ...c })).join(',\n')}\n]}\n`);
  }

  const meta = await repo.marketMeta(db);
  if (meta) {
    const cards = (await repo.marketCards(db)).map(docToMarketEntry);
    writeFileSync(join(dir, 'market.json'), `{"date":${JSON.stringify(meta.date)},"minPrice":${meta.minPrice ?? 10}${meta.usdEur ? `,"usdEur":${meta.usdEur}` : ''},"cards":[\n${cards.map((c) => JSON.stringify(c)).join(',\n')}\n]}\n`);
  }
  return { watchlist: watch.length, prices: rows.length, alerts: alerts.length, market: Boolean(meta) };
}

function readPriceRows(file: string): PriceRow[] {
  if (!existsSync(file)) return [];
  return csv(readFileSync(file, 'utf8'))
    .filter((r) => isDate(r.date) && isCardId(r.card_id) && Number(r.price ?? r.trend) > 0)
    .map((r) => ({ date: r.date, card_id: r.card_id, source: r.source || 'cardmarket', metric: r.metric || 'trend', price: Number(r.price ?? r.trend) }));
}

export async function importFiles(db: Db, dir: string) {
  await ensureIndexes(db);
  const prices = readPriceRows(join(dir, 'prices.csv'));
  const marketDir = join(dir, 'market');
  const marketRows = existsSync(marketDir)
    ? readdirSync(marketDir).filter((f) => /^\d{4}-\d{2}\.csv$/.test(f)).flatMap((f) => readPriceRows(join(marketDir, f)))
    : [];
  const written = await repo.writePriceRows(db, [...prices, ...marketRows]);

  let alerts = 0;
  const alertsFile = join(dir, 'alerts.csv');
  if (existsSync(alertsFile)) {
    const docs: AlertDoc[] = csv(readFileSync(alertsFile, 'utf8')).filter((r) => isDate(r.date) && isCardId(r.card_id)).map((r) => ({
      _id: `${r.date}|${r.card_id}|${r.type}`, date: r.date, card_id: r.card_id, type: r.type,
      price: Number(r.price), variation_pct: r.variation_pct ? Number(r.variation_pct) : null, message: r.message,
    }));
    alerts = await repo.upsertAlerts(db, docs);
  }

  // bilan Discord déjà publié aujourd'hui : on le note pour ne jamais le reposter
  const sentFile = join(dir, 'digest-sent.txt');
  if (existsSync(sentFile)) {
    const date = readFileSync(sentFile, 'utf8').trim();
    if (isDate(date)) await db.collection<{ _id: string; date: string }>(COLLECTIONS.meta).updateOne({ _id: 'digest' }, { $set: { date } }, { upsert: true });
  }

  let market = null;
  const marketFile = join(dir, 'market.json');
  if (existsSync(marketFile)) {
    const m = JSON.parse(readFileSync(marketFile, 'utf8'));
    market = await repo.replaceMarket(db, m.cards.map(marketEntryToDoc), { date: m.date, usdEur: m.usdEur, minPrice: m.minPrice });
  }
  let setcards = 0;
  // setcards-ja.json : cartes japonaises des classeurs (identifiants « ja.… »)
  for (const name of ['setcards.json', 'setcards-ja.json']) {
    const file = join(dir, name);
    if (!existsSync(file)) continue;
    const { cards } = JSON.parse(readFileSync(file, 'utf8'));
    setcards += await repo.upsertSetCards(db, cards.map(({ id, ...c }: any) => ({ _id: id, ...c })));
  }
  return { priceRows: prices.length + marketRows.length, written, alerts, market, setcards };
}

export async function migrate(db: Db, dir: string) {
  const res = await importFiles(db, dir);
  const file = join(dir, 'watchlist.json');
  let added = 0;
  if (existsSync(file)) {
    for (const w of JSON.parse(readFileSync(file, 'utf8'))) {
      if (!isCardId(w.id)) continue;
      const doc: Omit<WatchDoc, '_id'> = { nom: w.nom || w.id, achat: w.achat ?? null, alerte: w.alerte ?? null, prixMax: w.prixMax ?? null, addedAt: today() };
      const r = await db.collection<WatchDoc>(COLLECTIONS.watchlist).updateOne({ _id: w.id }, { $setOnInsert: doc }, { upsert: true });
      added += r.upsertedCount;
    }
  }
  return { ...res, watchlistAdded: added };
}

async function main() {
  const [cmd, dir = 'data'] = process.argv.slice(2);
  const actions: Record<string, (db: Db, d: string) => Promise<unknown>> = { export: exportFiles, import: importFiles, migrate };
  if (!actions[cmd]) {
    console.error('Usage : sync.ts export|import|migrate <dossier>');
    process.exit(2);
  }
  try {
    console.log(cmd, JSON.stringify(await actions[cmd](await getDb(), dir)));
  } finally {
    await closeDb();
  }
}

if (process.argv[1]?.endsWith('sync.ts')) main().catch((e) => { console.error(e); process.exit(1); });
