// Défi du jour : questions figées par date, parties corrigées côté serveur, classement.
import type { Db } from 'mongodb';
import { COLLECTIONS as C, type CardDoc } from './model.js';
import { HttpError } from './http.js';
import { quizSeed } from './auth.js';
import { ALL_IDS, allNames, pokemonById, typeTriple } from '../shared/pokedex.js';
import {
  MAX_TRIES, addDays, dailyQuestions, dayNumber, nameMatches, priceScore, shareText, silhouetteScore, streak,
} from '../shared/quiz.js';

export interface PriceCard { id: string; name: string; setName?: string; rarity?: string; image?: string; price: number; avg30?: number }
export type Question = { kind: 'silhouette'; pokemon: number } | { kind: 'price'; card: PriceCard };
export interface QuizDayDoc { _id: string; questions: Question[]; createdAt: string }
export interface Answer {
  status: 'todo' | 'playing' | 'won' | 'lost' | 'done';
  tries: number;
  hints: number;
  score: number;
  guess?: number;
}
export interface QuizDoc { _id: string; user: string; date: string; answers: Answer[]; total: number; done: boolean; updatedAt: string }

const EMPTY: Answer = { status: 'todo', tries: 0, hints: 0, score: 0 };
const finished = (a: Answer) => a.status === 'won' || a.status === 'lost' || a.status === 'done';

/** Questions du jour : tirées au premier appel puis gardées telles quelles (le marché peut changer dans la journée). */
export async function getDay(db: Db, date: string): Promise<QuizDayDoc> {
  const col = db.collection<QuizDayDoc>(C.quizdays);
  const existing = await col.findOne({ _id: date });
  if (existing) return existing;
  const cards = await db.collection<CardDoc>(C.cards).find({}, { projection: { name: 1, setName: 1, rarity: 1, image: 1, cm: 1 } }).toArray();
  if (cards.length < 5) throw new HttpError(503, 'marché pas encore scanné : reviens après le premier passage');
  const picks = dailyQuestions(quizSeed(date), ALL_IDS, cards.map((c) => ({ ...c, id: c._id })));
  const byId = new Map(cards.map((c) => [c._id, c]));
  const questions: Question[] = picks.map((q: any) => {
    if (q.kind === 'silhouette') return { kind: 'silhouette', pokemon: q.pokemon };
    const c = byId.get(q.card)!;
    return {
      kind: 'price',
      card: { id: c._id, name: c.name, setName: c.setName, rarity: c.rarity, image: c.image, price: c.cm.trend!, avg30: c.cm.avg30 },
    };
  });
  try {
    await col.insertOne({ _id: date, questions, createdAt: new Date().toISOString() });
  } catch (e: any) {
    if (e?.code !== 11000) throw e; // tiré en même temps par un autre appel : on relit
  }
  return (await col.findOne({ _id: date }))!;
}

const hintsFor = (pokemonId: number, n: number) => {
  const p = pokemonById(pokemonId)!;
  const out: any[] = [];
  if (n >= 1) out.push({ kind: 'types', types: p.types.map(typeTriple) });
  if (n >= 2) out.push({ kind: 'letter', names: p.names });
  return out;
};

/** Ce que voit le joueur : jamais la réponse d'une question pas encore terminée. */
function publicQuestion(q: Question, a: Answer, i: number, date: string) {
  if (q.kind === 'silhouette') {
    const p = pokemonById(q.pokemon)!;
    const done = finished(a);
    return {
      kind: q.kind, index: i,
      image: done ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${p.id}.png`
        : `/api/quiz/img?date=${date}&i=${i}`,
      state: {
        status: a.status === 'todo' ? 'playing' : a.status, tries: a.tries, hints: hintsFor(q.pokemon, a.hints),
        reveal: done ? { id: p.id, names: p.names } : null, score: a.score, wrong: false,
      },
    };
  }
  const { price, avg30, ...card } = q.card;
  return {
    kind: q.kind, index: i, card,
    result: finished(a) ? { guess: a.guess, score: a.score, price, avg30 } : null,
  };
}

const playId = (user: string, date: string) => `${user}|${date}`;

async function loadPlay(db: Db, user: string, date: string, n: number): Promise<QuizDoc> {
  const doc = await db.collection<QuizDoc>(C.quiz).findOne({ _id: playId(user, date) });
  return doc ?? { _id: playId(user, date), user, date, answers: Array.from({ length: n }, () => ({ ...EMPTY })), total: 0, done: false, updatedAt: '' };
}

async function userStreak(db: Db, user: string, today: string) {
  const dates = await db.collection<QuizDoc>(C.quiz).distinct('date', { user, done: true });
  return streak(dates as string[], today);
}

function summary(day: QuizDayDoc, play: QuizDoc, date: string) {
  return {
    date, number: dayNumber(date), total: play.total, max: day.questions.length * 100, done: play.done,
    questions: day.questions.map((q, i) => publicQuestion(q, play.answers[i], i, date)),
    share: play.done ? shareText(date, play.answers.map((a) => a.score), play.total) : null,
  };
}

export async function daily(db: Db, user: string, date: string) {
  const day = await getDay(db, date);
  const play = await loadPlay(db, user, date, day.questions.length);
  return { ...summary(day, play, date), streak: await userStreak(db, user, date) };
}

/** Une action du joueur sur la question i : guess (nom), price (estimation), hint, giveup. */
export async function act(db: Db, user: string, date: string, body: any) {
  const day = await getDay(db, date);
  const i = Number(body?.index);
  const q = day.questions[i];
  if (!Number.isInteger(i) || !q) throw new HttpError(400, 'question inconnue');
  const play = await loadPlay(db, user, date, day.questions.length);
  const a = play.answers[i];
  if (finished(a)) throw new HttpError(409, 'question déjà jouée');
  const action = String(body?.action || '');

  if (q.kind === 'price') {
    const guess = Number(body?.price);
    if (action !== 'price' || !(guess > 0) || guess > 1_000_000) throw new HttpError(400, 'estimation invalide');
    Object.assign(a, { status: 'done', guess, score: priceScore(guess, q.card.price) });
  } else {
    a.status = 'playing';
    if (action === 'hint') {
      if (a.hints >= 2) throw new HttpError(409, 'plus d’indice disponible');
      a.hints += 1;
    } else if (action === 'giveup') {
      Object.assign(a, { status: 'lost', score: 0 });
    } else if (action === 'guess') {
      const guess = String(body?.guess ?? '').slice(0, 40);
      if (!guess.trim()) throw new HttpError(400, 'réponse vide');
      if (nameMatches(guess, allNames(pokemonById(q.pokemon)!))) Object.assign(a, { status: 'won', score: silhouetteScore(true, a.hints) });
      else {
        a.tries += 1;
        if (a.tries >= MAX_TRIES) Object.assign(a, { status: 'lost', score: 0 });
      }
    } else throw new HttpError(400, 'action inconnue');
  }

  play.total = play.answers.reduce((s, x) => s + x.score, 0);
  play.done = play.answers.every(finished);
  play.updatedAt = new Date().toISOString();
  await db.collection<QuizDoc>(C.quiz).replaceOne({ _id: play._id }, play, { upsert: true });

  const out = publicQuestion(q, a, i, date);
  if (q.kind === 'silhouette' && action === 'guess' && a.status === 'playing') (out as any).state.wrong = true;
  return {
    question: out, total: play.total, done: play.done,
    share: play.done ? shareText(date, play.answers.map((x) => x.score), play.total) : null,
    streak: play.done ? await userStreak(db, user, date) : undefined,
  };
}

/** Pokémon d'une question silhouette, seulement pour le jour même ou un jour passé (jamais à l'avance). */
export async function silhouetteOf(db: Db, date: string, i: number, today: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) throw new HttpError(404, 'défi inconnu');
  const day = await db.collection<QuizDayDoc>(C.quizdays).findOne({ _id: date });
  const q = day?.questions[i];
  if (!q || q.kind !== 'silhouette') throw new HttpError(404, 'image inconnue');
  return q.pokemon;
}

export type Period = 'day' | 'week' | 'all';

export async function leaderboard(db: Db, period: Period, today: string, me: string | null) {
  const match: any = { done: true };
  if (period === 'day') match.date = today;
  else if (period === 'week') match.date = { $gte: addDays(today, -6), $lte: today };
  const rows = await db.collection<QuizDoc>(C.quiz).aggregate<{ _id: string; score: number; games: number; best: number }>([
    { $match: match },
    { $group: { _id: '$user', score: { $sum: '$total' }, games: { $sum: 1 }, best: { $max: '$total' } } },
    { $sort: { score: -1, best: -1 } },
    { $limit: 50 },
  ]).toArray();
  const ids = rows.map((r) => r._id);
  const [users, plays] = await Promise.all([
    db.collection(C.users).find({ _id: { $in: ids } } as any, { projection: { name: 1, avatar: 1, trainer: 1 } }).toArray(),
    db.collection<QuizDoc>(C.quiz).find({ user: { $in: ids }, done: true }, { projection: { user: 1, date: 1 } }).toArray(),
  ]);
  const byUser = new Map(users.map((u: any) => [u._id, u]));
  const dates = new Map<string, string[]>();
  for (const p of plays) (dates.get(p.user) ?? dates.set(p.user, []).get(p.user)!).push(p.date);
  return {
    period, date: today,
    rows: rows.map((r, k) => ({
      rank: k + 1, id: r._id, name: byUser.get(r._id)?.name ?? '?', avatar: byUser.get(r._id)?.avatar ?? null,
      pokemon: byUser.get(r._id)?.trainer?.pokemon ?? null, type: byUser.get(r._id)?.trainer?.type ?? null,
      score: r.score, games: r.games, best: r.best, streak: streak(dates.get(r._id) ?? [], today), me: r._id === me,
    })),
  };
}
