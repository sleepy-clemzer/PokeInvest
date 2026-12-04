// Petits utilitaires HTTP communs aux fonctions /api (format Vercel Node : req, res).
import { timingSafeEqual, createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export type Req = IncomingMessage & { query?: Record<string, string | string[]>; body?: unknown };
export type Res = ServerResponse;

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function send(res: Res, status: number, data: unknown, cache?: string) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache ?? 'no-store');
  res.end(JSON.stringify(data));
}

export const param = (req: Req, name: string): string | undefined => {
  const v = req.query?.[name];
  return Array.isArray(v) ? v[0] : v;
};

/** Corps JSON (Vercel le parse déjà ; sinon on le lit). */
export async function jsonBody(req: Req): Promise<any> {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > 64_000) throw new HttpError(413, 'corps trop volumineux');
    chunks.push(c as Buffer);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    throw new HttpError(400, 'JSON invalide');
  }
}

const digest = (s: string) => createHash('sha256').update(s).digest();

/** Vérifie le code d'accès (en-tête Authorization: Bearer <code>), en temps constant. */
export function requireAccess(req: Req) {
  const expected = process.env.ACCESS_CODE;
  if (!expected) throw new HttpError(503, "ACCESS_CODE non configuré sur le serveur");
  const header = req.headers.authorization || '';
  const given = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!given || !timingSafeEqual(digest(given), digest(expected))) throw new HttpError(401, "code d'accès invalide");
}

/** Enveloppe un handler : méthodes autorisées + erreurs → JSON. */
export function handler(methods: Record<string, (req: Req, res: Res) => Promise<void>>) {
  return async (req: Req, res: Res) => {
    const fn = methods[req.method || 'GET'];
    if (!fn) {
      res.setHeader('Allow', Object.keys(methods).join(', '));
      return send(res, 405, { error: 'méthode non autorisée' });
    }
    try {
      await fn(req, res);
    } catch (e: any) {
      const status = e instanceof HttpError ? e.status : e?.status || 500;
      if (status >= 500) console.error(e);
      send(res, status, { error: status >= 500 && !(e instanceof HttpError) && !e?.status ? 'erreur interne' : e.message });
    }
  };
}
