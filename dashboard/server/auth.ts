// Connexion avec Discord (OAuth2, scope « identify ») et session signée dans un cookie HttpOnly.
// Pas de service tiers : Discord vérifie l'identité, l'API ne garde que l'identifiant, le pseudo et l'avatar.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { HttpError, type Req, type Res } from './http.js';

export const SESSION_COOKIE = 'pi_session';
export const STATE_COOKIE = 'pi_oauth_state';
const SESSION_DAYS = 30;

export interface DiscordUser { id: string; username: string; global_name?: string | null; avatar?: string | null }

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new HttpError(503, 'SESSION_SECRET manquant ou trop court (32 caractères minimum)');
  return s;
}

/** Graine secrète du défi du jour : personne ne peut calculer les questions à l'avance. */
export const quizSeed = (date: string) => createHmac('sha256', secret()).update(`quiz:${date}`).digest('hex');

const b64 = (s: string) => Buffer.from(s).toString('base64url');
const sign = (payload: string) => createHmac('sha256', secret()).update(payload).digest('base64url');

/** Jeton de session : base64url(JSON { uid, exp }).signature */
export function signSession(uid: string, now = Date.now()): string {
  const payload = b64(JSON.stringify({ uid, exp: now + SESSION_DAYS * 86_400_000 }));
  return `${payload}.${sign(payload)}`;
}

export function verifySession(token: string | undefined, now = Date.now()): string | null {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = sign(payload);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const { uid, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return typeof uid === 'string' && typeof exp === 'number' && exp > now ? uid : null;
  } catch {
    return null;
  }
}

export function cookies(req: Req): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function setCookie(res: Res, name: string, value: string, maxAgeSec: number) {
  const secure = process.env.NODE_ENV === 'development' ? '' : '; Secure';
  const prev = res.getHeader('Set-Cookie');
  const list = Array.isArray(prev) ? prev : prev ? [String(prev)] : [];
  res.setHeader('Set-Cookie', [...list, `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`]);
}

/** Identifiant de l'utilisateur connecté, ou erreur 401. */
export function requireUser(req: Req): string {
  const uid = verifySession(cookies(req)[SESSION_COOKIE]);
  if (!uid) throw new HttpError(401, 'connexion requise');
  return uid;
}

export const currentUser = (req: Req): string | null => {
  try {
    return verifySession(cookies(req)[SESSION_COOKIE]);
  } catch {
    return null;
  }
};

/* ---------- Discord ---------- */

export function appUrl(req: Req): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || 'localhost:5173';
  const proto = (req.headers['x-forwarded-proto'] as string) || (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

function discordConfig() {
  const id = process.env.DISCORD_CLIENT_ID;
  const sec = process.env.DISCORD_CLIENT_SECRET;
  if (!id || !sec) throw new HttpError(503, 'connexion Discord non configurée (DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET)');
  return { id, secret: sec };
}

export const redirectUri = (req: Req) => `${appUrl(req)}/api/auth/callback`;

export function loginUrl(req: Req, state: string): string {
  const q = new URLSearchParams({
    client_id: discordConfig().id, response_type: 'code', scope: 'identify',
    redirect_uri: redirectUri(req), state, prompt: 'none',
  });
  return `https://discord.com/oauth2/authorize?${q}`;
}

export const newState = () => randomBytes(16).toString('base64url');

/** Échange le code contre l'identité Discord de l'utilisateur. */
export async function discordIdentity(req: Req, code: string, fetchImpl: typeof fetch = fetch): Promise<DiscordUser> {
  const { id, secret: sec } = discordConfig();
  const tokenRes = await fetchImpl('https://discord.com/api/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: id, client_secret: sec, grant_type: 'authorization_code', code, redirect_uri: redirectUri(req) }),
  });
  if (!tokenRes.ok) throw new HttpError(401, `Discord a refusé la connexion (HTTP ${tokenRes.status})`);
  const { access_token: token } = await tokenRes.json() as { access_token: string };
  const meRes = await fetchImpl('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${token}` } });
  if (!meRes.ok) throw new HttpError(401, `profil Discord indisponible (HTTP ${meRes.status})`);
  return meRes.json() as Promise<DiscordUser>;
}

export const avatarUrl = (u: DiscordUser) =>
  u.avatar ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=64` : null;
