import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCHEDULE, jobFor, call } from '../cron-worker/worker.mjs';
import { cronKeyOk } from '../functions/_cron-key.js';

test('wrangler crons match the Worker schedule', () => {
  const toml = readFileSync(new URL('../cron-worker/wrangler.toml', import.meta.url), 'utf8');
  const crons = JSON.parse(toml.match(/crons\s*=\s*(\[.*\])/)[1]);
  assert.deepEqual(crons.sort(), Object.keys(SCHEDULE).sort());
});

test('weekly status runs once, at 7 AM New York, winter and summer', () => {
  const winter = jobFor('22 12 * * MON', new Date('2027-01-04T12:22:00Z'));
  assert.equal(winter.path, '/api/weekly-status');
  assert.equal(jobFor('22 11 * * MON', new Date('2027-01-04T11:22:00Z')), null);
  assert.equal(jobFor('22 11 * * MON', new Date('2027-06-07T11:22:00Z')).path, '/api/weekly-status');
  assert.equal(jobFor('22 12 * * MON', new Date('2027-06-07T12:22:00Z')), null);
  assert.equal(jobFor('17 6 * * *', new Date()).path, '/api/health-check');
  assert.equal(jobFor('0 0 * * *'), null);
});

test('the client weekly report is never on the Worker', () => {
  for (const j of Object.values(SCHEDULE)) assert.notEqual(j.path, '/api/daily-report');
});

test('call sends the key as a bearer and retries a 500 once per delay', async () => {
  const seen = [];
  const fetchImpl = async (url, init) => { seen.push([url, init.headers.Authorization]); return new Response('x', { status: seen.length < 2 ? 500 : 200 }); };
  const r = await call('/api/health-check', { PULSE_CRON_KEY: 'k'.repeat(64) }, { fetchImpl, sleep: async () => {}, base: 'https://p.test' });
  assert.equal(r.status, 200);
  assert.equal(seen.length, 2);
  assert.equal(seen[0][1], 'Bearer ' + 'k'.repeat(64));
  const none = await call('/api/health-check', {}, { fetchImpl });
  assert.equal(none.ok, false);
});

test('cron key: only a long key in a bearer header matches', () => {
  const key = 'a'.repeat(64);
  const req = (h) => new Request('https://p.test/', { headers: h });
  assert.equal(cronKeyOk(req({ Authorization: 'Bearer ' + key }), { PULSE_CRON_KEY: key }), true);
  assert.equal(cronKeyOk(req({ Authorization: 'Bearer ' + key + 'x' }), { PULSE_CRON_KEY: key }), false);
  assert.equal(cronKeyOk(req({}), { PULSE_CRON_KEY: key }), false);
  assert.equal(cronKeyOk(req({ Authorization: 'Bearer short' }), { PULSE_CRON_KEY: 'short' }), false);
  assert.equal(cronKeyOk(req({ Authorization: 'Bearer ' }), {}), false);
});
