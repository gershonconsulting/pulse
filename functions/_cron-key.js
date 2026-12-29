// Machine key for the Cloudflare cron Worker "gershon-pulse-cron" (cron-worker/).
// PULSE_CRON_KEY is random (64 hex chars), generated and set on both the Worker and this
// Pages project by .github/workflows/deploy-cron.yml; nobody sees or pastes it.
// It is sent as "Authorization: Bearer <key>". Keys shorter than 32 characters never match.
export function cronKeyOk(request, env) {
  const key = String((env && env.PULSE_CRON_KEY) || '');
  if (key.length < 32) return false;
  const auth = (request && request.headers && request.headers.get('Authorization')) || '';
  if (auth.length !== key.length + 7) return false;
  let diff = 0;
  const want = 'Bearer ' + key;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ auth.charCodeAt(i);
  return diff === 0;
}
