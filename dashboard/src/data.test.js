import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexPrices, variation, imageUrl, buildRows, portfolio, topMovers, chartData } from './data.js';

const rows = [];
const add = (date, id, source, metric, price) => rows.push({ date, card_id: id, source, metric, price: String(price), currency: 'EUR' });
for (let d = 1; d <= 10; d++) {
  const date = `2026-12-${String(d).padStart(2, '0')}`;
  add(date, 'sv03.5-199', 'cardmarket', 'trend', 100 + (d >= 8 ? 20 : 0));
  add(date, 'sv03.5-199', 'cardmarket', 'avg30', 100);
  add(date, 'swsh7-215', 'cardmarket', 'trend', 500 - (d >= 10 ? 100 : 0));
  add(date, 'swsh7-215', 'tcgplayer', 'market-holofoil', 600);
}
const series = indexPrices(rows);

test('variation sur 7 jours', () => {
  assert.equal(variation(series.get('sv03.5-199|cardmarket|trend'), 7), 20);
  assert.equal(variation(series.get('swsh7-215|cardmarket|trend'), 7), -20);
  assert.equal(variation(series.get('sv03.5-199|cardmarket|trend'), 30), null); // historique trop court
});

test('image TCGdex', () => {
  assert.equal(imageUrl('sv03.5-199'), 'https://assets.tcgdex.net/en/sv/sv03.5/199/low.webp');
  assert.equal(imageUrl('swsh7-215'), 'https://assets.tcgdex.net/en/swsh/swsh7/215/low.webp');
});

test('lignes, portefeuille et classements', () => {
  const wl = [{ id: 'sv03.5-199', nom: 'Dracaufeu', achat: 100 }, { id: 'swsh7-215', nom: 'Noctali' }];
  const r = buildRows(wl, series);
  assert.equal(r[0].price, 120);
  assert.equal(r[0].gainPct, 20);
  assert.equal(r[1].tcgPrice, 600);

  const p = portfolio(r);
  assert.equal(p.count, 1);
  assert.equal(p.value, 120);
  assert.ok(Math.abs(p.netGain - 2) < 1e-9); // 120 × 0,85 − 100

  const m = topMovers(r);
  assert.equal(m.up[0].id, 'sv03.5-199');
  assert.equal(m.down[0].id, 'swsh7-215');
});

test('données du graphique', () => {
  const c = chartData(series, 'sv03.5-199');
  assert.equal(c.cardmarket.length, 10);
  assert.deepEqual(c.cardmarket[9], { date: '2026-12-10', trend: 120, avg30: 100 });
  assert.equal(chartData(series, 'swsh7-215').tcgplayer.length, 10);
});
