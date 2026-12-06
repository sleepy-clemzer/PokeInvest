// Calendrier des sorties : prochaines extensions (liste tenue à la main dans releases.json) et rappel la veille.
import RAW from './releases.json' with { type: 'json' };
import { daysBetween } from './quiz.js';

export const RELEASES = [...RAW.releases].sort((a, b) => a.date.localeCompare(b.date));

/** Lendemain d'une date AAAA-MM-JJ. */
export function nextDay(date) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export const releaseName = (r, lang) => r.names?.[lang] || r.names?.en || r.id;

/** Extensions pas encore sorties (le jour de sortie compte encore), avec le nombre de jours restants. */
export function upcoming(today, list = RELEASES) {
  return list.filter((r) => r.date >= today).map((r) => ({ ...r, days: daysBetween(today, r.date) }));
}

/** Extensions qui sortent demain : c'est le jour du rappel. */
export const releasesTomorrow = (today, list = RELEASES) => list.filter((r) => r.date === nextDay(today));

/** Étapes d'une sortie, dans l'ordre : avant-premières, JCC Pokémon Live, boutiques. */
export function milestones(r) {
  return [['prerelease', r.prerelease], ['live', r.live], ['release', r.date]].filter(([, d]) => d).map(([kind, date]) => ({ kind, date }));
}

/** Fichier agenda (.ics) : la sortie sur toute la journée, avec une alarme la veille. */
export function toIcs(r, lang = 'fr', url = '') {
  const day = (d) => d.replaceAll('-', '');
  const esc = (s) => String(s).replace(/[\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const name = releaseName(r, lang);
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dresseur Capital//Sorties//FR', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${r.id}-${r.date}@pokeinvest`,
    `DTSTAMP:${day(r.date)}T000000Z`,
    `DTSTART;VALUE=DATE:${day(r.date)}`,
    `DTEND;VALUE=DATE:${day(nextDay(r.date))}`,
    `SUMMARY:${esc(`Sortie Pokémon : ${name}`)}`,
    r.highlight?.[lang] || r.highlight?.en ? `DESCRIPTION:${esc(r.highlight[lang] || r.highlight.en)}` : null,
    url ? `URL:${url}` : null,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(`Demain : ${name}`)}`, 'TRIGGER:-P1D', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean).join('\r\n');
}
