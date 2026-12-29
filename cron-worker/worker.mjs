/**
 * Pulse timers: Cloudflare Worker "gershon-pulse-cron" (replaces the GitHub `schedule:` of
 * health-check.yml and weekly-status.yml, which failed on every run without their key).
 *
 * - Daily 06:17 UTC: POST /api/health-check (emails report@ only when collection is stale).
 * - Monday 7:22 AM New York: POST /api/weekly-status (internal all-accounts status to report@).
 *   Cloudflare crons are UTC only, so it fires at 11:22 and 12:22 UTC and only the run that
 *   falls at 7 AM in New York calls the app (12:22 in winter, 11:22 in summer).
 *
 * The client weekly report (/api/daily-report, period week) is NOT here: it mails clients.
 * Secret (never in git): PULSE_CRON_KEY, the same random value as on the gershon-pulse Pages project.
 */
export const BASE = "https://pulse.gershoncrm.com";

export const SCHEDULE = {
  "17 6 * * *": { path: "/api/health-check" },
  "22 11 * * MON": { path: "/api/weekly-status", nyHour: 7 },
  "22 12 * * MON": { path: "/api/weekly-status", nyHour: 7 },
};

export function nyHour(date) {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(date));
}

export function jobFor(cron, now = new Date()) {
  const job = SCHEDULE[String(cron)];
  if (!job) return null;
  if (job.nyHour != null && nyHour(now) !== job.nyHour) return null;
  return job;
}

export const RETRY_DELAYS_MS = [10000, 60000];

export async function call(path, env, opts = {}) {
  const doFetch = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const delays = opts.delays ?? RETRY_DELAYS_MS;
  if (!env || !env.PULSE_CRON_KEY) return { path, status: 0, ok: false, body: "PULSE_CRON_KEY missing" };
  let last = { path, status: 0, ok: false, body: "" };
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      const r = await doFetch((opts.base ?? BASE) + path, {
        method: "POST",
        headers: { Authorization: `Bearer ${env.PULSE_CRON_KEY}`, "Content-Type": "application/json", "User-Agent": "gershon-pulse-cron" },
        body: "{}",
      });
      last = { path, status: r.status, ok: r.ok, body: (await r.text()).slice(0, 300) };
    } catch (e) {
      last = { path, status: 0, ok: false, body: "network: " + (e && e.message) };
    }
    if (last.ok || (last.status && last.status < 500 && last.status !== 429)) break;
    if (attempt < delays.length) await sleep(delays[attempt]);
  }
  console.log(`[pulse-cron] ${path} -> ${last.status}`);
  return last;
}

export default {
  async scheduled(event, env, ctx) {
    const job = jobFor(event.cron, new Date(event.scheduledTime || Date.now()));
    if (!job) return;
    ctx.waitUntil(call(job.path, env));
  },
};
