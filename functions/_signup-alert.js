// functions/_signup-alert.js
// Every new self-enrolled Pulse account sends one internal email to report@ (Olivier 2026-12-30).
// Never throws: a failed alert must not affect the sign-in.
export const SIGNUP_ALERT_TO = 'report@gershonconsulting.com';

const FREE_MAIL = /^(gmail|googlemail|outlook|hotmail|live|yahoo|ymail|icloud|me|mac|aol|gmx|proton|protonmail|orange|free|wanadoo|laposte|sfr)\./;
const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const esc = (v) => clean(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function buildSignupAlert({ id, name, email }, at = new Date()) {
  const domain = clean(email).toLowerCase().split('@')[1] || '';
  const company = !domain || FREE_MAIL.test(domain) ? 'Unknown company' : domain;
  const who = clean(name) || clean(email);
  const when = at.toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' });
  const rows = [['Platform', 'Pulse'], ['Name', who], ['Email', clean(email)], ['Registered', `${when} New York time`], ['Account', clean(id)]];
  return {
    from: 'GC Pulse <pulse@gershon.ai>',
    to: [SIGNUP_ALERT_TO],
    subject: ['Pulse by Gershon.AI', company, 'New registration', who].join(' - '),
    text: `New registration on Pulse\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#172033"><h2 style="color:#FE1B04;margin:0 0 12px">New registration on Pulse</h2><table cellpadding="6">${rows.map(([k, v]) => `<tr><td style="color:#667085">${esc(k)}</td><td><strong>${esc(v)}</strong></td></tr>`).join('')}</table></div>`,
  };
}

export async function sendSignupAlert(env, client) {
  if (!env || !env.RESEND_API_KEY) return false;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `pulse-signup-${client.id}` },
      body: JSON.stringify(buildSignupAlert(client)),
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) console.error(`[signup-alert] Resend answered ${r.status}`);
    return r.ok;
  } catch (e) {
    console.error('[signup-alert] failed:', e && e.message);
    return false;
  }
}
