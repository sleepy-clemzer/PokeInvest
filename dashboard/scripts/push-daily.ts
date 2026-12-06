// Rappel du Défi du jour : une notification aux dresseurs abonnés qui n'ont pas encore joué aujourd'hui.
// Et la veille d'une sortie d'extension : un rappel à tous les abonnés.
// Lancé chaque matin par GitHub Actions (.github/workflows/push.yml).
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:…), MONGODB_URI, APP_URL
import { vapidSubject } from '../shared/vapid.js';
import webpush from 'web-push';
import type { Db } from 'mongodb';
import { closeDb, getDb } from '../server/db.js';
import { COLLECTIONS, type PushDoc } from '../server/model.js';
import { dayNumber, parisDate } from '../shared/quiz.js';
import { RELEASES, type Release, releaseName, releasesTomorrow } from '../shared/releases.js';

export async function sendDailyReminders(db: Db, send: (sub: PushDoc['sub'], payload: string) => Promise<unknown>, date = parisDate()) {
  const subs = await db.collection<PushDoc>(COLLECTIONS.push).find({}).toArray();
  const played = new Set((await db.collection(COLLECTIONS.quiz).find({ date, done: true }, { projection: { user: 1 } }).toArray()).map((d: any) => d.user));
  const payload = JSON.stringify({
    title: `🏆 Défi du jour n° ${dayNumber(date)}`,
    body: 'Quel est ce Pokémon ? Le Juste Prix ? Tes 10 questions du jour t’attendent.',
    url: '/?tab=quiz&game=daily',
    tag: `daily-${date}`,
  });
  let sent = 0; let removed = 0; let skipped = 0;
  for (const s of subs) {
    if (played.has(s.user)) { skipped++; continue; }
    try {
      await send(s.sub, payload);
      sent++;
    } catch (e: any) {
      // abonnement expiré ou révoqué : on l'oublie
      if (e?.statusCode === 404 || e?.statusCode === 410) { await db.collection<PushDoc>(COLLECTIONS.push).deleteOne({ _id: s._id }); removed++; }
      else console.error('envoi impossible :', e?.statusCode ?? '', e?.message ?? e);
    }
  }
  return { subscriptions: subs.length, sent, skipped, removed };
}

/** La veille d'une sortie : « Demain, Poings Fluides arrive en boutique ». */
export async function sendReleaseReminders(db: Db, send: (sub: PushDoc['sub'], payload: string) => Promise<unknown>,
  date = parisDate(), list: Release[] = RELEASES) {
  const releases = releasesTomorrow(date, list);
  if (!releases.length) return { releases: 0, sent: 0, removed: 0 };
  const subs = await db.collection<PushDoc>(COLLECTIONS.push).find({}).toArray();
  let sent = 0; let removed = 0;
  for (const r of releases) {
    const payload = JSON.stringify({
      title: `📅 Demain : ${releaseName(r, 'fr')}`,
      body: 'La nouvelle extension sort demain en boutique. Prépare ton classeur !',
      url: '/?tab=calendar',
      tag: `release-${r.id}`,
    });
    for (const s of subs) {
      try { await send(s.sub, payload); sent++; } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) { await db.collection<PushDoc>(COLLECTIONS.push).deleteOne({ _id: s._id }); removed++; }
        else console.error('envoi impossible :', e?.statusCode ?? '', e?.message ?? e);
      }
    }
  }
  return { releases: releases.length, sent, removed };
}

if (process.argv[1]?.endsWith('push-daily.ts')) {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    console.log('Clés VAPID absentes : pas de notification.');
    process.exit(0);
  }
  webpush.setVapidDetails(vapidSubject(VAPID_SUBJECT), VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  const db = await getDb();
  const r = await sendDailyReminders(db, (sub, payload) => webpush.sendNotification(sub, payload, { TTL: 6 * 3600 }));
  const send = (sub: PushDoc['sub'], payload: string) => webpush.sendNotification(sub, payload, { TTL: 12 * 3600 });
  const releases = await sendReleaseReminders(db, send);
  console.log(JSON.stringify({ daily: r, releases }));
  await closeDb();
}
