import test from 'node:test';
import assert from 'node:assert/strict';
import { statusSubject } from '../functions/api/weekly-status.js';
import { onRequestGet } from '../functions/api/health-check.js';

const status = (attention) => ({ rangeLabel: 'Dec 28 – Jan 3, 2027', totals: { active: 4, newFires: 7, awaiting: 3 }, attention: { silent: [], stale: [], ...attention } });

test('weekly status subject follows the Gershon.AI standard, problems first', () => {
  assert.equal(statusSubject(status()), 'Pulse by Gershon.AI - All clients - Weekly status Dec 28 – Jan 3, 2027 - 4 accounts · 7 replies · 3 awaiting');
  assert.match(statusSubject(status({ silent: [{}, {}] })), / - ⚠ 2 not collecting · 4 accounts · /);
  assert.match(statusSubject(status({ stale: [{}] })), / - ⚠ 1 not synced recently · /);
});

test('the collection alert is sent with the standard subject', async () => {
  const real = globalThis.fetch; let mail;
  globalThis.fetch = async (u, o) => { mail = JSON.parse(o.body); return new Response('{}'); };
  try {
    const store = { data: JSON.stringify({ scans: [{ timestamp: new Date(Date.now() - 80 * 3600000).toISOString(), count: 1 }], messages: [] }) };
    const env = { RESEND_API_KEY: 'k', PULSE_CRON_KEY: 'x'.repeat(40),
      PULSE_KV: { get: async (k, t) => (store[k] && (t === 'json' || t?.type === 'json') ? JSON.parse(store[k]) : store[k] ?? null), put: async () => {} } };
    const r = await onRequestGet({ env, request: new Request('https://p.test/api/health-check', { headers: { authorization: 'Bearer ' + 'x'.repeat(40) } }) });
    assert.ok(mail, 'no email: ' + r.status + ' ' + await r.clone().text());
    assert.match(mail.subject, /^Pulse by Gershon\.AI - Gershon Consulting - Collection stopped - ⚠ no sync in \d+h$/);
  } finally { globalThis.fetch = real; }
});
