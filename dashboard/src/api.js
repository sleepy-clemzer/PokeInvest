// Accès à l'API (fonctions Vercel). Si l'API ou la base ne répondent pas, le site reste en mode « fichiers »
// (lecture seule depuis le repo GitHub), comme avant le backend.

// La session est un cookie HttpOnly posé par /api/auth/callback : le navigateur l'envoie tout seul.
export const LOGIN_URL = '/api/auth/login';

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function api(path, { method = 'GET', body, auth = false } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`/api${path}`, { method, headers, credentials: 'same-origin', body: body === undefined ? undefined : JSON.stringify(body) });
  let data = null;
  try { data = await res.json(); } catch { /* réponse vide ou HTML */ }
  if (!res.ok) throw new ApiError(res.status, data?.error || `HTTP ${res.status}`);
  return data;
}

/** 'api' si l'API et la base répondent, sinon 'static'. */
export async function detectMode() {
  try {
    const h = await api('/health');
    return h?.db ? 'api' : 'static';
  } catch {
    return 'static';
  }
}

export const watchApi = {
  add: (entry) => api('/watchlist', { method: 'POST', body: entry, auth: true }),
  edit: (id, fields) => api(`/watchlist/${encodeURIComponent(id)}`, { method: 'PATCH', body: fields, auth: true }),
  remove: (id) => api(`/watchlist/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true }),
};

export const authApi = {
  me: () => api('/auth/me').then((r) => r.user).catch(() => null),
  logout: () => api('/auth/logout', { method: 'POST' }),
  saveProfile: (trainer) => api('/auth/profile', { method: 'POST', body: trainer }),
};

export const quizApi = {
  daily: () => api('/quiz/daily'),
  play: (body) => api('/quiz/play', { method: 'POST', body }),
  leaderboard: (period) => api(`/quiz/leaderboard?period=${period}`),
};

export const binderApi = {
  summary: () => api('/trainer/binder'),
  history: () => api('/trainer/binder-history'),
  set: (set) => api(`/trainer/binder-set?set=${encodeURIComponent(set)}`),
  cards: (cards) => api('/trainer/binder-cards', { method: 'POST', body: { cards } }),
  toggle: (cards, owned, total) => api('/trainer/binder-toggle', { method: 'POST', body: { cards, owned, total } }),
};

export const trainerApi = {
  card: (id) => api(`/trainer/card?id=${encodeURIComponent(id)}`),
  trade: (body) => api('/trainer/trade', { method: 'POST', body }),
  copy: (body) => api('/trainer/copy', { method: 'POST', body }),
  graded: (id) => api(`/trainer/graded?id=${encodeURIComponent(id)}`),
  sealed: () => api('/trainer/sealed'),
  setSealed: (body) => api('/trainer/sealed', { method: 'POST', body }),
  trades: () => api('/trainer/trades'),
  profile: (id) => api(`/trainer/profile${id ? `?id=${encodeURIComponent(id)}` : ''}`),
  settings: (body) => api('/trainer/settings', { method: 'POST', body }),
  pushKey: () => api('/trainer/push-key'),
  push: (subscription, on) => api('/trainer/push', { method: 'POST', body: { subscription, on } }),
};
