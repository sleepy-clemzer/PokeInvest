import test from 'node:test';
import assert from 'node:assert/strict';
import { LORE, loreOfDay } from './lore.js';
import { pokemonById } from './pokedex.js';

test('chaque anecdote existe en trois langues et vise un vrai Pokémon', () => {
  for (const l of LORE) {
    assert.ok(pokemonById(l.id), `Pokémon ${l.id}`);
    for (const lang of ['fr', 'en', 'es']) assert.ok(l[lang]?.length > 20, `${l.id} ${lang}`);
  }
});

test('une anecdote par jour, stable et variée', () => {
  assert.equal(loreOfDay('2026-12-05'), loreOfDay('2026-12-05'));
  const week = new Set(['01', '02', '03', '04', '05', '06', '07'].map((d) => loreOfDay(`2026-12-${d}`)));
  assert.ok(week.size >= 5);
  assert.ok(loreOfDay('2026-12-05') < LORE.length);
});
