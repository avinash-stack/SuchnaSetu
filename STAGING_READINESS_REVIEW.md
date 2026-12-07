# SuchnaSetu — Staging Configuration Validation & Readiness Review

**Review Date:** 2026-12-07  
**Branch / Base Commit:** `main` @ `306931c13fb056a6c2cdccba6d712afe269324d9`  
**Deployment Decision:** **NOT READY FOR STAGING DEPLOYMENT** *(Configuration & security code guards are prepared and validated locally, but deployment remains blocked on Cloudflare authentication, staging Supabase project credentials, staging `workers.dev` URL assignment, and Git staging cleanup.)*

---

## 1. Verified Findings (Observed Directly in Code, CLI & Build Output)

### 1.1 Installed Toolchain Versions
- **Next.js:** `15.5.28` (observed in build output; `^15.1.7` in `package.json`)
- **@opennextjs/cloudflare:** `1.20.13` (bundles `@opennextjs/aws` `4.1.12`)
- **Wrangler:** `4.152.0`
- **Node.js / npm:** `v26.14.0` / `11.21.3`

### 1.2 OpenNext & Wrangler `--env staging` Behavior
- **Fact (`@opennextjs/cloudflare` CLI):** `npx opennextjs-cloudflare build --env staging` and `npx opennextjs-cloudflare deploy --env staging` both support `-e, --env` (`withWranglerOptions`).
- **Fact (Critical Limitation of `--env staging` on `build`):** Reading `node_modules/@opennextjs/cloudflare/dist/cli/build/build.js` and `node_modules/@opennextjs/aws/dist/build/buildNextApp.js` confirms `opennextjs-cloudflare build --env staging` passes `env.staging` config only for `wranglerConfig.compatibility_date` and `wranglerConfig.assets?.run_worker_first`. **`wrangler.jsonc` `env.staging.vars` are NOT injected into `next build`**.
  - Verified empirically: running `npx opennextjs-cloudflare build --env staging` without `NEXT_PUBLIC_SUPABASE_URL` exported in the shell caused Next.js prerendering to attempt connections to `https://placeholder-project.supabase.co` (`ENOTFOUND`), regardless of `wrangler.jsonc`.
  - Therefore, all build-time `NEXT_PUBLIC_*` values (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_URL`) **must be exported in the build environment before invoking `opennextjs-cloudflare build --env staging`**.
- **Fact (`wrangler.jsonc` Inheritance):** Running `npx wrangler deploy --env staging --dry-run` verified that top-level `vars` (`NEXT_PUBLIC_SITE_URL`, `SITE_URL`, `NEXT_PUBLIC_APP_URL`) are **not inherited** by `env.staging` (`wrangler` emits an explicit warning), and top-level production `suchnasetu` configuration (`https://suchnasetu.in`) remains untouched when verified via `npx wrangler deploy --dry-run`.
- **Fact (`compatibility_date` Warning):** `wrangler.jsonc` currently uses `"compatibility_date": "2024-12-30"`, triggering an OpenNext advisory warning (`consider updating your wrangler config to a more recent date`). Left unchanged on production per safety rules and matched on `env.staging`.

### 1.3 Environment File Loading & Secret Leakage Risks
- **Fact (`compileEnvFiles` in OpenNext):** `@opennextjs/cloudflare` executes `extractProjectEnvVars` across `.env`, `.env.{mode}`, `.env.local` (when `mode !== "test"`), and `.env.{mode}.local`, serializing their contents into `.open-next/cloudflare/next-env.mjs`. At Worker startup (`init.js` `populateProcessEnv`), Cloudflare `env` bindings/secrets set `process.env[key]`, and any key missing from Cloudflare `env` falls back to `nextEnvVars[mode][key]` (`process.env[key] ??= ...`).
  - **Risk:** If a `.env.local`, `.env.production`, or `.env` containing **production** values exists on disk during a staging build, `next build` bakes production `NEXT_PUBLIC_*` values into client assets **and** OpenNext embeds server secrets into `.open-next/cloudflare/next-env.mjs`.
  - **Verified clean state during last build:** `.open-next/cloudflare/next-env.mjs` currently contains `export const production = {}; export const development = {}; export const test = {};`.
- **Fact (Critical Git Index & File Hygiene Finding):**
  - The repo currently has `env.example` and `env.local` (without leading dots) on disk **and staged in the Git index** (`new file: env.example`, `new file: env.local` alongside the defect-fix files).
  - `.gitignore` previously ignored `.env*` (leading dot) but did **not** ignore `.dev.vars*`, `env.local`, or other non-dot files. `env.local` contains sensitive key names (`SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `GROQ_API_KEY`, plus `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_ADSENSE_CLIENT_ID`, `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_SUPABASE_*`).
  - Next.js and OpenNext ignore non-dot `env.local`, so it was not compiled into `.open-next/`, **but committing the current Git index as-is would commit `env.local` into Git history**.

### 1.4 Canonical URL Strategy for `workers.dev`
- **Fact (`src/lib/constants/index.ts`):** In production builds (`NODE_ENV === "production"`), `getCanonicalSiteUrl()` checks `NEXT_PUBLIC_SITE_URL`, `SITE_URL`, and `NEXT_PUBLIC_APP_URL` (rejecting `localhost`/`127.0.0.1`), and falls back unconditionally to `"https://suchnasetu.in"`.
- **Strategy:** Once `npx wrangler whoami` confirms the Cloudflare account's `*.workers.dev` subdomain, assign `https://suchnasetu-staging.<account-subdomain>.workers.dev` (or a dedicated staging custom domain) to all three URL variables (`NEXT_PUBLIC_SITE_URL`, `SITE_URL`, `NEXT_PUBLIC_APP_URL`) both at **staging build time** and in **`wrangler.jsonc` `env.staging.vars`**. Do not leave them unset or set to `https://suchnasetu.in`.

### 1.5 Cron, Revalidation & GitHub Workflow Dispatch Security (Fixed & Verified)
- **Previous Vulnerability Found & Fixed (`CRON_SECRET`):**
  - Previously, `/api/cron/sync-news`, `/api/cron/sync-all-sources`, and `/api/revalidate` wrapped auth inside `if (cronSecret) { ... }`, which **failed open** whenever `CRON_SECRET` was missing or empty (allowing anonymous `revalidatePath()` calls or downstream trigger attempts).
  - **Fix Implemented:** Added shared helper [`src/lib/auth/cron.ts`](file:///Volumes/Avi/Project/SuchnaSetu/src/lib/auth/cron.ts) (`verifyCronRequestAuth`) and wired it into all three endpoints so they return HTTP `503` when `CRON_SECRET` is unset/blank and HTTP `401` when bearer/query tokens mismatch. Valid `Authorization: Bearer <CRON_SECRET>` and `?secret=`/`?key=` behavior for production (`scripts/run-scheduled-sync.ts`) is preserved without weakening security.
- **Staging GitHub Actions Dispatch Isolation (Fixed & Verified):**
  - Previously, `dispatchGitHubSyncWorkflow` in [`src/lib/github/dispatch.ts`](file:///Volumes/Avi/Project/SuchnaSetu/src/lib/github/dispatch.ts) had no environment guard; if `GITHUB_DISPATCH_TOKEN` were ever present outside production, it would dispatch `.github/workflows/data-sync.yml` or `news-sync.yml` against production Supabase (`secrets.NEXT_PUBLIC_SUPABASE_URL`) and `https://suchnasetu.in`.
  - **Fix Implemented:** Added `getGitHubDispatchDisabledReason()` to `src/lib/github/dispatch.ts` and enforced it in `dispatchGitHubSyncWorkflow()`, `/api/cron/sync-news`, and `/api/cron/sync-all-sources`. Dispatch is blocked (no HTTP request to `api.github.com`) whenever:
    1. `GITHUB_DISPATCH_ENABLED === "false"`, OR
    2. `APP_ENV` or `CLOUDFLARE_ENV` is `"staging"` or `"preview"`, OR
    3. `NODE_ENV === "production"` and `getCanonicalSiteUrl() !== "https://suchnasetu.in"` (unless explicitly overridden with `GITHUB_DISPATCH_ENABLED === "true"`).
  - On staging, `/api/cron/sync-news` and `/api/cron/sync-all-sources` return HTTP `403` after auth, and `GITHUB_DISPATCH_TOKEN` remains omitted.
  - **Automated Verification:** `npx tsx scripts/test-staging-config-security.ts` passed (`ALL_STAGING_CONFIG_SECURITY_TESTS_PASSED`).

---

## 2. Assumptions vs. Facts & Recommendations

- **Assumptions (Not Yet Executed / Requires External Access):**
  - No separate staging Supabase project URL, anon key, or service role key was inspected because none exist in the environment.
  - Cloudflare `*.workers.dev` subdomain is unknown until `npx wrangler login` / `CLOUDFLARE_API_TOKEN` is authenticated.
  - Because no `next.config.mjs` `NEXT_PUBLIC_*` staging values exist locally yet, client-side asset verification against a real staging bundle (`grep` for real staging URL) has not been executed yet.
- **Recommendations:**
  - Unstage `env.local` immediately (`git restore --staged env.local`) and never commit non-dot `env.local` or `.env*` files containing credentials. Rename/move local secrets out of the repo or into gitignored `.env.local` / `.dev.vars` (only after unstaging, and never leave production `.env.local` in place during a staging OpenNext build).
  - Consider adding `.github/workflows` or a dedicated `staging` Supabase bootstrap script later rather than relying on manual SQL ordering on fresh databases.

---

## 3. Remaining Blockers Before Staging Deployment

1. **Unstaged Cleanup Required in Git Index:** `env.local` is currently staged (`A env.local`). Unstage it before any commit.
2. **Cloudflare Authentication Missing:** `npx wrangler whoami` is unauthenticated (`CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` not set).
3. **Staging `workers.dev` Hostname Missing:** Once Wrangler is authenticated, fill `NEXT_PUBLIC_SITE_URL`, `SITE_URL`, and `NEXT_PUBLIC_APP_URL` for `env.staging.vars` in `wrangler.jsonc` and during staging build.
4. **Separate Staging Supabase Project & Credentials Missing:** Staging `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, database migration access, and optional test `admin_profiles` user are not yet provisioned/supplied.
5. **Staging Secret Provisioning Not Yet Run:** `SUPABASE_SERVICE_ROLE_KEY` and a staging-only `CRON_SECRET` must be uploaded via `npx wrangler secret put ... --env staging`.
6. **Staging Build Needs Real `NEXT_PUBLIC_*` Values:** Current `.open-next/` artifacts were built without staging env vars; rebuild with real staging `NEXT_PUBLIC_SUPABASE_*` and `NEXT_PUBLIC_*_URL` before deploying.

---

## 4. Required & Applied Configuration Changes

### Applied Locally (Preserved Uncommitted; Production Top-Level Unchanged)
- **[`wrangler.jsonc`](file:///Volumes/Avi/Project/SuchnaSetu/wrangler.jsonc):** Added isolated `"env": { "staging": { "name": "suchnasetu-staging", ... } }` with `workers_dev: true`, `observability.enabled: true`, and safe staging flags (`APP_ENV="staging"`, `GITHUB_DISPATCH_ENABLED="false"`, `SYNC_ENABLED="false"`, `DISCOVERY_ENABLED="false"`, `AI_SEARCH_ENABLED="false"`). Top-level `suchnasetu` Worker fields remain untouched.
- **[`.gitignore`](file:///Volumes/Avi/Project/SuchnaSetu/.gitignore):** Added `.dev.vars` and `.dev.vars.*`.
- **[`src/lib/auth/cron.ts`](file:///Volumes/Avi/Project/SuchnaSetu/src/lib/auth/cron.ts), [`src/app/api/cron/sync-news/route.ts`](file:///Volumes/Avi/Project/SuchnaSetu/src/app/api/cron/sync-news/route.ts), [`src/app/api/cron/sync-all-sources/route.ts`](file:///Volumes/Avi/Project/SuchnaSetu/src/app/api/cron/sync-all-sources/route.ts), [`src/app/api/revalidate/route.ts`](file:///Volumes/Avi/Project/SuchnaSetu/src/app/api/revalidate/route.ts):** Enforced fail-closed `CRON_SECRET` validation (`503` missing / `401` unauthorized).
- **[`src/lib/github/dispatch.ts`](file:///Volumes/Avi/Project/SuchnaSetu/src/lib/github/dispatch.ts):** Enforced staging/non-production dispatch blocking (`403` on cron routes, structured refusal in `dispatchGitHubSyncWorkflow`).
- **[`scripts/test-staging-config-security.ts`](file:///Volumes/Avi/Project/SuchnaSetu/scripts/test-staging-config-security.ts):** Added unit/route verification for fail-closed cron/revalidate auth and GitHub dispatch blocking.

### Still Required Once Staging Values Exist
- Add real staging values (no placeholders) for `NEXT_PUBLIC_SITE_URL`, `SITE_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `wrangler.jsonc` under `env.staging.vars` (or supply via Cloudflare Dashboard variables + CI build env).
- Optionally add `env.local` to `.gitignore` and remove `env.local` from Git index (`git restore --staged env.local`).

---

## 5. Validated Build & Deployment Commands

| Command | Verification Status | Observed Outcome |
|---|---|---|
| `npm run typecheck` | **Verified locally** | `tsc --noEmit` exited `0`. |
| `npx tsx scripts/test-staging-config-security.ts` | **Verified locally** | Passed (`ALL_STAGING_CONFIG_SECURITY_TESTS_PASSED`, exit `0`). |
| `npx tsx scripts/test-staging-defects.ts` | **Verified locally** *(with mock HTTP PostgREST)* | Passed (`ALL_STAGING_DEFECT_REGRESSION_TESTS_PASSED`, exit `0`). All 11 defect-fix files preserved. |
| `npx opennextjs-cloudflare build --env staging` | **Verified locally** *(with fallback Supabase DNS failure on static pages)* | Supported CLI flag; exited `0`, built `.open-next/worker.js` cleanly. **Requires staging `NEXT_PUBLIC_*` env vars exported in shell before real build.** |
| `npx wrangler deploy --env staging --dry-run` | **Verified locally** | Exited `0`. Worker targets `suchnasetu-staging`, upload `11544.74 KiB` / gzip `2198.77 KiB` (< 3 MiB free limit), isolated `env.staging.vars`. |
| `npx wrangler deploy --dry-run` | **Verified locally** | Exited `0`. Confirms top-level `suchnasetu` (`https://suchnasetu.in`) is untouched and warns if `--env` is omitted. |
| `npx opennextjs-cloudflare deploy --env staging` | **CLI inspected, NOT run** | Supported by OpenNext `deploy.js`; forwards `--env staging` to Wrangler. Blocked until CF auth & real staging build complete. |

---

## 6. Database Migration Order & Seed Safety Audit

### Verified Migration Bug on Fresh Staging DBs
Running all migrations in `supabase/migrations/` before `supabase/seed.sql` **will fail on a fresh database**:
1. `20260815000000_initial_schema.sql` enforces `organizations.state_code VARCHAR(5) REFERENCES states_uts(code) ON DELETE SET NULL`.
2. `20260817010000_national_state_sources_expansion.sql` inserts organizations with `state_code` values (`'DL'`, `'MH'`, `'KA'`, `'BR'`, `'UP'`, `'MP'`, `'RJ'`, `'UK'`, `'JH'`, `'HR'`, `'WB'`, `'OD'`, `'AS'`).
3. `states_uts` rows are populated **only** in [`supabase/seed.sql`](file:///Volumes/Avi/Project/SuchnaSetu/supabase/seed.sql), which **also** inserts benchmark rows into `public_bulletins` (created in `20260815010000_public_bulletins.sql`).
4. Additionally, `20260816020000_seed_upsc_source.sql` and `20260820000000_news_sources_and_sync.sql` resolve `organization_id` via `organizations WHERE slug = 'upsc'`; running `seed.sql` beforehand populates `'upsc'` instead of leaving `organization_id = NULL`.
5. **Filename convention caveat:** `20260826_news_platform_schema.sql` uses an 8-digit prefix (`20260826`) instead of the 14-digit timestamp used by the other 14 migrations. Lexicographical / `psql` order works cleanly, whereas `supabase db push` should be verified carefully or run cleanly via ordered SQL execution (`psql`).
6. **Re-run safety (`seed.sql` & `20260821000000`):** `seed.sql` uses `ON CONFLICT ... DO NOTHING` / `DO UPDATE` across all 6 seeded tables (`states_uts`, `modules`, `categories`, `organizations`, `official_sources`, `public_bulletins`), so it is safe to run against a fresh or seeded staging DB. Note that `20260821000000_expanded_job_sources.sql` section 3 inserts into `official_sources` without `ON CONFLICT` and relies on `20260822000000_deduplicate_official_sources.sql` running *after* it to deduplicate and add unique index `uq_official_sources_base_url`. `20260823010000_seed_hindi_translations.sql` gracefully inserts 0 job/exam translations if `gov_jobs`/`gov_exams` are empty, and seeds bulletin Hindi translations against seeded `public_bulletins`.

### Safe Execution Order for a Fresh Staging Supabase Project
1. `20260815000000_initial_schema.sql`
2. `20260815010000_public_bulletins.sql`
3. **`supabase/seed.sql`** *(populates `states_uts`, `modules`, `categories`, `organizations`, `official_sources`, and 3 `public_bulletins`)*
4. `20260816000000_phase2_refinements.sql`
5. `20260816010000_import_foundation.sql`
6. `20260816020000_seed_upsc_source.sql`
7. `20260817000000_government_exams_module.sql`
8. `20260817010000_national_state_sources_expansion.sql`
9. `20260819000000_exams_sources_expansion.sql`
10. `20260820000000_news_sources_and_sync.sql`
11. `20260821000000_expanded_job_sources.sql`
12. `20260822000000_deduplicate_official_sources.sql`
13. `20260823000000_multilingual_content_schema.sql`
14. `20260823010000_seed_hindi_translations.sql`
15. `20260826_news_platform_schema.sql`
16. `20260926000000_career_resources.sql`

---

## 7. Environment Variable Matrix (Staging)

| Variable | Classification | Staging Build Time (`next build`) | Staging Runtime (`wrangler`) | Required Action on Staging |
|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public URL | **Required** | **Required (`vars`)** | Set to staging Supabase Project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public RLS Key | **Required** | **Required (`vars`)** | Set to staging Supabase anon key. |
| `NEXT_PUBLIC_SITE_URL` | Canonical Origin | **Required** | **Required (`vars`)** | Set to `https://suchnasetu-staging.<subdomain>.workers.dev`. |
| `SITE_URL` | Canonical Origin | Recommended | **Required (`vars`)** | Set to `https://suchnasetu-staging.<subdomain>.workers.dev`. |
| `NEXT_PUBLIC_APP_URL` | Canonical Origin | **Required** | **Required (`vars`)** | Set to `https://suchnasetu-staging.<subdomain>.workers.dev`. |
| `APP_ENV` | Safety Flag | Optional | **Set (`"staging"`)** | Already set in `wrangler.jsonc` `env.staging.vars`. Blocks GitHub dispatch. |
| `GITHUB_DISPATCH_ENABLED` | Safety Flag | Not needed | **Set (`"false"`)** | Already set in `wrangler.jsonc` `env.staging.vars`. |
| `SYNC_ENABLED` / `DISCOVERY_ENABLED` / `AI_SEARCH_ENABLED` | Feature Toggles | Not needed | **Set (`"false"`)** | Already set in `wrangler.jsonc` `env.staging.vars`. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secret** | **DO NOT SET** | **Required (`wrangler secret`)** | Upload via `wrangler secret put SUPABASE_SERVICE_ROLE_KEY --env staging`. |
| `CRON_SECRET` | **Secret** | **DO NOT SET** | **Required (`wrangler secret`)** | Generate unique staging secret; upload via `wrangler secret put CRON_SECRET --env staging`. |
| `GROQ_API_KEY` / `OPENROUTER_API_KEY` | Optional AI Secret | **DO NOT SET** | Optional (`wrangler secret`) | Leave unset unless testing AI features (`AI_SEARCH_ENABLED="false"`). |
| `GITHUB_DISPATCH_TOKEN` / `GITHUB_TOKEN` / `GH_PAT` | **Prohibited on Staging** | **DO NOT SET** | **MUST REMAIN UNSET** | Never provision on staging; dispatch is also blocked in code. |
| `NEXT_PUBLIC_ADSENSE_CLIENT_ID`, `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_CLARITY_PROJECT_ID`, `NEXT_PUBLIC_GSC_VERIFICATION_TAG`, `NEXT_PUBLIC_BING_VERIFICATION_TAG`, `NEXT_PUBLIC_CUSTOM_HEAD_SNIPPET` | Production Telemetry / Ads | **MUST REMAIN UNSET** | **MUST REMAIN UNSET** | Prevents staging pages from loading production tags or AdSense. |

---

## 8. Safe Staging Build Procedure (Non-Destructive)

1. **Preserve `.env.local` & prevent `.env*` contamination:** Ensure no `.env`, `.env.local`, `.env.production`, or `.env.production.local` exists in the project root during the build (move any local dev `.env.local` temporarily outside the repo if present; leave `.gitignore`-protected `.dev.vars` out of `.env*`).
2. **Export staging build-time `NEXT_PUBLIC_*` variables strictly in the active subshell:**
   ```bash
   export NEXT_PUBLIC_SUPABASE_URL="<STAGING_SUPABASE_URL>"
   export NEXT_PUBLIC_SUPABASE_ANON_KEY="<STAGING_SUPABASE_ANON_KEY>"
   export NEXT_PUBLIC_SITE_URL="https://suchnasetu-staging.<SUBDOMAIN>.workers.dev"
   export SITE_URL="https://suchnasetu-staging.<SUBDOMAIN>.workers.dev"
   export NEXT_PUBLIC_APP_URL="https://suchnasetu-staging.<SUBDOMAIN>.workers.dev"
   ```
3. **Clean build artifacts and run OpenNext staging build:**
   ```bash
   rm -rf .next .open-next
   npx opennextjs-cloudflare build --env staging
   ```
4. **Verify bundle isolation before any deploy command:**
   - Confirm `.open-next/cloudflare/next-env.mjs` has no leaked production keys (`cat .open-next/cloudflare/next-env.mjs` -> `export const production = {};` or staging-only).
   - Confirm `.open-next/assets/_next/static/` contains the staging Supabase hostname and **zero** matches for `placeholder-project.supabase.co`, `suchnasetu.in`, or production GA/AdSense IDs:
     ```bash
     grep -rn "<STAGING_SUPABASE_HOST>" .open-next/assets/_next/static/ | head -n 5
     grep -rn "placeholder-project.supabase.co\|suchnasetu.in" .open-next/assets/_next/static/ || echo "CLEAN_CLIENT_BUNDLE"
     ```

---

## 9. Staging Pre-Deployment Checklist & Exact Commands

1. **Git Hygiene Check:**
   - [ ] Run `git restore --staged env.local` so `env.local` is never committed.
   - [ ] Confirm `git status` shows all 11 staging defect-fix files + config/security fixes intact.
2. **Cloudflare Authentication & Staging Target Verification:**
   ```bash
   npx wrangler login
   npx wrangler whoami
   ```
   - [ ] Record the Cloudflare Account ID and `*.workers.dev` subdomain.
   - [ ] Set `NEXT_PUBLIC_SITE_URL`, `SITE_URL`, and `NEXT_PUBLIC_APP_URL` in `wrangler.jsonc` -> `env.staging.vars` to `https://suchnasetu-staging.<SUBDOMAIN>.workers.dev`.
3. **Staging Supabase Migration & Seed Verification:**
   - [ ] Provision isolated staging Supabase project (verify ref differs from production).
   - [ ] Apply migrations + `supabase/seed.sql` in the exact dependency-safe order in Section 6.
   - [ ] Optionally seed staging admin user (`auth.users` + `admin_profiles`).
4. **Upload Staging Runtime Secrets (Never Production Values):**
   ```bash
   npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY --env staging
   npx wrangler secret put CRON_SECRET --env staging
   ```
   - [ ] Verify `wrangler secret list --env staging` shows only staging secrets (no `GITHUB_DISPATCH_TOKEN`).
5. **Isolated Staging Build, Verification & Dry-Run:**
   ```bash
   npm run typecheck
   npx tsx scripts/test-staging-defects.ts
   npx tsx scripts/test-staging-config-security.ts
   rm -rf .next .open-next
   npx opennextjs-cloudflare build --env staging
   npx wrangler deploy --env staging --dry-run --outdir /tmp/wrangler-staging-check && rm -rf /tmp/wrangler-staging-check
   npx wrangler deploy --dry-run --outdir /tmp/wrangler-prod-check && rm -rf /tmp/wrangler-prod-check
   ```
6. **Deploy Only to Staging Worker (When Unblocked & Approved):**
   ```bash
   npx opennextjs-cloudflare deploy --env staging
   ```
7. **Post-Deploy Staging Validation:**
   - [ ] `GET https://suchnasetu-staging.<SUBDOMAIN>.workers.dev/api/health` -> HTTP `200`, database `healthy`.
   - [ ] Verify `/api/revalidate`, `/api/cron/sync-news`, `/api/cron/sync-all-sources` return `401` without secret and `403` on cron dispatch even with valid `CRON_SECRET`.
   - [ ] Validate `/`, `/jobs`, `/exams`, `/directory`, `/news`, `/news?search=...`, `/news/search?search=...`, `/results`, `/syllabus`, `/api/public/listings` (including English + Devanagari queries and `min_qualification_id` qualification filter), and inspect Cloudflare Worker CPU metrics / Error `1102` logs.

---

## 10. Explicit Deployment Readiness Decision

**DECISION: NOT READY FOR STAGING DEPLOYMENT**

Staging Worker isolation (`suchnasetu-staging` in `wrangler.jsonc`), `.gitignore` `.dev.vars*` rules, fail-closed `CRON_SECRET` auth, and staging GitHub dispatch blocking are implemented and verified locally, and the 11 defect-fix files remain preserved. Staging deployment cannot proceed until the remaining external blockers in Section 3 (Git unstaging of `env.local`, Cloudflare auth + `workers.dev` hostname, staging Supabase credentials + migrations/seed, staging runtime secrets, and rebuilding `.open-next/` with staging `NEXT_PUBLIC_*` vars) are completed.
