// /api/weekly for the weekly board: who may read it, and the figures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest as gate } from '../functions/_middleware.js';
import { onRequest, accountRow, boardWeek } from '../functions/api/weekly.js';
import { pass, refused, KEYS_URL, keysResponse } from './dash-pass.mjs';

const NOW = Date.now(), ago = d => new Date(NOW - d * 86400000).toISOString();
const kv = {
  admin: { clients: [{ id: 'a', name: 'Alpha', status: 'active', users: [] }, { id: 'b', name: 'Beta', status: 'active', users: [] }, { id: 's', name: 'Gone', status: 'suspended', users: [] }, { id: 'e', name: 'Empty', status: 'active', users: [] }] },
  'data:a': { scans: [{ timestamp: ago(0.5) }, { timestamp: ago(9) }], messages: [{ status: 'Red' }, { status: 'Red', done: true }, { status: 'Green' }] },
  'data:b': { scans: [{ timestamp: ago(5.2) }], messages: [{ status: 'Green' }] }, 'data:s': { scans: [{ timestamp: ago(1) }], messages: [] },
};
let reads = 0;
const env = { PULSE_KV: { get: async k => { reads++; return kv[k] ?? null; }, put: async () => { throw new Error('unexpected write'); } } };
const get = async (auth, q = 'start=2026-12-21&end=2026-12-27') => {
  const real = globalThis.fetch; globalThis.fetch = async u => { assert.equal(String(u), KEYS_URL); return keysResponse(); };
  try { return await onRequest({ env, request: new Request('https://pulse.test/api/weekly?' + q, { headers: auth ? { Authorization: auth } : {} }) }); } finally { globalThis.fetch = real; }
};

test('only the board gets in, and the sign-in gate lets its request through', async () => {
  for (const a of await refused('pulse')) assert.equal((await get(a)).status, 401, a);
  assert.equal(reads, 0);
  assert.equal((await get(await pass('pulse'), 'start=2026-12-22&end=2026-12-27')).status, 400);
  let reached = false;
  await gate[0]({ request: new Request('https://pulse.test/api/weekly'), env: { SESSION_SECRET: 'x' }, data: {}, next: async () => { reached = true; return new Response(''); } });
  assert.ok(reached);
});
test('orange after 2 days without collection, whatever is waiting; suspended and empty accounts left out', async () => {
  const d = await (await get(await pass('pulse'))).json();
  assert.deepEqual(d.table.rows, [['Beta', { v: 5, tone: 'amber' }, 0, 1], ['Alpha', { v: 0, tone: 'green' }, 1, 3]]);
  assert.deepEqual(d.metrics.map(m => m.value), ['1 of 2', 1]);
  assert.deepEqual(boardWeek([accountRow({ name: 'N' }, { scans: [], messages: [{}] })]).table.rows[0][1], { v: 'never', tone: 'amber' });
});
