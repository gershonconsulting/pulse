// Signs passes the way the weekly board does (gershoncrm/apps/dash/src/signing.js), for the tests.
const ALG = { name: 'ECDSA', namedCurve: 'P-256' }, b64 = v => Buffer.from(v).toString('base64url');
const pair = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify']), other = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify']);
const pub = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' };
export const KEYS_URL = 'https://gershon-dash.pages.dev/.well-known/dash-jwks.json';
export const keysResponse = () => Response.json({ keys: [pub] });
const sec = () => Math.floor(Date.now() / 1000);
export async function pass(aud, claims = {}, key = pair.privateKey, alg = 'ES256') {
  const body = `${b64(JSON.stringify({ alg, kid: 'k1' }))}.${b64(JSON.stringify({ iss: 'https://gershon-dash.pages.dev', aud, iat: sec(), exp: sec() + 120, ...claims }))}`;
  return `Bearer ${body}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(body)))}`;
}
/** Every one of these must be refused. */
export const refused = async aud => [undefined, 'Bearer wrong', 'Bearer a.b.c', await pass('another-platform'), await pass(aud, { exp: sec() - 600 }), await pass(aud, { exp: sec() + 86400 }),
  await pass(aud, { iss: 'https://evil.example' }), await pass(aud, {}, other.privateKey), await pass(aud, {}, pair.privateKey, 'none')];
