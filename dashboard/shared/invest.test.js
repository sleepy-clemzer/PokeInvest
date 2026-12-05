import { test } from 'node:test';
import assert from 'node:assert/strict';
import { breakEven, budgetSlots, buildPlan, marketIndex, movers30, parseAmounts, scenarios, scoreCard, weights } from './invest.js';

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
  // bruit écarté : +250 %, ou hausse du jour que la moyenne de la semaine contredit
  const noisy = movers30([card('a-1', 100), card('c-1', 350, { cm: { trend: 350, avg7: 300, avg30: 100 } }),
    card('d-1', 150, { cm: { trend: 150, avg7: 90, avg30: 100 } })], 5);
  assert.deepEqual(noisy.up.map((x) => x.card.id), ['a-1']);
  const crash = movers30([card('e-1', 30, { cm: { trend: 30, avg7: 40, avg30: 100 } }), card('f-1', 60, { cm: { trend: 60, avg7: 70, avg30: 100 } })], 5);
  assert.deepEqual(crash.down.map((x) => x.card.id), ['f-1'], 'une chute de -70 % est écartée');

  const idx = marketIndex([
    { date: '2026-12-01', card_id: 'a', trend: '100' }, { date: '2026-12-01', card_id: 'b', trend: '50' },
    { date: '2026-12-02', card_id: 'a', trend: '110' }, { date: '2026-12-02', card_id: 'b', trend: '50' },
  ]);
  assert.equal(idx[0].index, 100);
  assert.ok(Math.abs(idx[1].index - 105) < 1e-9);
});

test('lecture en clair : niveaux, appréciation, explications', async () => {
  const { level, scoreLabel, explain } = await import('./invest.js');
  assert.equal(level(0.8), 'high'); assert.equal(level(0.5), 'mid'); assert.equal(level(0.1), 'low');
  assert.equal(scoreLabel(80), 'top'); assert.equal(scoreLabel(62), 'good'); assert.equal(scoreLabel(50), 'ok'); assert.equal(scoreLabel(20), 'weak');
  const ex = explain({ parts: { trend: 0.77, stability: 0.84, cycle: 0.8, liquidity: 0.23, gap: 1 }, metrics: { m30: 12.4, gapPct: 35.2 } });
  assert.deepEqual(ex.map((e) => e.text.key), ['crit.trend.high', 'crit.stability.high', 'crit.cycle.high', 'crit.liquidity.low', 'crit.gap.high']);
  assert.deepEqual(ex[0].text.params, { m30: '+12' });
  assert.deepEqual(ex[4].text.params, { gap: '35' });
  assert.equal(explain({ parts: { trend: 0.5, stability: 0.5, cycle: 0.5, liquidity: 0.5, gap: 0.5 }, metrics: { m30: 0, gapPct: null } })[4].text.key, 'crit.gap.none');
});

test('hausse nécessaire pour rentrer dans ses frais et ampleur du marché', async () => {
  const { breakEvenMove, marketBreadth, SELL_FEES } = await import('./invest.js');
  const picks = [{ cost: 110, metrics: { price: 100 } }];
  assert.ok(Math.abs(breakEvenMove(picks) - (110 / (100 * (1 - SELL_FEES)) - 1) * 100) < 1e-9);
  assert.equal(breakEvenMove([]), null);
  const cards = [{ cm: { trend: 110, avg30: 100 } }, { cm: { trend: 90, avg30: 100 } }, { cm: { trend: 101, avg30: 100 } }, { cm: { trend: 50 } }];
  assert.deepEqual(marketBreadth(cards), { up: 1, down: 1, flat: 1 });
});

test('stratégie « acheter en baisse » : la carte sous sa moyenne passe devant celle qui monte', () => {
  const up = card('u-1', 100, { cm: { trend: 100, avg1: 100, avg7: 95, avg30: 85, low: 92 } });
  const dip = card('d-1', 100, { cm: { trend: 100, avg1: 100, avg7: 102, avg30: 120, low: 92 } });
  const sDip = (c) => scoreCard(c, 'equilibre', 'moyen', { ...ctx, strategy: 'dip' });
  const sMom = (c) => scoreCard(c, 'equilibre', 'moyen', { ...ctx, strategy: 'momentum' });
  assert.ok(sDip(dip).score > sDip(up).score);
  assert.ok(sMom(up).score > sMom(dip).score);
  // carte en train de s'effondrer : alerte et pénalité
  const crash = scoreCard(card('c-1', 100, { cm: { trend: 100, avg1: 100, avg7: 140, avg30: 200, low: 92 } }), 'equilibre', 'moyen', { ...ctx, strategy: 'dip' });
  assert.ok(crash.flags.some((f) => f.kind === 'chute'));
});

test('état de la carte : décote sur le prix', () => {
  const nm = scoreCard(card('e-1', 100), 'equilibre', 'moyen', { ...ctx, condition: 'NM' });
  const ex = scoreCard(card('e-1', 100), 'equilibre', 'moyen', { ...ctx, condition: 'EX' });
  assert.equal(nm.metrics.price, 100);
  assert.equal(ex.metrics.price, 85);
  assert.equal(ex.metrics.ref, 100);
});

test('parts du budget : nombre de cartes ou montants précis', () => {
  assert.deepEqual(budgetSlots({ split: 'count', budget: 300, count: 3 }), [100, 100, 100]);
  assert.deepEqual(budgetSlots({ split: 'amounts', budget: 0, amounts: parseAmounts('100 + 200') }), [200, 100]);
  assert.equal(budgetSlots({ split: 'auto', budget: 300 }), null);
  const cards = [card('a-1', 190), card('b-1', 150, { set: 'b' }), card('c-1', 95, { set: 'c' }), card('d-1', 40, { set: 'd' })];
  const plan = buildPlan(cards, { profile: 'equilibre', horizon: 'moyen', slots: [200, 100], usdEur: 0.9, today: '2026-12-05' });
  assert.equal(plan.budget, 300);
  assert.deepEqual(plan.picks.map((p) => p.card.id), ['a-1', 'c-1']); // 190 + 8 de port ≤ 200 ; 95 + 3 ≤ 100
  assert.deepEqual(plan.missing, []);
  const none = buildPlan(cards, { profile: 'equilibre', horizon: 'moyen', slots: [5000], usdEur: 0.9, today: '2026-12-05' });
  assert.deepEqual(none.missing, [5000]);
});
