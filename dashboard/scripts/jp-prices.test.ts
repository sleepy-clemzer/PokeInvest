import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardsOf, groupCode, jpKey, numKey, usdOf } from './jp-prices.js';

test('numéros, identifiants et codes de set', () => {
  assert.equal(numKey('142/103'), '142');
  assert.equal(numKey('001'), '1');
  assert.equal(numKey('tg05'), 'TG05');
  assert.equal(jpKey('ja.M6a-017'), 'ja.M6a-17');
  assert.equal(jpKey('ja.SV2a-201'), 'ja.SV2a-201');
  assert.equal(groupCode({ abbreviation: 'm6a', name: 'M6a: MEGA Expansion 30th Celebration' }), 'm6a');
  assert.equal(groupCode({ name: 'M1L: Mega Brave' }), 'm1l');
  assert.equal(groupCode({ name: 'Expansion Pack' }), null);
});

test('prix : market holo, sinon médian', () => {
  assert.equal(usdOf([{ subTypeName: 'Holofoil', marketPrice: 126.82, midPrice: 158.98 }]), 126.82);
  assert.equal(usdOf([{ subTypeName: 'Normal', marketPrice: null, midPrice: 2 }]), 2);
  assert.equal(usdOf([]), null);
});

test('cartes d\'un set : boosters ignorés, version simple préférée', () => {
  const m = cardsOf([
    { productId: 1, name: 'MEGA Expansion Booster Box', extendedData: [] },
    { productId: 2, name: 'Pikachu - 001/103 (Master Ball)', extendedData: [{ name: 'Number', value: '001/103' }] },
    { productId: 3, name: 'Pikachu - 001/103', extendedData: [{ name: 'Number', value: '001/103' }] },
  ]);
  assert.equal(m.size, 1);
  assert.equal(m.get('1').productId, 3);
});
