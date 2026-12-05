// Côté social du dresseur : statut d'une carte, échanges entre potes, badges, profil public, notifications.
import type { Db } from 'mongodb';
import {
  COLLECTIONS as C, type OwnedDoc, type PushDoc, type TradeDoc, type UserDoc, type WatchDoc, isCardId, setOfCard,
} from './model.js';
import { HttpError } from './http.js';
import { prices } from './binder.js';
import * as repo from './repo.js';
import { earnedBadges, longestStreak } from '../shared/badges.js';
import { streak } from '../shared/quiz.js';
import { copyValue } from '../shared/variants.js';

const KINDS = new Set(['double', 'wanted']);
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

/* ---------- Statut d'une carte (fiche carte) ---------- */

export async function cardStatus(db: Db, user: string, card: string) {
  if (!isCardId(card)) throw new HttpError(400, 'carte invalide');
  const [copy, trades, meta] = await Promise.all([
    db.collection<OwnedDoc>(C.owned).findOne({ _id: `${user}|${card}` }),
    db.collection<TradeDoc>(C.trades).find({ user, card }, { projection: { kind: 1 } }).toArray(),
    repo.marketMeta(db),
  ]);
  return {
    owned: Boolean(copy), double: trades.some((t) => t.kind === 'double'), wanted: trades.some((t) => t.kind === 'wanted'),
    copy: copy ? { lang: copy.lang ?? null, variant: copy.variant ?? null, price: copy.price ?? null, priceAuto: copy.priceAuto ?? null } : null,
    usdEur: meta?.usdEur ?? null,
  };
}

/* ---------- Échanges ---------- */

/** Ajoute ou retire une carte de ses doubles ou de ses recherches : { card, kind, on, name, image }. */
export async function setTrade(db: Db, user: string, body: any) {
  const card = String(body?.card ?? '');
  const kind = String(body?.kind ?? '');
  if (!isCardId(card) || !KINDS.has(kind)) throw new HttpError(400, 'carte ou liste invalide');
  const col = db.collection<TradeDoc>(C.trades);
  const _id = `${user}|${card}|${kind}`;
  if (body?.on === false) {
    await col.deleteOne({ _id });
  } else {
    const name = String(body?.name ?? card).slice(0, 80);
    const image = typeof body?.image === 'string' && /^https:\/\//.test(body.image) ? body.image.slice(0, 300) : null;
    await col.updateOne({ _id }, { $set: { name, image }, $setOnInsert: { user, card, kind: kind as TradeDoc['kind'], addedAt: new Date().toISOString() } }, { upsert: true });
    // un double, c'est une carte qu'on possède : on la coche dans le classeur
    if (kind === 'double') {
      await db.collection<OwnedDoc>(C.owned).updateOne({ _id: `${user}|${card}` },
        { $setOnInsert: { user, card, set: setOfCard(card), addedAt: new Date().toISOString() } }, { upsert: true });
    }
  }
  return cardStatus(db, user, card);
}

type Lite = { card: string; name: string; image?: string | null; price: number | null };

/** Mes listes et les échanges possibles avec chaque autre dresseur. */
export async function trades(db: Db, user: string) {
  const all = await db.collection<TradeDoc>(C.trades).find({}).toArray();
  const price = await prices(db, { ids: [...new Set(all.map((t) => t.card))] });
  const lite = (t: TradeDoc): Lite => ({ card: t.card, name: t.name, image: t.image ?? null, price: price.get(t.card) ?? null });
  const mine = { doubles: all.filter((t) => t.user === user && t.kind === 'double').map(lite), wanted: all.filter((t) => t.user === user && t.kind === 'wanted').map(lite) };
  const myDoubles = new Set(mine.doubles.map((c) => c.card));
  const myWanted = new Set(mine.wanted.map((c) => c.card));

  const others = new Map<string, { give: Lite[]; get: Lite[] }>();
  for (const t of all) {
    if (t.user === user) continue;
    const o = others.get(t.user) ?? { give: [], get: [] };
    if (t.kind === 'wanted' && myDoubles.has(t.card)) o.give.push(lite(t)); // il cherche une carte que j'ai en double
    if (t.kind === 'double' && myWanted.has(t.card)) o.get.push(lite(t)); // il a en double une carte que je cherche
    others.set(t.user, o);
  }
  const ids = [...others.keys()].filter((u) => others.get(u)!.give.length || others.get(u)!.get.length);
  const users = await db.collection<UserDoc>(C.users).find({ _id: { $in: ids } }, { projection: { name: 1, avatar: 1, trainer: 1 } }).toArray();
  const byId = new Map(users.map((u) => [u._id, u]));
  const sum = (l: Lite[]) => Math.round(l.reduce((s, c) => s + (c.price ?? 0), 0) * 100) / 100;
  const matches = ids.map((id) => {
    const o = others.get(id)!;
    const u = byId.get(id);
    return {
      user: { id, name: u?.name ?? '?', avatar: u?.avatar ?? null, pokemon: u?.trainer?.pokemon ?? null },
      give: o.give, get: o.get, valueGive: sum(o.give), valueGet: sum(o.get),
      mutual: o.give.length > 0 && o.get.length > 0,
    };
  }).sort((a, b) => Number(b.mutual) - Number(a.mutual) || (b.give.length + b.get.length) - (a.give.length + a.get.length));
  return { mine, matches };
}

/* ---------- Badges et profil public ---------- */

async function stats(db: Db, uid: string) {
  const [owned, watch, quiz, tradeData] = await Promise.all([
    db.collection<OwnedDoc>(C.owned).find({ user: uid }, { projection: { card: 1, set: 1, price: 1, priceAuto: 1 } }).toArray(),
    repo.listWatch(db, uid),
    db.collection<{ date: string; total: number; done: boolean }>(C.quiz).find({ user: uid, done: true }, { projection: { date: 1, total: 1 } }).toArray(),
    trades(db, uid),
  ]);
  // extensions complètes : cartes possédées ≥ nombre de cartes de l'extension (vu par le site)
  const bySet = new Map<string, number>();
  for (const o of owned) bySet.set(o.set, (bySet.get(o.set) ?? 0) + 1);
  const totals = await db.collection<{ _id: string; total: number }>(C.settotals).find({ _id: { $in: [...bySet.keys()] } }).toArray();
  const completeSets = totals.filter((t) => (bySet.get(t._id) ?? 0) >= t.total).length;
  // plus-value : prix du jour au-dessus du prix d'achat
  const bought = watch.filter((w: WatchDoc) => (w.achat ?? 0) > 0);
  const last = new Map<string, number>();
  if (bought.length) {
    const rows = await repo.priceRows(db, bought.map(repo.cardOf), today(), 10);
    for (const r of rows) if (r.source === 'cardmarket' && r.metric === 'trend') last.set(r.card_id, r.price);
  }
  const inProfit = bought.filter((w) => (last.get(repo.cardOf(w)) ?? 0) > (w.achat ?? Infinity)).length;
  const market = await prices(db, { ids: owned.map((o) => o.card) });
  const value = owned.reduce((s, o) => s + (copyValue(o, market.get(o.card)) ?? 0), 0);
  const dates = quiz.map((q) => q.date);
  return {
    ownedCards: owned.length, setsStarted: bySet.size, completeSets, watched: watch.length, inProfit,
    value: Math.round(value * 100) / 100,
    quizGames: quiz.length, quizTotal: quiz.reduce((s, q) => s + q.total, 0), bestQuiz: Math.max(0, ...quiz.map((q) => q.total)),
    bestStreak: longestStreak(dates), currentStreak: streak(dates, today()),
    tradeMatches: tradeData.matches.filter((m) => m.mutual).length,
    doubles: tradeData.mine.doubles.length, wanted: tradeData.mine.wanted.length,
  };
}

/** Profil de dresseur, visible par les autres dresseurs connectés. */
export async function profile(db: Db, viewer: string, id: string) {
  const u = await repo.getUser(db, id);
  if (!u) throw new HttpError(404, 'dresseur inconnu');
  const s = await stats(db, id);
  const me = viewer === id;
  return {
    id, me, name: u.name, avatar: u.avatar ?? null, trainer: u.trainer ?? null, since: u.createdAt,
    showValue: Boolean(u.showValue),
    badges: earnedBadges(s),
    binder: { cards: s.ownedCards, sets: s.setsStarted, complete: s.completeSets, value: me || u.showValue ? s.value : null },
    quiz: { games: s.quizGames, total: s.quizTotal, best: s.bestQuiz, streak: s.currentStreak, bestStreak: s.bestStreak },
    watched: s.watched, doubles: s.doubles, wanted: s.wanted,
  };
}

export async function saveSettings(db: Db, user: string, body: any) {
  if (typeof body?.showValue !== 'boolean') throw new HttpError(400, 'réglage invalide');
  await db.collection<UserDoc>(C.users).updateOne({ _id: user }, { $set: { showValue: body.showValue } });
  return { showValue: body.showValue };
}

/* ---------- Notifications (Web Push) ---------- */

export const pushKey = () => ({ key: process.env.VAPID_PUBLIC_KEY || null });

export async function setPush(db: Db, user: string, body: any) {
  const sub = body?.subscription;
  const endpoint = sub?.endpoint;
  if (typeof endpoint !== 'string' || !/^https:\/\//.test(endpoint) || endpoint.length > 1000) throw new HttpError(400, 'abonnement invalide');
  const col = db.collection<PushDoc>(C.push);
  if (body?.on === false) {
    await col.deleteOne({ _id: endpoint, user });
    return { on: false };
  }
  if (typeof sub?.keys?.p256dh !== 'string' || typeof sub?.keys?.auth !== 'string') throw new HttpError(400, 'abonnement invalide');
  await col.updateOne({ _id: endpoint }, { $set: { user, sub: { endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } } }, $setOnInsert: { createdAt: new Date().toISOString() } }, { upsert: true });
  return { on: true };
}
