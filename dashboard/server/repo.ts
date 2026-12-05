// Accès aux données (équivalent des repositories Spring) : uniquement des requêtes MongoDB.
import type { AnyBulkWriteOperation, Db } from 'mongodb';
import {
  COLLECTIONS, historyToRows, historyUpdate, monthsBack,
  type AlertDoc, type CardDoc, type SetCardDoc, type UserDoc, type HistoryDoc, type PriceRow, type WatchDoc,
} from './model.js';

const C = COLLECTIONS;

/* ---------- Watchlist ---------- */

const wid = (user: string, card: string) => `${user}|${card}`;
export const cardOf = (w: WatchDoc) => w.card ?? w._id;

/** Watchlist d'un utilisateur. */
export const listWatch = (db: Db, user: string) =>
  db.collection<WatchDoc>(C.watchlist).find({ user }).sort({ addedAt: 1, _id: 1 }).toArray();

/** Toutes les cartes suivies par au moins un utilisateur (pour la collecte de nuit), sans doublon. */
export async function allWatched(db: Db) {
  const docs = await db.collection<WatchDoc>(C.watchlist).find().sort({ addedAt: 1 }).toArray();
  const seen = new Map<string, WatchDoc>();
  for (const d of docs) if (!seen.has(cardOf(d))) seen.set(cardOf(d), d);
  return [...seen.values()];
}

export async function addWatch(db: Db, user: string, card: string, fields: Partial<WatchDoc>, now: string) {
  const { _id, ...rest } = fields;
  const res = await db.collection<WatchDoc>(C.watchlist).updateOne(
    { _id: wid(user, card) },
    { $set: { ...rest, user, card }, $setOnInsert: { addedAt: now } },
    { upsert: true },
  );
  return res.upsertedCount === 1 ? 'created' : 'updated';
}

export async function updateWatch(db: Db, user: string, card: string, fields: Partial<WatchDoc>) {
  return db.collection<WatchDoc>(C.watchlist).findOneAndUpdate({ _id: wid(user, card) }, { $set: fields }, { returnDocument: 'after' });
}

export async function removeWatch(db: Db, user: string, card: string) {
  return (await db.collection<WatchDoc>(C.watchlist).deleteOne({ _id: wid(user, card) })).deletedCount === 1;
}

/** Rattache l'ancienne watchlist partagée (sans propriétaire) à un utilisateur. */
export async function claimLegacy(db: Db, user: string) {
  const col = db.collection<WatchDoc>(C.watchlist);
  const legacy = await col.find({ user: { $exists: false } }).toArray();
  if (!legacy.length) return 0;
  await col.bulkWrite(legacy.map(({ _id, ...w }) => ({
    replaceOne: { filter: { _id: wid(user, _id) }, replacement: { ...w, _id: wid(user, _id), user, card: _id }, upsert: true },
  })));
  await col.deleteMany({ _id: { $in: legacy.map((l) => l._id) } });
  return legacy.length;
}

/* ---------- Utilisateurs ---------- */

/** Crée ou met à jour un compte ; renvoie true s'il vient d'être créé. */
export async function upsertUser(db: Db, u: { _id: string; name: string; avatar?: string | null }, now: string) {
  const r = await db.collection<UserDoc>(C.users).updateOne(
    { _id: u._id },
    { $set: { name: u.name, avatar: u.avatar ?? null, lastLogin: now }, $setOnInsert: { createdAt: now } },
    { upsert: true },
  );
  return r.upsertedCount === 1;
}

export const getUser = (db: Db, id: string) => db.collection<UserDoc>(C.users).findOne({ _id: id });
export const setTrainer = (db: Db, id: string, trainer: { type: string; pokemon: number }) =>
  db.collection<UserDoc>(C.users).updateOne({ _id: id }, { $set: { trainer } });
export const countUsers = (db: Db) => db.collection<UserDoc>(C.users).countDocuments();

/* ---------- Historique ---------- */

/** Lignes de prix des cartes données depuis `from` (AAAA-MM-JJ) jusqu'à `to`. */
export async function priceRows(db: Db, cards: string[] | null, to: string, days: number): Promise<PriceRow[]> {
  const filter: Record<string, unknown> = { month: { $in: monthsBack(to, days) } };
  if (cards) filter.card = { $in: cards };
  const docs = await db.collection<HistoryDoc>(C.history).find(filter).toArray();
  const from = new Date(new Date(`${to}T00:00:00Z`).getTime() - days * 86_400_000).toISOString().slice(0, 10);
  return historyToRows(docs, from).filter((r) => r.date <= to);
}

export async function writePriceRows(db: Db, rows: PriceRow[]) {
  if (!rows.length) return 0;
  const ops = rows.map(historyUpdate) as AnyBulkWriteOperation<HistoryDoc>[];
  let n = 0;
  for (let i = 0; i < ops.length; i += 2000) {
    const r = await db.collection<HistoryDoc>(C.history).bulkWrite(ops.slice(i, i + 2000), { ordered: false });
    n += r.upsertedCount + r.modifiedCount;
  }
  return n;
}

/* ---------- Marché ---------- */

export const marketMeta = (db: Db) =>
  db.collection<{ _id: string; date: string; usdEur?: number; minPrice?: number }>(C.meta).findOne({ _id: 'market' });

export const marketCards = (db: Db) => db.collection<CardDoc>(C.cards).find().toArray();

/** Image TCGdex des cartes connues du marché : id → base d'image, ou null si TCGdex n'en a pas. */
export async function cardImages(db: Db, ids: string[]) {
  const docs = await db.collection<CardDoc>(C.cards).find({ _id: { $in: ids } }, { projection: { image: 1 } }).toArray();
  return new Map(docs.map((d) => [d._id, d.image ?? null]));
}

export async function replaceMarket(db: Db, cards: CardDoc[], meta: { date: string; usdEur?: number; minPrice?: number }) {
  const col = db.collection<CardDoc>(C.cards);
  for (let i = 0; i < cards.length; i += 1000) {
    await col.bulkWrite(cards.slice(i, i + 1000).map((c) => ({
      replaceOne: { filter: { _id: c._id }, replacement: c, upsert: true },
    })), { ordered: false });
  }
  const removed = await col.deleteMany({ _id: { $nin: cards.map((c) => c._id) } });
  await db.collection(C.meta).updateOne({ _id: 'market' as any }, { $set: meta }, { upsert: true });
  return { upserted: cards.length, removed: removed.deletedCount };
}

/* ---------- Cartes des extensions suivies (taux de drop) ---------- */

export const setCards = (db: Db, sets?: string[]) =>
  db.collection<SetCardDoc>(C.setcards).find(sets ? { set: { $in: sets } } : {}).toArray();

export async function upsertSetCards(db: Db, cards: SetCardDoc[]) {
  for (let i = 0; i < cards.length; i += 1000) {
    await db.collection<SetCardDoc>(C.setcards).bulkWrite(cards.slice(i, i + 1000).map((c) => ({
      replaceOne: { filter: { _id: c._id }, replacement: c, upsert: true },
    })), { ordered: false });
  }
  return cards.length;
}

/* ---------- Alertes ---------- */

export async function recentAlertsFrom(db: Db, from: string) {
  return db.collection<AlertDoc>(C.alerts).find({ date: { $gte: from } }).sort({ date: -1 }).toArray();
}

export async function upsertAlerts(db: Db, alerts: AlertDoc[]) {
  if (!alerts.length) return 0;
  const r = await db.collection<AlertDoc>(C.alerts).bulkWrite(
    alerts.map((a) => ({ replaceOne: { filter: { _id: a._id }, replacement: a, upsert: true } })), { ordered: false });
  return r.upsertedCount;
}
