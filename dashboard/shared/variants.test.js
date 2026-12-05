import test from 'node:test';
import assert from 'node:assert/strict';
import { cardVariants, copyOptions, copyValue, hasFirstEdition, variantKey } from './variants.js';

// Extraits réels de TCGdex (5 décembre 2026)
const charizard = {
  variants_detailed: [
    { type: 'holo', subtype: 'unlimited', size: 'standard', thirdParty: { cardmarket: 273699, tcgplayer: 42382 },
      pricing: { cardmarket: { trend: 286.93 }, tcgplayer: { holofoil: { marketPrice: 907.27 } } } },
    { type: 'holo', subtype: 'shadowless', size: 'standard', stamp: ['1st-edition'], thirdParty: { tcgplayer: 106999, cardmarket: 660224 },
      pricing: { cardmarket: { trend: 3096.21 }, tcgplayer: null } },
    { type: 'holo', subtype: 'shadowless', size: 'standard', thirdParty: { tcgplayer: 106999, cardmarket: 660224 },
      pricing: { cardmarket: { trend: 3096.21 }, tcgplayer: null } },
    { type: 'holo', subtype: '1999-2000-copyright', size: 'standard' },
  ],
};
const jolteon = {
  variants_detailed: [
    { type: 'holo', size: 'standard', thirdParty: { cardmarket: 273801 },
      pricing: { cardmarket: { trend: 56.03 }, tcgplayer: { '1st-edition-holofoil': { marketPrice: 278.06 }, 'unlimited-holofoil': { marketPrice: 108.7 } } } },
    { type: 'holo', size: 'standard', stamp: ['1st-edition'], thirdParty: { cardmarket: 273801 },
      pricing: { cardmarket: { trend: 56.03 }, tcgplayer: { '1st-edition-holofoil': { marketPrice: 278.06 }, 'unlimited-holofoil': { marketPrice: 108.7 } } } },
    { type: 'normal', size: 'jumbo', pricing: { cardmarket: { trend: 13 } } },
  ],
};

test('Dracaufeu du set de base : 4 versions, prix mixte signalé pour la fiche partagée', () => {
  const v = cardVariants(charizard, 0.86);
  assert.deepEqual(v.map((x) => x.key), ['unlimited', 'shadowless|1st-edition', 'shadowless', '1999-2000-copyright']);
  assert.deepEqual(v[0], { key: 'unlimited', labels: ['variant.unlimited'], first: false, eur: 286.93, source: 'cardmarket', mixed: false });
  assert.equal(v[1].first, true);
  assert.deepEqual(v[1].labels, ['variant.first', 'variant.shadowless']);
  assert.equal(v[1].mixed, true, '1re édition et Shadowless partagent la même fiche Cardmarket');
  assert.equal(v[2].mixed, true);
  assert.equal(v[3].eur, null);
});

test('Jungle : prix TCGplayer propre à chaque édition, converti en euros', () => {
  const v = cardVariants(jolteon, 0.9);
  assert.deepEqual(v.map((x) => x.key), ['holo', 'holo|1st-edition']);
  // fiche Cardmarket partagée avec la 1re édition : on préfère le prix TCGplayer « unlimited »
  assert.equal(v[0].source, 'tcgplayer');
  assert.equal(v[0].eur, Math.round(108.7 * 0.9 * 100) / 100);
  assert.equal(v[1].source, 'tcgplayer');
  assert.equal(v[1].eur, Math.round(278.06 * 0.9 * 100) / 100);
  assert.equal(v[1].mixed, false);
});

test('carte en une seule version : rien à choisir ; valeur d’un exemplaire', () => {
  assert.deepEqual(cardVariants({ variants_detailed: [{ type: 'holo', size: 'standard' }] }, 1), []);
  assert.deepEqual(cardVariants({}, 1), []);
  assert.equal(variantKey({ type: 'holo', stamp: ['b', 'a'] }), 'holo|a|b');
  assert.equal(copyValue({ price: 9000, priceAuto: 3096 }, 287), 9000);
  assert.equal(copyValue({ priceAuto: 3096 }, 287), 3096);
  assert.equal(copyValue(null, 287), 287);
  assert.equal(copyValue({}, undefined), null);
});

test('données traduites (TCGdex en français) : versions toujours reconnues', () => {
  const fr = { variants_detailed: [
    { type: 'Holo', subtype: 'illimité', size: 'Standard', thirdParty: { cardmarket: 1 }, pricing: { cardmarket: { trend: 372.28 } } },
    { type: 'Holo', subtype: 'sans ombre', size: 'Standard', stamp: ['1re Édition'], thirdParty: { cardmarket: 2 }, pricing: { cardmarket: { trend: 3096.21 } } },
    { type: 'Holo', subtype: 'sans ombre', size: 'Standard', thirdParty: { cardmarket: 2 }, pricing: { cardmarket: { trend: 3096.21 } } },
  ] };
  const v = cardVariants(fr, 0.86);
  assert.equal(v.length, 3);
  assert.equal(v[1].key, 'sans ombre|1st-edition');
  assert.equal(v[1].first, true);
  assert.equal(v[1].mixed, true);
});

test('langue de l’exemplaire : pas de Shadowless en français', () => {
  const card = { ...charizard, variants: { firstEdition: true }, pricing: { cardmarket: { trend: 372.28 } } };
  assert.ok(hasFirstEdition(card));
  assert.equal(copyOptions(card, 0.86, 'en').length, 4);
  const fr = copyOptions(card, 0.86, 'fr');
  assert.deepEqual(fr.map((v) => v.key), ['unlimited', '1st-edition']);
  assert.equal(fr[0].eur, 286.93, 'illimitée : prix Cardmarket de la version Unlimited');
  assert.equal(fr[1].eur, null, '1re édition française : pas de prix automatique fiable');
  // carte moderne : la langue ne change rien
  const modern = { variants: { firstEdition: false }, variants_detailed: [{ type: 'normal', size: 'standard' }, { type: 'reverse', size: 'standard' }] };
  assert.ok(!hasFirstEdition(modern));
  assert.deepEqual(copyOptions(modern, 1, 'fr').map((v) => v.key), ['normal', 'reverse']);
});
