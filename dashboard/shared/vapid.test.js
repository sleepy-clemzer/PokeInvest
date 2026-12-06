import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vapidSubject } from './vapid.js';

test('subject VAPID : toujours une URL valide', () => {
  assert.equal(vapidSubject('mailto:a@b.fr'), 'mailto:a@b.fr');
  assert.equal(vapidSubject(' a@b.fr '), 'mailto:a@b.fr');
  assert.equal(vapidSubject('"a@b.fr"'), 'mailto:a@b.fr');
  assert.equal(vapidSubject('https://pokeinvest.app'), 'https://pokeinvest.app');
  assert.equal(vapidSubject('dashboard-seven-xi-67.vercel.app'), 'https://dashboard-seven-xi-67.vercel.app');
  assert.equal(vapidSubject('http://x.fr'), 'https://x.fr');
  assert.equal(vapidSubject(''), 'mailto:pokeinvest@example.com');
  assert.equal(vapidSubject('n importe quoi'), 'mailto:pokeinvest@example.com');
});
