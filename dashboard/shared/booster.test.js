import test from 'node:test';
import assert from 'node:assert/strict';
import { boosterValue, makeRng, openBooster } from './booster.js';

const mk = (n, rarity, trend) => Array.from({ length: n }, (_, i) => ({ id: `x-${rarity}-${i}`, set: 'x', rarity, trend }));
const cards = [...mk(20, 'Common', 0.05), ...mk(15, 'Uncommon', 0.1), ...mk(8, 'Rare', 0.3), ...mk(5, 'Special illustration rare', 80)];
const analysis = { set: 'x', rows: [{ rarity: 'Special Illustration Rare', p: 0.25, cards: cards.filter((c) => c.trend === 80) }] };

test('un booster a 10 cartes dans le bon ordre', () => {
  const pulls = openBooster(analysis, cards, makeRng(1));
  assert.equal(pulls.length, 10);
  assert.deepEqual(pulls.slice(0, 9).map((p) => p.slot), ['common', 'common', 'common', 'common', 'uncommon', 'uncommon', 'uncommon', 'reverse', 'reverse']);
  assert.ok(['rare', 'hit'].includes(pulls[9].slot));
  assert.ok(pulls.slice(0, 4).every((p) => p.card.rarity === 'Common'));
});

test('les taux sont respectés sur beaucoup de boosters', () => {
  const rand = makeRng(7);
  let hits = 0;
  for (let i = 0; i < 4000; i++) if (openBooster(analysis, cards, rand)[9].slot === 'hit') hits++;
  assert.ok(Math.abs(hits / 4000 - 0.25) < 0.03, `${hits / 4000}`);
});

test('valeur du booster et meilleure carte', () => {
  const v = boosterValue([{ price: 0.05 }, { price: null }, { price: 80, card: { id: 'a' } }]);
  assert.equal(v.value, 80.05);
  assert.equal(v.best.card.id, 'a');
  assert.equal(v.unpriced, 1);
});

test('sans liste de cartes complète, on prend ce qu’il y a', () => {
  const pulls = openBooster({ set: 'y', rows: [] }, mk(3, 'Holo', 1).map((c) => ({ ...c, set: 'y' })), makeRng(3));
  assert.equal(pulls.length, 10);
});
