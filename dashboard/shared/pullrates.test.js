import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DATA, analyzeSet, atLeastOne, chaseCards, findSet, packsFor, simulate, summary } from './pullrates.js';

test('données : 22 extensions sourcées, raretés reliées à des cartes', () => {
  assert.equal(DATA.sets.length, 22);
  for (const s of DATA.sets) {
    assert.match(s.source.url, /^https:\/\/www\.tcgplayer\.com\//);
    assert.ok(s.packs >= 700);
    for (const r of s.rates) {
      if (r.pct != null) assert.ok(r.pct > 0 && r.pct < 100 && r.oneIn > 0, `${s.set} ${r.rarity}`);
      if (r.tcgdex && r.pct != null) assert.ok(r.count > 0, `${s.set} ${r.rarity} sans cartes`);
    }
  }
});

test('probabilités', () => {
  assert.ok(Math.abs(atLeastOne(0.5, 2) - 0.75) < 1e-12);
  assert.equal(packsFor(0.5, 0.5), 1);
  // SIR précise de Destined Rivals : 1,06 % / 11 cartes ≈ 1 booster sur 1 038
  const dri = analyzeSet(findSet('sv10'));
  const sir = dri.rows.find((r) => r.tcgdex === 'Special illustration rare');
  assert.equal(sir.count, 11);
  assert.equal(Math.round(1 / sir.specific), 1038);
  assert.equal(packsFor(sir.specific, 0.5), 719);
});

test('valeur moyenne, cartes recherchées et simulation', () => {
  const entry = { set: 'x', packs: 1000, source: { url: 'u' }, rates: [
    { rarity: 'SIR', pct: 10, oneIn: 10, tcgdex: 'Special illustration rare', count: 2 },
    { rarity: 'Foil', pct: 30, oneIn: 3, tcgdex: null, variant: true },
  ] };
  const cards = [
    { id: 'x-1', set: 'x', rarity: 'Special illustration rare', trend: 100 },
    { id: 'x-2', set: 'x', rarity: 'Special illustration rare', trend: 20 },
  ];
  const a = analyzeSet(entry, cards);
  assert.equal(a.evPerPack, 0.1 * 60); // 10 % × prix moyen 60 € ; la variante ne compte pas
  const chase = chaseCards(a, 5);
  assert.equal(chase[0].card.id, 'x-1');
  assert.equal(chase[0].oneIn, 20);
  assert.equal(chase[0].openCost, 100); // 5 € × 20 boosters en moyenne

  const sim = simulate(a, 36, 180, { trials: 4000 });
  assert.ok(Math.abs(sim.mean - 36 * 6) < 20, `moyenne ${sim.mean}`);
  assert.ok(sim.pWin > 0.3 && sim.pWin < 0.8);
  assert.deepEqual(simulate(a, 36, 180, { trials: 500, seed: 7 }), simulate(a, 36, 180, { trials: 500, seed: 7 }));
  assert.equal(summary(entry, cards).sirOneIn, 10);
});
