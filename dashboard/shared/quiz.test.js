import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dailyQuestions, dayNumber, nameMatches, normalize, priceScore, priceToSlider, shareText, silhouetteScore,
  sliderToPrice, streak,
} from './quiz.js';

test('normalize enlève accents, casse et ponctuation', () => {
  assert.equal(normalize('Pêchaminus'), 'pechaminus');
  assert.equal(normalize('M. Mime'), 'mmime');
  assert.equal(normalize('Nidoran♀'), 'nidoranf');
});

test('nameMatches accepte toutes les langues et une faute au-delà de 5 lettres', () => {
  const names = ['Noctali', 'Umbreon', 'Umbreon'];
  assert.ok(nameMatches('noctali', names));
  assert.ok(nameMatches('NOCTALLI', names));
  assert.ok(nameMatches('umbreon', names));
  assert.ok(!nameMatches('', names));
  assert.ok(!nameMatches('mentali', names));
  // nom court : pas de faute admise
  assert.ok(!nameMatches('Mex', ['Mew', 'Mew', 'Mew']));
});

test('scores silhouette selon les indices', () => {
  assert.equal(silhouetteScore(true, 0), 100);
  assert.equal(silhouetteScore(true, 1), 60);
  assert.equal(silhouetteScore(true, 2), 30);
  assert.equal(silhouetteScore(false, 0), 0);
});

test('Juste Prix : 100 exact, ~63 à ×1,5, 0 à ×3', () => {
  assert.equal(priceScore(50, 50), 100);
  assert.equal(priceScore(75, 50), 63);
  assert.equal(priceScore(100 / 3, 50) > 60, true);
  assert.equal(priceScore(150, 50), 0);
  assert.equal(priceScore(10, 50), 0);
  assert.equal(priceScore(0, 50), 0);
});

test('curseur logarithmique réversible', () => {
  assert.equal(sliderToPrice(0), 5);
  assert.equal(sliderToPrice(1000), 5000);
  for (const p of [10, 42, 120, 900]) assert.ok(Math.abs(sliderToPrice(priceToSlider(p)) - p) / p < 0.03);
});

test('défi du jour : déterministe, 10 questions alternées, sans doublon', () => {
  const ids = Array.from({ length: 1025 }, (_, i) => i + 1);
  const cards = Array.from({ length: 50 }, (_, i) => ({ id: `c${i}`, image: 'x', cm: { trend: 10 + i } }));
  cards.push({ id: 'sans-image', cm: { trend: 99 } });
  const a = dailyQuestions('graine', ids, cards);
  assert.deepEqual(a, dailyQuestions('graine', ids, [...cards].reverse()));
  assert.notDeepEqual(a, dailyQuestions('autre', ids, cards));
  assert.equal(a.length, 10);
  assert.deepEqual(a.map((q) => q.kind), Array.from({ length: 10 }, (_, i) => (i % 2 ? 'price' : 'silhouette')));
  assert.equal(new Set(a.map((q) => q.pokemon ?? q.card)).size, 10);
  assert.ok(!a.some((q) => q.card === 'sans-image'));
});

test('série et partage', () => {
  assert.equal(streak(['2026-12-05', '2026-12-06', '2026-12-07'], '2026-12-07'), 3);
  assert.equal(streak(['2026-12-05', '2026-12-06'], '2026-12-07'), 2);
  assert.equal(streak(['2026-12-04', '2026-12-06'], '2026-12-07'), 1);
  assert.equal(streak([], '2026-12-07'), 0);
  assert.equal(dayNumber('2026-12-05'), 1);
  assert.equal(shareText('2026-12-06', [100, 50, 10, 0], 160), 'Dresseur Capital #2 · 160/400\n🟩🟨🟧🟥');
});
