import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SESSION_SECRET = 's'.repeat(40);
const { signSession, verifySession, cookies } = await import('./auth.js');

test('session signée : valide, falsifiée, expirée', () => {
  const tok = signSession('discord:42', 1_000);
  assert.equal(verifySession(tok, 2_000), 'discord:42');
  const [p, s] = tok.split('.');
  const forged = Buffer.from(JSON.stringify({ uid: 'discord:1', exp: 9e15 })).toString('base64url');
  assert.equal(verifySession(`${forged}.${s}`, 2_000), null);
  assert.equal(verifySession(`${p}.${s.slice(0, -2)}xx`, 2_000), null);
  assert.equal(verifySession(tok, 1_000 + 31 * 86_400_000), null);
  assert.equal(verifySession(undefined), null);
});

test('lecture des cookies', () => {
  assert.deepEqual(cookies({ headers: { cookie: 'a=1; pi_session=x%3Dy' } } as any), { a: '1', pi_session: 'x=y' });
});
