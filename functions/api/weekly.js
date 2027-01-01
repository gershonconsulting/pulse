// functions/api/weekly.js — GET /api/weekly: collection and waiting replies per account for the weekly
// board (dash.gershon.ai). Read-only; only the board's signature opens it (../_dash-auth.js). Counts only,
// never a message or a contact's name.
// Colour = collection freshness, Olivier's rule of 2026-11-16 (see matrix-stats.js): orange when nothing
// was collected for more than 2 days, whatever the number of messages waiting.
import { dashAuthorized, weekFrom } from '../_dash-auth.js';
import { json, readData } from './_shared.js';
import { statusTenants } from './weekly-status.js';

const DAY = 86400000;
const time = v => { const t = Date.parse(v); return Number.isFinite(t) ? t : 0; };

export function accountRow(tenant, data, now = Date.now()) {
  const scans = (data && data.scans) || [], messages = (data && data.messages) || [];
  if (!scans.length && !messages.length) return null;            // nothing ever collected: no data
  const last = Math.max(0, ...scans.map(s => time(s && s.timestamp)));
  return { name: tenant.name, days: last ? Math.max(0, Math.floor((now - last) / DAY)) : null, fresh: !!last && now - last <= 2 * DAY,
    waiting: messages.filter(m => m && m.status === 'Red' && !m.done).length, total: messages.length };
}

export function boardWeek(rows) {
  const stale = rows.filter(r => !r.fresh).length;
  return {
    metrics: [
      { label: 'Accounts collecting', value: `${rows.length - stale} of ${rows.length}`, tone: stale ? 'amber' : 'green', hint: 'Collected in the last 2 days' },
      { label: 'Replies waiting for an answer', value: rows.reduce((n, r) => n + r.waiting, 0), tone: 'grey' },
    ],
    table: { columns: ['Client', 'Days since collection', 'Replies waiting', 'Conversations'],
      rows: [...rows].sort((a, b) => (b.days ?? 1e9) - (a.days ?? 1e9) || a.name.localeCompare(b.name)).map(r => [r.name, { v: r.days ?? 'never', tone: r.fresh ? 'green' : 'amber' }, r.waiting, r.total]) },
    sourceNote: 'LinkedIn conversations collected by the extension, counted today',
  };
}

export async function onRequest({ request, env }) {
  if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
  if (!(await dashAuthorized(request.headers.get('authorization'), 'pulse'))) return json({ error: 'Unauthorized' }, 401);
  if (!weekFrom(request.url)) return json({ error: 'start and end must be a Monday-to-Sunday week' }, 400);
  if (!env.PULSE_KV) return json({ error: 'storage unavailable' }, 503);
  try {
    const tenants = (await statusTenants(env)).filter(t => t.status !== 'suspended');
    const rows = await Promise.all(tenants.map(async t => accountRow(t, await readData(env.PULSE_KV, t.id))));
    return json(boardWeek(rows.filter(Boolean)));
  } catch (e) { console.error('dash weekly failed', e && e.message); return json({ error: 'failed' }, 500); }
}
