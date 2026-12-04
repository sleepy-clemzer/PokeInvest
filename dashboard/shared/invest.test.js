import { test } from 'node:test';
import assert from 'node:assert/strict';
import { breakEven, buildPlan, marketIndex, movers30, scenarios, scoreCard, weights } from './invest.js';

const ctx = { usdEur: 0.9, today: '2026-12-05' };
const card = (id, trend, extra = {}) => ({
  id, name: `Carte ${id}`, set: extra.set || id.split('-')[0], setName: 'Set', localId: '1', release: '2024-06-01',
  cm: { trend, avg1: trend, avg7: trend * 0.97, avg30: trend * 0.9, low: trend * 0.85 }, usd: trend * 1.2, ...extra,
});

test('poids normalisés et ajustés par horizon', () => {
  for (const p of ['prudent', 'equilibre', 'dynamique']) {
    const w = weights(p, 'moyen');
    assert.ok(Math.abs(Object.values(w).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  }
  assert.ok(weights('equilibre', 'court').trend > weights('equilibre', 'long').trend);
});

test('score, exclusions et alertes', () => {
  const r = scoreCard(card('a-1', 100), 'equilibre', 'moyen', ctx);
  assert.ok(r.score > 50 && r.score <= 100);
  assert.equal(scoreCard(card('a-2', 5), 'equilibre', 'moyen', ctx).excluded, 'prix');
  assert.equal(scoreCard(card('a-3', 100, { usd: 1000 }), 'equilibre', 'moyen', ctx).excluded, 'anomalie');

  const bubble = scoreCard(card('a-4', 100, { cm: { trend: 100, avg7: 60, avg30: 50, low: 90 } }), 'dynamique', 'moyen', ctx);
  assert.ok(bubble.flags.some((f) => f.kind === 'bulle'));
  const fresh = scoreCard(card('a-5', 100, { release: '2026-11-01' }), 'equilibre', 'moyen', ctx);
  assert.ok(fresh.flags.some((f) => f.kind === 'reimpression'));
});

test('point mort : frais d achat et de revente', () => {
  // 100 € + 8 € de port, revendu avec 15 % de frais : il faut +27,1 %
  assert.equal(breakEven(100).toFixed(1), '27.1');
  assert.ok(breakEven(20) > breakEven(100)); // le port pèse plus sur les petites cartes
});

test('répartition du budget : plafonds, diversité, reste', () => {
  const cards = [
    card('x-1', 400), card('x-2', 90), card('x-3', 80), card('x-4', 70),
    card('y-1', 60, { set: 'y' }), card('y-2', 55, { set: 'y' }), card('z-1', 30, { set: 'z' }),
  ];
  const plan = buildPlan(cards, { budget: 300, profile: 'equilibre', horizon: 'moyen', ...ctx });
  assert.ok(plan.picks.length >= 3);
  assert.ok(plan.picks.every((p) => p.metrics.price <= 300 * plan.maxShare));
  const perSet = {};
  for (const p of plan.picks) perSet[p.card.set] = (perSet[p.card.set] || 0) + 1;
  assert.ok(Object.values(perSet).every((n) => n <= 2));
  const spent = plan.picks.reduce((s, p) => s + p.cost, 0);
  assert.ok(Math.abs(plan.remaining - (300 - spent)) < 1e-9);
  assert.ok(plan.remaining >= 0);

  const filtered = buildPlan(cards, { budget: 300, profile: 'equilibre', horizon: 'moyen', query: 'x-2', ...ctx });
  assert.deepEqual(filtered.picks.map((p) => p.card.id), ['x-2']);
});

test('scénarios, mouvements 30 j et indice', () => {
  const plan = buildPlan([card('a-1', 100)], { budget: 400, profile: 'equilibre', horizon: 'moyen', ...ctx });
  const s = scenarios(plan.picks);
  assert.equal(s.length, 4);
  assert.ok(s[0].gain < 0 && s[3].gain > 0);

  const m = movers30([card('a-1', 100), card('b-1', 50, { cm: { trend: 50, avg30: 60 } })], 1);
  assert.equal(m.up[0].card.id, 'a-1');
  assert.equal(m.down[0].card.id, 'b-1');

  const idx = marketIndex([
    { date: '2026-12-01', card_id: 'a', trend: '100' }, { date: '2026-12-01', card_id: 'b', trend: '50' },
    { date: '2026-12-02', card_id: 'a', trend: '110' }, { date: '2026-12-02', card_id: 'b', trend: '50' },
  ]);
  assert.equal(idx[0].index, 100);
  assert.ok(Math.abs(idx[1].index - 105) < 1e-9);
});
