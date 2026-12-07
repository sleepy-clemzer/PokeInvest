import { test } from 'node:test';
import assert from 'node:assert/strict';
import { numKey, setCode, usdOf } from './jp-prices.js';

test('numéros et codes de set PPT', () => {
  assert.equal(numKey('142/103'), '142');
  assert.equal(numKey('001'), '1');
  assert.equal(numKey('325/S-P'), '325');
  assert.equal(numKey('tg05'), 'TG05');
  assert.equal(setCode('M6a: MEGA Expansion 30th Celebration'), 'm6a');
  assert.equal(setCode('Wind from the Sea'), null);
});

test('prix en dollars : market, sinon variante', () => {
  assert.equal(usdOf({ prices: { market: 129.18 } }), 129.18);
  assert.equal(usdOf({ prices: { market: null }, variants: { Holofoil: { marketPrice: 51.83 } } }), 51.83);
  assert.equal(usdOf({ prices: {} }), null);
});
