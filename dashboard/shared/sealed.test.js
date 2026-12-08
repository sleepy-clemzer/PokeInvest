import test from 'node:test';
import assert from 'node:assert/strict';
import { bestPrice, groupListings, isNoise, listingLang, priceStats, productType, setKey, shopLinks } from './sealed.js';

test('type de produit en anglais et en français', () => {
  assert.equal(productType('ME05: Pitch Black Elite Trainer Box'), 'etb');
  assert.equal(productType('Pitch Black Pokemon Center Elite Trainer Box'), 'etb-pc');
  assert.equal(productType('Coffret Dresseur d’Élite Nuit Noire FR'), 'etb');
  assert.equal(productType('Display 36 boosters Nuit Noire'), 'display');
  assert.equal(productType('Mega Evolution Enhanced Booster Box'), 'display');
  assert.equal(productType('Pitch Black Booster Bundle'), 'bundle');
  assert.equal(productType('Mega Evolution Ultra-Premium Collection'), 'upc');
  assert.equal(productType('Pitch Black Booster Pack'), 'booster');
  assert.equal(productType('Pokébox Méga-Lucario'), 'tin');
  assert.equal(productType('Tripack Nuit Noire'), 'blister');
  assert.equal(productType('Pitch Black Code Card'), null);
});

test('annonces à ignorer et langue', () => {
  assert.ok(isNoise('ETB vide Nuit Noire'));
  assert.ok(isNoise('Display Japonais Storm Emerald'));
  assert.ok(isNoise('Lot de 3 ETB Nuit Noire'));
  assert.ok(!isNoise('Coffret Dresseur d’Élite Nuit Noire FR neuf scellé'));
  assert.equal(listingLang('ETB Nuit Noire FR scellé'), 'fr');
  assert.equal(listingLang('Pitch Black ETB English sealed'), 'en');
  assert.equal(listingLang('Pitch Black ETB sealed'), null);
});

test('statistiques : 1er quartile et médiane', () => {
  assert.equal(priceStats([10]), null);
  assert.deepEqual(priceStats([50, 60, 70, 80, 90]), { low: 60, median: 70, count: 5 });
});

test('regroupement des annonces par type et langue', () => {
  const g = groupListings([
    { title: 'ETB Nuit Noire FR', price: 60, url: 'a' },
    { title: 'ETB Nuit Noire FR scellé', price: 70, url: 'b' },
    { title: 'Pitch Black ETB English', price: 80, url: 'c' },
    { title: 'Pitch Black ETB', price: 5, url: 'photo' },
    { title: 'ETB vide', price: 10, url: 'd' },
    { title: 'Booster Nuit Noire', price: 6, url: 'e' },
  ]);
  assert.deepEqual(Object.keys(g).sort(), ['booster', 'etb']);
  assert.equal(g.etb.all.count, 4);
  assert.equal(g.etb.fr.median, 65);
  assert.equal(g.etb.en, null); // une seule annonce anglaise
  assert.deepEqual(g.etb.cheapest.map((c) => c.url), ['a', 'b', 'c']); // la « photo » à 5 € est écartée
});

test('rapprochement des noms et liens', () => {
  assert.equal(setKey('ME05: Pitch Black'), 'pitch black');
  assert.equal(setKey('SV: Prismatic Evolutions'), 'prismatic evolutions');
  assert.equal(setKey('Scarlet & Violet—151'), 'scarlet violet 151');
  const l = Object.fromEntries(shopLinks('Nuit Noire', 'etb'));
  assert.equal(l.Amazon, 'https://www.amazon.fr/s?k=pokemon%20Nuit%20Noire');
  assert.match(l.eBay, /LH_BIN=1/);
  assert.equal(Object.keys(l).length, 8);
  for (const u of Object.values(l)) assert.match(u, /^https:\/\//);
});

test('liens : Cardmarket en anglais, boutiques en recherche large', async () => {
  const { productLinks, storeLinks } = await import('./sealed.js');
  const p = Object.fromEntries(productLinks({ fr: 'Règne Delta', en: 'Delta Reign' }, 'etb'));
  assert.match(p.Cardmarket, /searchString=Delta%20Reign%20elite%20trainer%20box$/);
  assert.match(p.eBay, /_nkw=pokemon%20R%C3%A8gne%20Delta%20coffret/);
  const st = Object.fromEntries(storeLinks('Règne Delta'));
  assert.equal(Object.keys(st).length, 6);
  assert.match(st.Micromania, /q=pokemon%20R%C3%A8gne%20Delta$/);
});

test('meilleur prix', () => {
  assert.deepEqual(bestPrice({ tcgplayer: 55, ebay: { fr: { low: 59 }, en: { low: 52 } } }), { source: 'ebay-en', price: 52 });
  assert.equal(bestPrice({}), null);
});

test('valeur du scellé possédé : médiane eBay VF, puis VA, puis TCGplayer', async () => {
  const { sealedValue } = await import('./sealed.js');
  assert.deepEqual(sealedValue({ tcgplayer: 70, ebay: { fr: { low: 80, median: 92, count: 21 } } }), { eur: 92, source: 'ebay-fr', count: 21 });
  assert.equal(sealedValue({ tcgplayer: 70, ebay: { fr: { low: 80, median: 92, count: 1 }, en: { low: 60, median: 75, count: 4 } } }).source, 'ebay-en');
  assert.deepEqual(sealedValue({ tcgplayer: 70, ebay: null }), { eur: 70, source: 'tcgplayer' });
  assert.equal(sealedValue({ tcgplayer: null, ebay: null }), null);
});
