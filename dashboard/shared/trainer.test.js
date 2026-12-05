import test from 'node:test';
import assert from 'node:assert/strict';
import { QUESTIONS, TYPES, parseTrainer, personalityRanking, typeBySlug } from './trainer.js';

test('18 types avec noms traduits et couleurs', () => {
  assert.equal(TYPES.length, 18);
  for (const t of TYPES) {
    assert.ok(t.names.fr && t.names.en && t.names.es, t.slug);
    assert.match(t.color, /^#[0-9a-f]{6}$/);
  }
  assert.equal(typeBySlug('fire').names.fr, 'Feu');
});

test('chaque type peut sortir du test, chaque réponse vise des types existants', () => {
  const seen = new Set();
  for (const q of QUESTIONS) for (const [, slugs] of q.a) for (const s of slugs) { assert.ok(typeBySlug(s), s); seen.add(s); }
  assert.equal(seen.size, 18);
});

test('classement de personnalité', () => {
  // énergique, volcan, midi, soirée, fonce, s'entraîne → Feu
  assert.equal(personalityRanking([3, 0, 1, 0, 0, 1])[0].slug, 'fire');
  // nuit, mystérieux, discret → Ténèbres ou Spectre en tête
  assert.ok(['dark', 'ghost'].includes(personalityRanking([2, 3, 3, 1, 2, 3])[0].slug));
  assert.equal(personalityRanking([]).length, 18);
});

test('validation du profil', () => {
  assert.deepEqual(parseTrainer({ type: 'dark', pokemon: 197 }), { trainer: { type: 'dark', pokemon: 197 } });
  assert.ok(parseTrainer({ type: 'lumière', pokemon: 1 }).error);
  assert.ok(parseTrainer({ type: 'fire', pokemon: 0 }).error);
  assert.ok(parseTrainer({ type: 'fire', pokemon: 1026 }).error);
  assert.ok(parseTrainer({ type: 'fire', pokemon: '6.5' }).error);
});
