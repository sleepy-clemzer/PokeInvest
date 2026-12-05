import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardImages, ptcgSetId, setLogos } from './images.js';

test('identifiants pokemontcg.io', () => {
  assert.equal(ptcgSetId('sv03.5'), 'sv3pt5');
  assert.equal(ptcgSetId('me02.5'), 'me2pt5');
  assert.equal(ptcgSetId('me06'), 'me6');
  assert.equal(ptcgSetId('swsh7'), 'swsh7');
  assert.equal(ptcgSetId('swsh12.5gg'), 'swsh12pt5gg');
  assert.equal(ptcgSetId('sm7.5'), 'sm75');
  assert.equal(ptcgSetId('hgssp'), 'hsp');
  assert.equal(ptcgSetId('30th'), 'me55');
  assert.equal(ptcgSetId('2012bw'), 'mcd12');
});

test('ordre des images à essayer', () => {
  assert.deepEqual(cardImages('sv03.5-199', 'https://assets.tcgdex.net/en/sv/sv03.5/199'), [
    'https://assets.tcgdex.net/en/sv/sv03.5/199/low.webp',
    'https://images.pokemontcg.io/sv3pt5/199.png',
  ]);
  // TCGdex sans image : seulement pokemontcg.io, numéro tel quel puis sans zéros
  assert.deepEqual(cardImages('mep-001', null, 'high'), [
    'https://images.pokemontcg.io/mep/001_hires.png',
    'https://images.pokemontcg.io/mep/1_hires.png',
  ]);
  assert.deepEqual(cardImages('ecard3-H01', null).slice(-1), ['https://images.pokemontcg.io/ecard3/H1.png']);
  // image inconnue : adresse TCGdex déduite en premier
  assert.equal(cardImages('swsh7-215')[0], 'https://assets.tcgdex.net/en/swsh/swsh7/215/low.webp');
  assert.deepEqual(setLogos({ id: 'sv03.5' }), ['https://images.pokemontcg.io/sv3pt5/logo.png']);
});

test('cardImages : la carte en français d’abord, puis l’anglaise', () => {
  const l = cardImages('sv03.5-129', 'https://assets.tcgdex.net/en/sv/sv03.5/129', 'low', 'fr');
  assert.equal(l[0], 'https://assets.tcgdex.net/fr/sv/sv03.5/129/low.webp');
  assert.equal(l[1], 'https://assets.tcgdex.net/en/sv/sv03.5/129/low.webp');
  assert.equal(cardImages('sv03.5-129', undefined, 'low', 'en')[0], 'https://assets.tcgdex.net/en/sv/sv03.5/129/low.webp');
});

test('setLogos : logo local pour Règne Delta et les 30 ans, avant TCGdex', () => {
  assert.equal(setLogos({ id: 'me06', logo: null })[0], '/logos/me06.webp');
  assert.equal(setLogos({ id: '30th-c' })[0], '/logos/30th.webp');
  assert.ok(setLogos({ id: 'sv03.5', logo: 'https://x/l' })[0].startsWith('https://x/l'));
});
