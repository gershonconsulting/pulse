// Lets the weekly board (dash.gershon.ai) read this platform's weekly figures, and nobody else.
// The board signs each request with its own ES256 key and publishes only the public half, so there
// is no shared key here. A pass is valid for two minutes, for this platform only. Same file on
// every platform that feeds the board; the signing side is gershoncrm/apps/dash.
const ISSUER = 'https://gershon-dash.pages.dev';
const KEYS_URL = ISSUER + '/.well-known/dash-jwks.json';
let cache = { at: 0, keys: [] };

const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const json = (s) => JSON.parse(new TextDecoder().decode(bytes(s)));

async function keyFor(kid) {
  const find = () => cache.keys.find((k) => k.kid === kid);
  const age = Date.now() - cache.at;
  // Unknown key: ask again, but at most once a minute, so strangers cannot make us call out all day.
  if (age > 3600000 || (!find() && age > 60000)) {
    const r = await fetch(KEYS_URL);
    if (!r.ok) throw new Error('dash keys ' + r.status);
    cache = { at: Date.now(), keys: (await r.json()).keys || [] };
  }
  return find();
}

/** True when `authorization` is a pass signed by the board for `audience` (this platform's id). */
export async function dashAuthorized(authorization, audience, now = Date.now()) {
  try {
    const parts = String(authorization || '').replace(/^Bearer /, '').split('.');
    if (parts.length !== 3) return false;
    const head = json(parts[0]), claims = json(parts[1]), sec = now / 1000;
    if (head.alg !== 'ES256' || claims.iss !== ISSUER || claims.aud !== audience) return false;
    if (!(claims.exp > sec - 30 && claims.exp < sec + 300)) return false;
    const jwk = await keyFor(head.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  } catch {
    return false;
  }
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** The asked week (both days included) plus the week before, or null when the dates are not one week. */
export function weekFrom(url) {
  const q = new URL(url).searchParams, start = q.get('start') || '', end = q.get('end') || '';
  if (!DAY.test(start) || !DAY.test(end)) return null;
  const add = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  try { if (add(start, 6) !== end) return null; } catch { return null; }
  return { start, end, after: add(start, 7), prevStart: add(start, -7), prevEnd: add(start, -1) };
}
