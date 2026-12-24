// node --test test/*.test.mjs — runs before every deploy (.github/workflows/deploy.yml).
// No network and no real credentials: any outgoing request makes the test fail.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { onRequest as rootMiddleware } from '../functions/_middleware.js';
import { onRequest as adminLock } from '../functions/api/admin/_middleware.js';
import { sign, verify, isAllowed, COOKIE_NAME } from '../functions/_session.js';
import { applyDeclineRule, keywordVerdict } from '../functions/_decline-rules.js';
import { applySocialRule } from '../functions/_social-rules.js';
import { cmpVer } from '../functions/_ext-version.js';
import { dataKey } from '../functions/api/_shared.js';
import { assemble } from '../functions/api/_reply-format.js';
import { APP_VERSION } from '../functions/_version.js';
import * as dailyReport from '../functions/api/daily-report.js';
import * as weeklyStatus from '../functions/api/weekly-status.js';
import * as monthlyReport from '../functions/api/monthly-report.js';
import * as healthCheck from '../functions/api/health-check.js';
import * as matrixStats from '../functions/api/matrix-stats.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOST = 'https://pulse.test';
globalThis.fetch = async (url) => { throw new Error('unexpected network call: ' + url); };

const gate = rootMiddleware[0];
const env = (extra = {}) => ({
  SESSION_SECRET: 'test-session-secret',
  EXTENSION_TOKEN: 'test-extension-token',
  ALLOWLIST: 'member@example.com',
  ADMIN_EMAILS: 'admin@example.com',
  PULSE_KV: { get: async () => null, put: async () => { throw new Error('unexpected write'); } },
  ...extra,
});
async function call(url, { headers = {}, method = 'GET', env: e = env(), fn = gate } = {}) {
  let reached = false;
  const ctx = {
    request: new Request(HOST + url, { method, headers }), env: e, data: {},
    next: async () => { reached = true; return new Response('handler'); },
  };
  const res = await fn(ctx);
  return { status: res.status, location: res.headers.get('location'), reached, data: ctx.data };
}
const cookie = async (email, secret = 'test-session-secret', exp = Date.now() + 60000) =>
  ({ Cookie: `${COOKIE_NAME}=${await sign({ email, clientId: 'acme', exp }, secret)}` });

test('every function file parses', () => {
  const files = readdirSync(path.join(ROOT, 'functions'), { recursive: true }).filter((f) => f.endsWith('.js'));
  assert.ok(files.length > 30);
  // Piped as a module: a plain `node --check file.js` misses syntax errors in ES modules named .js.
  const check = (input) => execFileSync(process.execPath, ['--input-type=module', '--check'], { input, stdio: 'pipe' });
  assert.throws(() => check('import x from "y";\nfoo(;'), 'the check itself must catch a broken module');
  for (const f of files) check(readFileSync(path.join(ROOT, 'functions', f)));
});

test('private API routes refuse requests without a session or token', async () => {
  for (const p of ['/api/messages', '/api/messages/stats', '/api/report', '/api/knowledge', '/api/my-token',
    '/api/diagnostics', '/api/replies', '/api/cohost', '/api/admin/clients', '/api/admin/token']) {
    const r = await call(p);
    assert.equal(r.status, 401, p);
    assert.equal(r.reached, false, p);
  }
  const post = await call('/api/messages', { method: 'POST' });
  assert.equal(post.status, 401);
  assert.equal(post.reached, false);
});

test('dashboard pages send signed-out visitors to the homepage', async () => {
  for (const p of ['/app.html', '/admin', '/anything']) {
    const r = await call(p);
    assert.equal(r.status, 302, p);
    assert.ok(r.location.startsWith(HOST + '/?next='), p);
  }
});

test('forged, expired and unverifiable sessions are refused; a valid one passes', async () => {
  const p = '/api/messages';
  assert.equal((await call(p, { headers: await cookie('member@example.com', 'wrong-secret') })).status, 401);
  assert.equal((await call(p, { headers: await cookie('member@example.com', undefined, Date.now() - 1000) })).status, 401);
  assert.equal((await call(p, { headers: await cookie('member@example.com'), env: env({ SESSION_SECRET: '' }) })).status, 401);
  const ok = await call(p, { headers: await cookie('member@example.com') });
  assert.equal(ok.reached, true);
  assert.equal(ok.data.clientId, 'acme');
});

test('extension token opens ingest but never the admin routes', async () => {
  const headers = { 'X-Pulse-Token': 'test-extension-token' };
  assert.equal((await call('/api/messages', { headers })).reached, true);
  assert.equal((await call('/api/messages', { headers: { 'X-Pulse-Token': 'nope' } })).status, 401);
  assert.equal((await call('/api/admin/clients', { headers })).status, 401);
});

test('admin routes need a super-admin, at both locks', async () => {
  for (const fn of [gate, adminLock]) {
    const p = '/api/admin/clients';
    assert.equal((await call(p, { fn })).status, 401);
    assert.equal((await call(p, { fn, headers: await cookie('member@example.com') })).status, 403);
    assert.equal((await call(p, { fn, headers: await cookie('admin@example.com') })).reached, true);
  }
});

test('report and watchdog endpoints refuse a missing or wrong secret', async () => {
  const post = (mod, body, e) => mod.onRequestPost({
    request: new Request(HOST + '/api/x', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), env: e,
  });
  const secrets = env({ DAILY_REPORT_SECRET: 'test-daily', HEALTH_CHECK_SECRET: 'test-health' });
  for (const [name, mod] of Object.entries({ dailyReport, weeklyStatus, monthlyReport, healthCheck })) {
    assert.equal((await post(mod, {}, secrets)).status, 401, name);
    assert.equal((await post(mod, { secret: 'wrong' }, secrets)).status, 401, name);
    assert.equal((await post(mod, { secret: '' }, env())).status, 503, name + ' with no secret configured');
  }
  assert.equal((await post(matrixStats, { people: [] }, env())).status, 401);
  assert.equal((await post(matrixStats, { secret: 'wrong', people: [] }, env())).status, 401);
});

test('session tokens: round trip, tampering, empty allowlist', async () => {
  const t = await sign({ email: 'zoé@example.com' }, 's');
  assert.equal((await verify(t, 's')).email, 'zoé@example.com');
  assert.equal(await verify('x' + t, 's'), null);
  assert.equal(await verify(t, ''), null);
  assert.equal(isAllowed('a@example.com', {}), false);
  assert.equal(isAllowed('A@example.com', { ALLOWLIST: 'a@example.com' }), true);
});

test('triage: refusals and pitches go Orange, questions and manual choices stay', () => {
  const m = (snippet, extra = {}) => ({ snippet, lastSender: 'them', status: 'Red', ...extra });
  assert.equal(applyDeclineRule(m('No thank you')).status, 'Orange');
  assert.equal(applyDeclineRule(m('Non merci')).category, 'decline');
  assert.equal(keywordVerdict(m('Maybe later this year')), 'later');
  assert.equal(keywordVerdict(m('We offer a free audit of your site')), 'pitch');
  assert.equal(applyDeclineRule(m('No thanks for the deck, can we talk Tuesday?')).status, 'Red');
  assert.equal(applyDeclineRule(m('No thank you', { manualStatus: 'Red' })).status, 'Red');
  assert.equal(applyDeclineRule(m('No thank you', { lastSender: 'you' })).status, 'Red');
  assert.equal(applySocialRule(m('Happy birthday!')).status, 'Green');
  assert.equal(applySocialRule(m('Happy birthday! Can we schedule a call?')).status, 'Red');
});

test('small helpers: versions, tenant keys, reply format', () => {
  assert.ok(cmpVer('1.9.0', '1.21.0') < 0);
  assert.equal(cmpVer('1.2', '1.2.0'), 0);
  assert.equal(dataKey(null), 'data');
  assert.equal(dataKey('acme'), 'data:acme');
  assert.match(assemble('Thanks.', 'Ana', 'en', 'https://cal.example'), /^Hi Ana,\n\nThanks\. .*https:\/\/cal\.example$/);
  assert.equal(APP_VERSION, JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version);
});
