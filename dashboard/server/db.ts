import { MongoClient, type Db } from 'mongodb';
import { COLLECTIONS } from './model.js';

// Connexion réutilisée entre deux appels d'une même fonction Vercel (instance « chaude »).
let clientPromise: Promise<MongoClient> | null = null;

/** URI de connexion : MONGODB_URI, ou MONGODB_URL (nom créé par l'intégration Vercel avec le préfixe « MONGODB »). */
export function mongoUri(): string | undefined {
  return process.env.MONGODB_URI || process.env.MONGODB_URL || undefined;
}

export async function getDb(uri = mongoUri()): Promise<Db> {
  if (!uri) throw Object.assign(new Error('MONGODB_URI non configurée'), { status: 503 });
  if (!clientPromise) {
    clientPromise = MongoClient.connect(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000, appName: 'pokeinvest' });
    clientPromise.catch(() => { clientPromise = null; });
  }
  const client = await clientPromise;
  return client.db(process.env.MONGODB_DB || 'pokeinvest');
}

export async function closeDb() {
  if (clientPromise) {
    const c = await clientPromise;
    clientPromise = null;
    await c.close();
  }
}

/** Index utiles (idempotent). */
export async function ensureIndexes(db: Db) {
  await Promise.all([
    db.collection(COLLECTIONS.cards).createIndex({ name: 1 }),
    db.collection(COLLECTIONS.cards).createIndex({ set: 1 }),
    db.collection(COLLECTIONS.history).createIndex({ card: 1, month: 1 }),
    db.collection(COLLECTIONS.history).createIndex({ month: 1 }),
    db.collection(COLLECTIONS.alerts).createIndex({ date: -1 }),
    db.collection(COLLECTIONS.setcards).createIndex({ set: 1 }),
    db.collection(COLLECTIONS.watchlist).createIndex({ user: 1 }),
    db.collection(COLLECTIONS.quiz).createIndex({ date: 1, done: 1 }),
    db.collection(COLLECTIONS.quiz).createIndex({ user: 1 }),
    db.collection(COLLECTIONS.owned).createIndex({ user: 1, set: 1 }),
    db.collection(COLLECTIONS.trades).createIndex({ card: 1, kind: 1 }),
    db.collection(COLLECTIONS.trades).createIndex({ user: 1 }),
    db.collection(COLLECTIONS.push).createIndex({ user: 1 }),
  ]);
}
