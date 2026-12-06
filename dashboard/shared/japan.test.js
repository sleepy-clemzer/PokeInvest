import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JP_SETS, isJa, jaId, jaImageBase, jaRaw, jpSet, jpSetsOf } from './japan.js';
import { cardImages, setLogos } from './images.js';

test('les identifiants japonais sont préfixés et réversibles', () => {
  assert.equal(jaId('SV2a-201'), 'ja.SV2a-201');
  assert.equal(jaId('ja.SV2a-201'), 'ja.SV2a-201');
  assert.equal(jaRaw('ja.SV2a-201'), 'SV2a-201');
  assert.ok(isJa('ja.neo1-1'));
  assert.ok(!isJa('neo1-1'));
});

test('catalogue : extensions japonaises triées, plus récentes d’abord, avec leurs équivalents', () => {
  assert.ok(JP_SETS.length > 100);
  assert.ok(JP_SETS.every((s, i) => i === 0 || JP_SETS[i - 1].releaseDate >= s.releaseDate));
  assert.equal(jpSet('SV2a').pair, 'sv03.5');
  assert.equal(jpSet('ja.M4').pair, 'me04');
  assert.deepEqual(jpSetsOf('me01').map((s) => s.raw).sort(), ['M1L', 'M1S']);
  assert.ok(JP_SETS.every((s) => /^ja\.[\w.]+$/.test(s.id)));
});

test('images : seulement TCGdex japonais, logo de l’extension équivalente', () => {
  assert.equal(jaImageBase('ja.SV2a-201'), 'https://assets.tcgdex.net/ja/SV/SV2a/201');
  const lim = 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpc';
  assert.deepEqual(cardImages('ja.SV2a-201', undefined), ['https://assets.tcgdex.net/ja/SV/SV2a/201/low.webp', `${lim}/SV2a/SV2a_201_R_JP_SM.png`]);
  assert.deepEqual(cardImages('ja.M4-001', null, 'high'), ['https://assets.tcgdex.net/ja/M/M4/001/high.webp', `${lim}/M4/M4_1_R_JP_LG.png`]);
  assert.deepEqual(cardImages('ja.SV2a-201', 'https://x/ja/SV/SV2a/201', 'high')[0], 'https://x/ja/SV/SV2a/201/high.webp');
  assert.ok(setLogos(jpSet('SV2a'))[0].includes('/en/sv/sv03.5/logo'));
  assert.ok(setLogos(jpSet('PMCG1')).some((u) => u.includes('/base1/')));
  assert.ok(setLogos(jpSet('S9'))[0].endsWith('/en/swsh/swsh9/logo.webp'));
  assert.deepEqual(setLogos(jpSet('MF')), []);
});

test('extension japonaise pas encore dans TCGdex : M7 depuis jp-extra.json', async () => {
  const { jpExtraSet, jpExtraCard } = await import('./japan.js');
  const s = jpExtraSet('M7');
  assert.equal(s.cards.length, 114);
  assert.equal(s.cards[56].name, 'メガルカリオZex');
  assert.equal(jpExtraCard('M7-114').rarity, 'Mega Hyper Rare');
  assert.equal(jpSet('M7').pair, 'me07');
  assert.equal(jpExtraSet('SV2a'), null);
});
