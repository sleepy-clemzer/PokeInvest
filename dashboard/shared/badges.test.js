import test from 'node:test';
import assert from 'node:assert/strict';
import { BADGES, earnedBadges, longestStreak } from './badges.js';

test('badges : chaque condition, et Maître quand tout est obtenu', () => {
  const none = earnedBadges({ ownedCards: 0, watched: 0, completeSets: 0, bestStreak: 0, bestQuiz: 0, inProfit: 0, tradeMatches: 0 });
  assert.equal(none.length, BADGES.length);
  assert.ok(none.every((b) => !b.earned));
  const some = earnedBadges({ ownedCards: 3, watched: 25, completeSets: 0, bestStreak: 7, bestQuiz: 500, inProfit: 1, tradeMatches: 0 });
  assert.deepEqual(some.filter((b) => b.earned).map((b) => b.id), ['first-card', 'tracker', 'streak7', 'profit']);
  const all = earnedBadges({ ownedCards: 1, watched: 30, completeSets: 1, bestStreak: 9, bestQuiz: 820, inProfit: 2, tradeMatches: 1 });
  assert.ok(all.every((b) => b.earned));
});

test('plus longue série de jours', () => {
  assert.equal(longestStreak([]), 0);
  assert.equal(longestStreak(['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-06']), 3);
});
