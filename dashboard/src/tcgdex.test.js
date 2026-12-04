import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardImage, matchSets, normalizeSetId, watchlistEntry } from './tcgdex.js';

const sets = [
  { id: 'me06', name: 'Delta Reign' },
  { id: '30th', name: '30th Celebration' },
  { id: 'sv03.5', name: '151' },
  { id: 'swsh7', name: 'Evolving Skies' },
];

test('normalisation des identifiants', () => {
  assert.equal(normalizeSetId('ME06'), 'me6');
  assert.equal(normalizeSetId('sv03.5'), 'sv3.5');
  assert.equal(normalizeSetId('30th'), '30th');
});

test('recherche de collections', () => {
  assert.deepEqual(matchSets(sets, 'me6').map((s) => s.id), ['me06']);
  assert.deepEqual(matchSets(sets, 'ME06').map((s) => s.id), ['me06']);
  assert.deepEqual(matchSets(sets, '30').map((s) => s.id), ['30th']);
  assert.deepEqual(matchSets(sets, 'sv3.5').map((s) => s.id), ['sv03.5']);
  assert.deepEqual(matchSets(sets, 'skies').map((s) => s.id), ['swsh7']);
  assert.equal(matchSets(sets, '').length, 4);
});

test('images et ligne de watchlist', () => {
  assert.equal(cardImage('https://assets.tcgdex.net/en/me/me06/1', 'high'), 'https://assets.tcgdex.net/en/me/me06/1/high.webp');
  assert.equal(cardImage(undefined), null);
  assert.equal(
    watchlistEntry({ id: 'me06-1', name: 'Pikachu', set: { name: 'Delta Reign' } }),
    '{"id":"me06-1","nom":"Pikachu (Delta Reign)","achat":null,"alerte":15}',
  );
});
