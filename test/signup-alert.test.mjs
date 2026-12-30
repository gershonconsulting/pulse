import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSignupAlert, sendSignupAlert } from '../functions/_signup-alert.js';

const user = { id: 'acme', name: 'Nia <New>', email: 'nia@acme.io' };

test('alert goes to report@ with the standard subject', () => {
  const m = buildSignupAlert(user);
  assert.deepEqual(m.to, ['report@gershonconsulting.com']);
  assert.equal(m.subject, 'Pulse by Gershon.AI - acme.io - New registration - Nia <New>');
  assert.ok(m.html.includes('Nia &lt;New&gt;'));
  assert.match(buildSignupAlert({ ...user, email: 'x@gmail.com' }).subject, / - Unknown company - /);
});

test('no key = no send; a network failure never throws', async () => {
  const real = globalThis.fetch;
  try {
    let calls = 0;
    globalThis.fetch = async () => { calls++; return new Response('{}'); };
    assert.equal(await sendSignupAlert({}, user), false);
    assert.equal(calls, 0);
    assert.equal(await sendSignupAlert({ RESEND_API_KEY: 'k' }, user), true);
    globalThis.fetch = async () => { throw new Error('down'); };
    assert.equal(await sendSignupAlert({ RESEND_API_KEY: 'k' }, user), false);
  } finally { globalThis.fetch = real; }
});

test('the alert is only sent for a newly enrolled account', () => {
  const src = readFileSync(new URL('../functions/callback.js', import.meta.url), 'utf8');
  assert.match(src, /if \(created\) \{[\s\S]{0,200}sendSignupAlert\(env/);
});
