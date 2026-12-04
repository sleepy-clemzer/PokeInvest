// Logique métier de l'API (équivalent des services Spring).
import type { Db } from 'mongodb';
import * as repo from './repo.js';
import { daysBefore, docToMarketEntry, parseWatchInput } from './model.js';
import { HttpError } from './http.js';
// @ts-ignore module JS partagé avec le front
import { DATA, findSet, summary } from '../shared/pullrates.js';

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }); // AAAA-MM-JJ

/** Données de l'onglet Watchlist, au même format que les anciens fichiers (watchlist, prices, alerts). */
export async function dashboard(db: Db) {
  const docs = await repo.listWatch(db);
  const ids = docs.map((d) => d._id);
  const to = today();
  const [prices, alerts, images] = await Promise.all([
    ids.length ? repo.priceRows(db, ids, to, 90) : Promise.resolve([]),
    repo.recentAlertsFrom(db, daysBefore(to, 30)),
    repo.cardImages(db, ids),
  ]);
  return {
    // image TCGdex connue grâce au scan du marché (null = TCGdex n'en a pas → repli pokemontcg.io côté front)
    watchlist: docs.map(({ _id, ...w }) => ({ id: _id, ...w, ...(images.has(_id) ? { image: images.get(_id) } : {}) })),
    prices,
    alerts: alerts.map(({ _id, ...a }) => a),
  };
}

export async function addToWatchlist(db: Db, body: unknown) {
  const parsed = parseWatchInput(body);
  if (!parsed.ok) throw new HttpError(400, parsed.error);
  const status = await repo.addWatch(db, parsed.value, today());
  return { id: parsed.value._id, status };
}

export async function editWatch(db: Db, id: string, body: unknown) {
  const parsed = parseWatchInput(body, true);
  if (!parsed.ok) throw new HttpError(400, parsed.error);
  if (!Object.keys(parsed.value).length) throw new HttpError(400, 'aucun champ à modifier');
  const doc = await repo.updateWatch(db, id, parsed.value);
  if (!doc) throw new HttpError(404, 'carte absente de la watchlist');
  const { _id, ...w } = doc;
  return { id: _id, ...w };
}

export async function unwatch(db: Db, id: string) {
  if (!(await repo.removeWatch(db, id))) throw new HttpError(404, 'carte absente de la watchlist');
  return { id, removed: true };
}

/** Marché complet pour la section Investir : cartes ≥ 10 €, méta, et 60 jours de prix tendance. */
export async function market(db: Db) {
  const meta = await repo.marketMeta(db);
  if (!meta) throw new HttpError(404, 'premier scan du marché en cours');
  const [cards, rows] = await Promise.all([repo.marketCards(db), repo.priceRows(db, null, meta.date, 60)]);
  const history = rows
    .filter((r) => r.source === 'cardmarket' && r.metric === 'trend')
    .map((r) => ({ date: r.date, card_id: r.card_id, trend: r.price }));
  return { date: meta.date, usdEur: meta.usdEur ?? null, minPrice: meta.minPrice ?? 10, cards: cards.map(docToMarketEntry), history };
}

/** Historique d'une carte sur un an (toutes métriques connues). */
export async function cardHistory(db: Db, id: string) {
  return { id, prices: await repo.priceRows(db, [id], today(), 365) };
}

/* ---------- Taux de drop ---------- */

const linkedSets = (entry: any): string[] => [entry.set, ...entry.rates.filter((r: any) => r.fromSet).map((r: any) => r.fromSet)];
const plainCards = (docs: any[]) => docs.map(({ _id, ...c }) => ({ id: _id, ...c }));

export async function pullRatesList(db: Db) {
  const all = plainCards(await repo.setCards(db));
  return {
    updated: DATA.updated,
    defaultPackPrice: DATA.defaultPackPrice,
    sets: DATA.sets.map((s: any) => summary(s, all.filter((c) => linkedSets(s).includes(c.set)))),
  };
}

export async function pullRatesSet(db: Db, id: string) {
  const entry = findSet(id);
  if (!entry) throw new HttpError(404, 'pas de taux connus pour cette extension');
  return { ...entry, defaultPackPrice: DATA.defaultPackPrice, cards: plainCards(await repo.setCards(db, linkedSets(entry))) };
}
