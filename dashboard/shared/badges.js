// Badges d'arène : définitions partagées (le serveur calcule, le site affiche).
export const BADGES = [
  { id: 'first-card', emoji: '🃏', color: '#f1dc8f' },
  { id: 'tracker', emoji: '👀', color: '#b9d7f0' },
  { id: 'complete', emoji: '📒', color: '#c6e5c0' },
  { id: 'streak7', emoji: '🔥', color: '#f6c6a8' },
  { id: 'quizmaster', emoji: '🧠', color: '#d9c7ef' },
  { id: 'profit', emoji: '📈', color: '#c9ebd8' },
  { id: 'trader', emoji: '🤝', color: '#f3cde0' },
  { id: 'master', emoji: '👑', color: '#f3e3a6' },
];
export const TRACKER_MIN = 25;
export const QUIZ_MASTER = 800;

/** Badges obtenus à partir des statistiques d'un dresseur. */
export function earnedBadges(s) {
  const got = {
    'first-card': s.ownedCards >= 1,
    tracker: s.watched >= TRACKER_MIN,
    complete: s.completeSets >= 1,
    streak7: s.bestStreak >= 7,
    quizmaster: s.bestQuiz >= QUIZ_MASTER,
    profit: s.inProfit >= 1,
    trader: s.tradeMatches >= 1,
  };
  got.master = Object.values(got).every(Boolean);
  return BADGES.map((b) => ({ id: b.id, earned: Boolean(got[b.id]) }));
}

/** Plus longue série de jours consécutifs (dates AAAA-MM-JJ). */
export function longestStreak(dates) {
  const days = [...new Set(dates)].sort().map((d) => Date.parse(`${d}T00:00:00Z`) / 86400000);
  let best = 0; let cur = 0;
  days.forEach((d, i) => { cur = i && d - days[i - 1] === 1 ? cur + 1 : 1; best = Math.max(best, cur); });
  return best;
}
