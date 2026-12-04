// Accès à l'API (fonctions Vercel). Si l'API ou la base ne répondent pas, le site reste en mode « fichiers »
// (lecture seule depuis le repo GitHub), comme avant le backend.

const TOKEN_KEY = 'pokeinvest.accessCode';

export function getToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
}
export function setToken(code) {
  try { code ? localStorage.setItem(TOKEN_KEY, code) : localStorage.removeItem(TOKEN_KEY); } catch { /* navigation privée */ }
}

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function api(path, { method = 'GET', body, auth = false } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) headers.Authorization = `Bearer ${getToken()}`;
  const res = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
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
