import test from 'node:test';
import assert from 'node:assert/strict';
import { gradingVerdict } from './grading.js';

test('sans prix, pas de verdict', () => {
  assert.equal(gradingVerdict({ raw: 0, psa10: 100 }), null);
  assert.equal(gradingVerdict({ raw: 10, psa10: null }), null);
});

test('un gros écart vaut le coup', () => {
  const v = gradingVerdict({ raw: 50, psa10: 400, psa9: 120, fee: 25, shipping: 15, sellPct: 10, chance10: 30 });
  assert.equal(v.multiple, 8);
  assert.equal(v.gain10, 270); // 360 - 50 - 40
  assert.equal(v.gainOther, 18); // 108 - 50 - 40
  assert.equal(v.expected, 93.6);
  assert.equal(v.verdict, 'go');
  assert.equal(v.breakEven, 0);
});

test('un petit écart ne paie pas les frais', () => {
  const v = gradingVerdict({ raw: 20, psa10: 45, fee: 25, shipping: 15 });
  assert.equal(v.verdict, 'no');
});

test('seuil de rentabilité en chances de 10', () => {
  const v = gradingVerdict({ raw: 100, psa10: 300, fee: 25, shipping: 15, sellPct: 0, chance10: 10 });
  // si 10 : +160 ; sinon revendue brute : -40 → il faut 20 % de 10
  assert.equal(v.breakEven, 20);
  assert.equal(v.verdict, 'risky');
});
