import test from 'node:test';
import assert from 'node:assert/strict';
import { RELEASES, milestones, nextDay, releaseName, releasesTomorrow, toIcs, upcoming } from './releases.js';

const list = [
  { id: 'a', names: { fr: 'Alpha', en: 'Alpha EN' }, date: '2027-02-06', prerelease: '2027-01-23', live: '2027-02-04' },
  { id: 'b', names: { en: 'Beta' }, date: '2026-11-06' },
];

test('nextDay passe les mois et les années', () => {
  assert.equal(nextDay('2026-12-31'), '2027-01-01');
  assert.equal(nextDay('2028-02-28'), '2028-02-29');
});

test('upcoming garde les sorties à venir et compte les jours', () => {
  const u = upcoming('2026-12-05', list);
  assert.deepEqual(u.map((r) => [r.id, r.days]), [['a', 63]]);
  assert.equal(upcoming('2027-02-06', list)[0].days, 0);
});

test('releasesTomorrow : le rappel tombe la veille', () => {
  assert.deepEqual(releasesTomorrow('2027-02-05', list).map((r) => r.id), ['a']);
  assert.equal(releasesTomorrow('2027-02-06', list).length, 0);
});

test('noms et étapes', () => {
  assert.equal(releaseName(list[1], 'fr'), 'Beta');
  assert.deepEqual(milestones(list[0]).map((m) => m.kind), ['prerelease', 'live', 'release']);
});

test('fichier agenda avec alarme la veille', () => {
  const ics = toIcs(list[0], 'fr');
  assert.match(ics, /DTSTART;VALUE=DATE:20270206/);
  assert.match(ics, /DTEND;VALUE=DATE:20270207/);
  assert.match(ics, /TRIGGER:-P1D/);
  assert.match(ics, /SUMMARY:Sortie Pokémon : Alpha/);
});

test('la liste livrée est triée et bien formée', () => {
  for (const r of RELEASES) {
    assert.match(r.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(r.names.fr && r.names.en);
    assert.ok(r.sources?.length);
  }
  assert.deepEqual(RELEASES.map((r) => r.date), [...RELEASES.map((r) => r.date)].sort());
});
