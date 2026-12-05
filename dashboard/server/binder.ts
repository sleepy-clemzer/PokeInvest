// Classeur : cartes possédées par chaque dresseur, progression par extension et valeur.
import type { Db } from 'mongodb';
import { COLLECTIONS as C, type CardDoc, type OwnedDoc, type SetCardDoc, isCardId, setOfCard } from './model.js';
import { HttpError } from './http.js';
import { copyValue } from '../shared/variants.js';
import { valueHistory, valueSummary } from '../shared/collection.js';
import * as repo from './repo.js';

const MAX_TOGGLE = 500;

/** Prix connus (tendance Cardmarket) : toutes les cartes des extensions « taux de drop », et toutes celles à 10 € ou plus. */
export async function prices(db: Db, filter: { set?: string; ids?: string[] }) {
  const q: any = filter.set ? { set: filter.set } : { _id: { $in: filter.ids ?? [] } };
  const [small, big] = await Promise.all([
    db.collection<SetCardDoc>(C.setcards).find(q, { projection: { trend: 1 } }).toArray(),
    db.collection<CardDoc>(C.cards).find(q, { projection: { 'cm.trend': 1 } }).toArray(),
  ]);
  const out = new Map<string, number>();
  for (const c of small) if (c.trend) out.set(c._id, c.trend);
  for (const c of big) if (c.cm?.trend) out.set(c._id, c.cm.trend);
  return out;
}

/** Vue d'ensemble : pour chaque extension commencée, nombre de cartes et valeur des cartes au prix connu. */
export async function summary(db: Db, user: string) {
  const owned = await db.collection<OwnedDoc>(C.owned).find({ user }, { projection: { card: 1, set: 1, price: 1, priceAuto: 1 } }).toArray();
  const price = await prices(db, { ids: owned.map((o) => o.card) });
  const bySet = new Map<string, { set: string; owned: number; value: number; priced: number }>();
  for (const o of owned) {
    const s = bySet.get(o.set) ?? { set: o.set, owned: 0, value: 0, priced: 0 };
    s.owned += 1;
    const p = copyValue(o, price.get(o.card));
    if (p) { s.value += p; s.priced += 1; }
    bySet.set(o.set, s);
  }
  const sets = [...bySet.values()].map((s) => ({ ...s, value: Math.round(s.value * 100) / 100 }));
  return {
    cards: owned.length,
    value: Math.round(sets.reduce((a, s) => a + s.value, 0) * 100) / 100,
    priced: sets.reduce((a, s) => a + s.priced, 0),
    sets,
  };
}

/** Une extension : cartes possédées et prix connus de toutes ses cartes (pour la valeur et ce qu'il manque). */
export async function ofSet(db: Db, user: string, set: string) {
  if (!/^[\w.]{1,30}$/.test(set)) throw new HttpError(400, 'extension invalide');
  const [owned, price] = await Promise.all([
    db.collection<OwnedDoc>(C.owned).find({ user, set }, { projection: { card: 1, lang: 1, variant: 1, price: 1, priceAuto: 1 } }).toArray(),
    prices(db, { set }),
  ]);
  // exemplaires dont la version ou la cote change le prix
  const copies = Object.fromEntries(owned.filter((o) => o.variant || o.price != null || o.priceAuto != null)
    .map((o) => [o.card, { lang: o.lang ?? null, variant: o.variant ?? null, price: o.price ?? null, priceAuto: o.priceAuto ?? null }]));
  return { set, owned: owned.map((o) => o.card), prices: Object.fromEntries(price), copies };
}

/** Cartes possédées et prix connus parmi une liste de cartes de plusieurs extensions (page « Focus Pokémon »). */
export async function ofCards(db: Db, user: string, body: any) {
  const cards: string[] = Array.isArray(body?.cards) ? body.cards : [];
  if (cards.length > 1500 || !cards.every((c) => typeof c === 'string' && isCardId(c))) throw new HttpError(400, 'cartes invalides');
  const [owned, price] = await Promise.all([
    db.collection<OwnedDoc>(C.owned).find({ user, card: { $in: cards } }, { projection: { card: 1, lang: 1, variant: 1, price: 1, priceAuto: 1 } }).toArray(),
    prices(db, { ids: cards }),
  ]);
  const copies = Object.fromEntries(owned.filter((o) => o.variant || o.price != null || o.priceAuto != null)
    .map((o) => [o.card, { lang: o.lang ?? null, variant: o.variant ?? null, price: o.price ?? null, priceAuto: o.priceAuto ?? null }]));
  return { owned: owned.map((o) => o.card), prices: Object.fromEntries(price), copies };
}

/** Coche ou décoche des cartes : { cards: [id…], owned: true|false }. */
export async function toggle(db: Db, user: string, body: any) {
  const cards: string[] = Array.isArray(body?.cards) ? body.cards : body?.card ? [body.card] : [];
  if (!cards.length || cards.length > MAX_TOGGLE || !cards.every((c) => typeof c === 'string' && isCardId(c))) {
    throw new HttpError(400, 'cartes invalides');
  }
  const col = db.collection<OwnedDoc>(C.owned);
  const now = new Date().toISOString();
  if (body?.owned === false) {
    await col.deleteMany({ _id: { $in: cards.map((c) => `${user}|${c}`) } });
  } else {
    await col.bulkWrite(cards.map((card) => ({
      updateOne: {
        filter: { _id: `${user}|${card}` },
        update: { $setOnInsert: { user, card, set: setOfCard(card), addedAt: now } },
        upsert: true,
      },
    })), { ordered: false });
  }
  // nombre de cartes de l'extension, envoyé par le site : sert au badge « extension complète »
  const total = Number(body?.total);
  const set = setOfCard(cards[0]);
  if (Number.isInteger(total) && total > 0 && total < 2000 && cards.every((c) => setOfCard(c) === set)) {
    await db.collection<{ _id: string; total: number }>(C.settotals).updateOne({ _id: set }, { $max: { total } }, { upsert: true });
  }
  return { ok: true, count: await col.countDocuments({ user }) };
}

const money = (v: unknown) => (v == null || v === '' ? null : Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) < 10_000_000 ? Math.round(Number(v) * 100) / 100 : NaN);

/** Langue, version possédée et cote d'un exemplaire : { card, lang, variant, priceAuto, price }. La carte est cochée dans le classeur. */
export async function setCopy(db: Db, user: string, body: any) {
  const card = String(body?.card ?? '');
  if (!isCardId(card)) throw new HttpError(400, 'carte invalide');
  const variant = body?.variant == null || body.variant === '' ? null : String(body.variant);
  if (variant != null && !/^[\w|.-]{1,80}$/.test(variant)) throw new HttpError(400, 'version invalide');
  const lang = body?.lang == null || body.lang === '' ? null : String(body.lang);
  if (lang != null && !['en', 'fr'].includes(lang)) throw new HttpError(400, 'langue invalide');
  const priceAuto = money(body?.priceAuto);
  const price = money(body?.price);
  if (Number.isNaN(priceAuto) || Number.isNaN(price)) throw new HttpError(400, 'prix invalide');
  const now = new Date().toISOString();
  await db.collection<OwnedDoc>(C.owned).updateOne(
    { _id: `${user}|${card}` },
    { $set: { lang: lang as OwnedDoc['lang'], variant, priceAuto, price, priceAt: now }, $setOnInsert: { user, card, set: setOfCard(card), addedAt: now } },
    { upsert: true },
  );
  return { lang, variant, priceAuto, price };
}

/** Valeur du classeur jour par jour (365 jours au plus) et cartes qui ont le plus monté ou baissé depuis leur ajout. */
export async function history(db: Db, user: string, today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })) {
  const owned = await db.collection<OwnedDoc>(C.owned).find({ user }, { projection: { card: 1, addedAt: 1, price: 1, priceAuto: 1 } }).toArray();
  const ids = owned.map((o) => o.card);
  const [current, rows] = await Promise.all([prices(db, { ids }), ids.length ? repo.priceRows(db, ids, today, 366) : []]);
  const series = new Map<string, [string, number][]>();
  for (const r of rows) {
    if (r.source !== 'cardmarket' || r.metric !== 'trend') continue;
    const l = series.get(r.card_id) ?? [];
    l.push([r.date, r.price]);
    series.set(r.card_id, l);
  }
  for (const l of series.values()) l.sort((a, b) => a[0].localeCompare(b[0]));
  const result = valueHistory({ owned, series, current, today });
  const moved = result.cards.filter((c) => c.gain != null && c.gain !== 0);
  const pick = [...moved].sort((a, b) => b.gain! - a.gain!);
  const top = [...pick.slice(0, 5), ...pick.slice(-5).filter((c) => c.gain! < 0)];
  const uniq = [...new Map(top.map((c) => [c.card, c])).values()];
  const names = new Map<string, { name: string; image: string | null }>();
  const want = { _id: { $in: uniq.map((c) => c.card) } };
  for (const d of await db.collection<SetCardDoc>(C.setcards).find(want, { projection: { name: 1, image: 1 } }).toArray()) names.set(d._id, { name: d.name, image: d.image ?? null });
  for (const d of await db.collection<CardDoc>(C.cards).find(want, { projection: { name: 1, image: 1 } }).toArray()) names.set(d._id, { name: d.name, image: d.image ?? null });
  return {
    points: result.points,
    summary: valueSummary(result),
    movers: uniq.map((c) => ({ ...c, name: names.get(c.card)?.name ?? c.card, image: names.get(c.card)?.image ?? null })),
    tracked: series.size, cards: owned.length,
  };
}
