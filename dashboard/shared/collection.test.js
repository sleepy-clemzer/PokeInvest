import test from 'node:test';
import assert from 'node:assert/strict';
import { priceOn, valueHistory, valueSummary } from './collection.js';

test('priceOn : dernier relevé connu, sinon le premier', () => {
  const s = [['2026-11-01', 10], ['2026-11-10', 20]];
  assert.equal(priceOn(s, '2026-10-01'), 10);
  assert.equal(priceOn(s, '2026-11-05'), 10);
  assert.equal(priceOn(s, '2026-11-30'), 20);
  assert.equal(priceOn([], '2026-11-30'), null);
});

test('valeur jour par jour, selon la date d’ajout', () => {
  const r = valueHistory({
    today: '2026-12-05',
    owned: [
      { card: 'a', addedAt: '2026-12-01T10:00:00Z' },
      { card: 'b', addedAt: '2026-12-03T08:00:00Z' }, // sans historique : prix du jour
      { card: 'c', addedAt: '2026-12-04T08:00:00Z', price: 500 }, // cote saisie : fixe
    ],
    series: new Map([['a', [['2026-12-01', 100], ['2026-12-03', 110], ['2026-12-04', 120]]]]),
    current: new Map([['a', 125], ['b', 5]]),
  });
  assert.deepEqual(r.points.map((p) => [p.date, p.value, p.cards]), [
    ['2026-12-01', 100, 1], ['2026-12-02', 100, 1], ['2026-12-03', 115, 2], ['2026-12-04', 625, 3], ['2026-12-05', 630, 3],
  ]);
  const a = r.cards.find((c) => c.card === 'a');
  assert.deepEqual([a.then, a.now, a.gain], [100, 125, 25]);
  const s = valueSummary(r, 2);
  assert.equal(s.value, 630);
  assert.equal(s.gain, 25);
  assert.equal(s.change, 515); // 630 - 115
});

test('classeur vide, et fenêtre limitée', () => {
  assert.deepEqual(valueHistory({ owned: [], series: new Map(), current: new Map(), today: '2026-12-05' }).points, []);
  const r = valueHistory({ owned: [{ card: 'a', addedAt: '2024-01-01' }], series: new Map(), current: new Map([['a', 3]]), today: '2026-12-05', maxDays: 10 });
  assert.equal(r.points.length, 11);
  assert.equal(r.start, '2026-11-25');
});
