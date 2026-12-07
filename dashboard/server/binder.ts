// Classeur : cartes possédées par chaque dresseur, progression par extension et valeur.
import type { Db } from 'mongodb';
import { COLLECTIONS as C, type CardDoc, type JpPriceDoc, type OwnedDoc, type SetCardDoc, isCardId, setOfCard } from './model.js';
import { HttpError } from './http.js';
import { copyValue } from '../shared/variants.js';
import { valueHistory, valueSummary } from '../shared/collection.js';
import * as repo from './repo.js';
import { jpKey } from '../shared/jpkey.js';

const MAX_TOGGLE = 500;
const LIVE_MAX = 40;          // cartes dont on va chercher le prix tout de suite, par ajout
const LIVE_TIMEOUT = 3500;    // ms par carte
const TCGDEX = process.env.TCGDEX_API || 'https://api.tcgdex.net/v2';

/** Prix Cardmarket d'une carte, directement chez TCGdex (cartes japonaises « ja.… » : catalogue /ja). */
async function fetchCard(id: string): Promise<SetCardDoc | null> {
  const ja = id.startsWith('ja.');
  const raw = ja ? id.slice(3) : id;
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), LIVE_TIMEOUT);
  try {
    const r = await fetch(`${TCGDEX}/${ja ? 'ja' : 'en'}/cards/${encodeURIComponent(raw)}`, { signal: ctrl.signal, headers: { 'User-Agent': 'DresseurCapital (+https://github.com/sleepy-clemzer/PokeInvest)' } });
    // carte inconnue de TCGdex (extension japonaise trop récente) : on note qu'on a vérifié aujourd'hui
    if (r.status === 404) return { _id: id, set: setOfCard(id), name: '', rarity: 'None', updated: new Date().toISOString().slice(0, 10) };
    if (!r.ok) return null;
    const c: any = await r.json();
    const cm = c?.pricing?.cardmarket ?? {};
    const trend = [cm.trend, cm.avg, cm.avg7, cm.avg30].find((v) => typeof v === 'number' && v > 0);
    return {
      _id: id, set: setOfCard(id), name: String(c?.name ?? ''), localId: c?.localId ?? undefined, rarity: String(c?.rarity ?? 'None'),
      ...(c?.image ? { image: String(c.image) } : {}), ...(trend ? { trend: Math.round(trend * 100) / 100 } : {}),
      updated: new Date().toISOString().slice(0, 10),
    };
  } catch { return null; } finally { clearTimeout(timer); }
}

/** Ajout au classeur : va chercher tout de suite le prix des cartes qu'on ne connaît pas encore (sans attendre le scan de nuit). */
export async function livePrices(db: Db, cards: string[]): Promise<Record<string, number>> {
  const known = await prices(db, { ids: cards });
  const today = new Date().toISOString().slice(0, 10);
  const todo0 = cards.filter((c) => !known.has(c));
  if (!todo0.length) return {};
  // déjà vérifiées aujourd'hui (même sans prix) : on ne redemande pas
  const checked = new Set((await db.collection<SetCardDoc>(C.setcards).find({ _id: { $in: todo0 }, updated: today }, { projection: { _id: 1 } }).toArray()).map((d) => d._id));
  const todo = todo0.filter((c) => !checked.has(c)).slice(0, LIVE_MAX);
  const found: SetCardDoc[] = [];
  for (let i = 0; i < todo.length; i += 10) {
    const part = await Promise.all(todo.slice(i, i + 10).map(fetchCard));
    for (const d of part) if (d) found.push(d);
  }
  if (found.length) await repo.upsertSetCards(db, found);
  return Object.fromEntries(found.filter((d) => d.trend).map((d) => [d._id, d.trend as number]));
}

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
  // cartes japonaises : le prix « japonais seul » (TCGplayer JP) l'emporte sur Cardmarket, qui mélange JP / KR / CN
  const jaIds = filter.set ? null : (filter.ids ?? []).filter((i) => i.startsWith('ja.'));
  if (filter.set ? filter.set.startsWith('ja.') : jaIds!.length) {
    const q: any = filter.set ? { set: filter.set } : { _id: { $in: [...new Set(jaIds!.map(jpKey))] } };
    const docs = await db.collection<JpPriceDoc>(C.jpprices).find({ ...q, eur: { $gt: 0 } }, { projection: { eur: 1 } }).toArray();
    const eurOf = new Map(docs.map((d) => [d._id, d.eur as number]));
    if (jaIds) for (const id of jaIds) { const v = eurOf.get(jpKey(id)); if (v) out.set(id, v); }
    else for (const [k, v] of eurOf) {
      // le site numérote « 017 » ou « 17 » selon les sets : on donne les deux écritures
      const i = k.lastIndexOf('-'); const n = k.slice(i + 1); const head = k.slice(0, i);
      for (const w of /^\d+$/.test(n) ? [n, n.padStart(2, '0'), n.padStart(3, '0')] : [n]) out.set(`${head}-${w}`, v);
    }
  }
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
  // cartes cochées avant que leur prix soit connu : on le cherche maintenant (une fois par jour au plus)
  const unpriced = owned.map((o) => o.card).filter((c) => !price.has(c));
  if (unpriced.length) for (const [id, v] of Object.entries(await livePrices(db, unpriced).catch(() => ({})))) price.set(id, v);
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
  const fresh = body?.owned === false ? {} : await livePrices(db, cards).catch(() => ({}));
  return { ok: true, count: await col.countDocuments({ user }), prices: fresh };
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
