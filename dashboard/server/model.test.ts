import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daysBefore, historyToRows, historyUpdate, isCardId, monthsBack, parseWatchInput, type HistoryDoc } from './model.js';

test('historique : ligne → mise à jour → lignes', () => {
  const op = historyUpdate({ date: '2026-12-04', card_id: 'sv03.5-199', source: 'cardmarket', metric: 'trend', price: 291.05 });
  assert.equal(op.updateOne.filter._id, 'sv03.5-199:2026-12');
  assert.equal(op.updateOne.update.$set['s.cardmarket:trend.04'], 291.05);

  const doc: HistoryDoc = { _id: 'sv03.5-199:2026-12', card: 'sv03.5-199', month: '2026-12',
    s: { 'cardmarket:trend': { '04': 291.05, '05': 300 }, 'tcgplayer:market-holofoil': { '04': 330 } } };
  const rows = historyToRows([doc], '2026-12-05');
  assert.deepEqual(rows, [{ date: '2026-12-05', card_id: 'sv03.5-199', source: 'cardmarket', metric: 'trend', price: 300, currency: 'EUR' }]);
  assert.equal(historyToRows([doc]).find((r) => r.source === 'tcgplayer')?.currency, 'USD');
});

test('dates et mois', () => {
  assert.deepEqual(monthsBack('2026-12-04', 45), ['2026-10', '2026-11', '2026-12']);
  assert.deepEqual(monthsBack('2026-01-10', 5), ['2026-01']);
  assert.equal(daysBefore('2026-03-01', 1), '2026-02-28');
});

test('validation des entrées de watchlist', () => {
  assert.ok(isCardId('sv03.5-199') && isCardId('me06-001') && isCardId('swshp-SWSH050'));
  assert.ok(!isCardId('../etc') && !isCardId('nope') && !isCardId({ $gt: '' }));
  const ok = parseWatchInput({ id: 'me06-001', achat: '12.345', alerte: 15 });
  assert.ok(ok.ok && ok.value._id === 'me06-001' && ok.value.achat === 12.35 && ok.value.nom === 'me06-001');
  assert.equal(parseWatchInput({ id: 'me06-001', achat: -1 }).ok, false);
  assert.equal(parseWatchInput({ id: { $ne: 1 } }).ok, false);
  const patch = parseWatchInput({ achat: null, prixMax: 50 }, true);
  assert.ok(patch.ok && patch.value.achat === null && patch.value.prixMax === 50 && !('_id' in patch.value));
});
