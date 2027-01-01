# pulse (pulse.gershoncrm.com) STATUS
Updated 2026-12-31 (v5.16.3). Full history: HANDOFF.txt.

## Done
- ✅ 2027-01-01: GET /api/weekly: read-only weekly figures for the board at dash.gershon.ai (days since collection and replies waiting per account). Only the board's own signature opens it (public key at gershon-dash.pages.dev/.well-known/dash-jwks.json); no shared key exists. functions/api/weekly.js, functions/_dash-auth.js; test/dash-weekly.test.mjs. v5.17.1.
- v5.17.0 ✅ 2027-01-01 (Olivier: Campaign's dashboard display is "the norm for ALL dashboard of ALL our platform dashboards and summaries"): raised tiles, numbers that count up, dials next to percentages, bars that grow. Shared file ga-dash.js, copied unchanged from gershonconsulting/campaign docs/dashboard-standard. Display only, no figure changes. ❌ Not yet seen on the live site with real data.
- ✅ 2026-12-31 v5.16.3: internal emails (Monday status, collection alert) use the Gershon.AI subject standard (functions/_ga-subject.js). ❌ Monthly subjects and the client weekly still in the old form; client ones need Olivier's OK first.
- ✅ 2026-12-30 v5.16.2: every self-enrolled account emails report@ (functions/_signup-alert.js). ❌ First real registration not seen yet.
- ✅ 2026-12-29 Timers moved to Cloudflare Worker gershon-pulse-cron (cron-worker/, deploy-cron.yml): health check daily 06:17 UTC, internal weekly status Mondays 7:22 AM New York. Random PULSE_CRON_KEY made by the workflow (Worker + gershon-pulse Pages), never seen. GitHub schedules of health-check, weekly-status off (Run button kept).
- ❌ 2026-12-29 Client weekly report (weekly-report.yml, mails every client): GitHub timer paused, waits for Olivier's OK before it goes on the Worker.
- ✅ 2026-12-24 Test gate (branch ci/test-before-deploy): test/smoke.test.mjs (routes refuse requests without session/token/secret, triage rules, syntax check of every function) runs before each deploy; a failing test stops the deploy. Only app/ and functions/ are published. No version change.
- ❌ 2026-12-02 branch ui/bigger-user-name, PR waiting for Olivier's OK: signed-in name in the sidebar user chip (app + admin) is now bigger/bold/dark (was 12px semibold). CSS only; version bumped to 5.16.1.
- ✅ 2026-11-25 v5.16.0: Monday weekly report redesigned as a one-page visual email (functions/_weekly-visual.js): KPI tiles with week-over-week, pipeline mix bar, 7-day collection dots, daily activity columns, pipeline-by-day stacked columns, week-vs-week bars, campaign leaderboard, top 5 waiting on you. Table-based charts (Gmail/Outlook safe). Daily digest unchanged.
- ✅ 2026-11-25 v5.16.0 polish (same PR #14): two-column chart rows stack on phones (@media max-width:480px; 390px scrollWidth 519 -> 390); verdict line uses the live un-ticked Red count like the header/tiles; new plain-text weekly part (renderWeeklyText).
- ✅ 2026-11-23 v5.15.5: last LinkedIn-blue leftovers -> brand red (focus glows, landing gradient + button shadows, favicons, profile/message link chips, admin colours). Chart literals stay (unified-theme.css recolours them).
- ✅ 2026-11-19 v5.15.4: naming "Pulse by Gershon.AI" in landing + dashboard titles; landing footer shows "Pulse by Gershon.AI · v<APP_VERSION>" (functions/_middleware.js; HTML files untouched).
- ✅ 2026-11-16 /api/matrix-stats (feeds the GC Health Client Platform Matrix): Pulse status = collection freshness only. Last scan within 48h = green "<n> convos"; older = orange "no scan for <n>d"; none on record = orange "never scanned". The red (unanswered) conversation count is no longer in the note, so pending messages never turn Pulse orange.

## Open
- ❌ DAILY_REPORT_SECRET still NOT set in Cloudflare Pages + GitHub secrets (probe 2026-11-25 = 503 not_configured): no daily/weekly/monthly mail has ever been sent until it is.
- ❌ Open nightly PRs awaiting merge (see HANDOFF.txt section 4 and 7)
- ❌ health.gershon.ai source is not in a repo this session can read: confirm on /matrix that Pulse cells follow the new notes

## Deploy route
Push to main: GitHub Actions (.github/workflows/deploy.yml) deploys to Cloudflare Pages. No preview for branches.
