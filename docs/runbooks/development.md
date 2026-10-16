# Local foundation development

This worktree has a request-only store, staff panel and gated customer accounts. Public customer registration is disabled on the preview. Do not create production catalog, staff or customer records. No deployment, host-runtime upgrades or unrelated services are needed.

## Reproducible runtime

Linux x64 and Python3 are required for the local bootstrap. The host Node is not used. `scripts/node-local.py` installs official Node **24.21.0** under `.tools/`, verifies the downloaded archive against freshly fetched official `SHASUMS256.txt`, and prepends only that runtime to the child process PATH. Other platforms must use a separately isolated Node24 environment. Never replace `/usr/bin/node`.

```sh
python3 scripts/node-local.py
python3 scripts/node-local.py npm ci --ignore-scripts
python3 scripts/setup-local.py
# Requires Docker daemon and Compose; stop if unavailable. Do not install host MySQL.
docker compose -f compose.dev.yaml up -d --wait mysql-test
python3 scripts/setup-local.py --provision
python3 scripts/node-local.py npm run db:migrate
python3 scripts/node-local.py npm run db:test:prepare
python3 scripts/node-local.py env PLAYWRIGHT_BROWSERS_PATH=.tools/playwright-browsers npx playwright install chromium
```

Dependencies' install scripts are intentionally suppressed for reproducibility/security. Installed optional native packages were exercised by the build, generator, lint, Vitest and Chromium runs; no host packages were installed. If a browser requires missing system libraries, stop and request a separate isolated browser environment; do not automatically run `install-deps` on this host.

## Database isolation and credentials

Compose runs only the dedicated `celestial-charms-foundation-mysql-test-1` container with MySQL **8.4.7**, image pinned by digest in `compose.dev.yaml`. Only `127.0.0.1:3318` is published. Application dev/E2E ports are `127.0.0.1:3100` / `127.0.0.1:3101`; check that they are free before starting. Do not change unrelated containers or expose these ports publicly.

`setup-local.py` creates random, ignored, mode0600 credentials without overwriting existing ones. Docker secrets live under `.tools/secrets/`. `.env.local` uses a separate `cc_dev` database user and `celestial_charms_development`; `.env.test.local` uses `cc_test`. Neither file is a production/staging environment. Do not print or commit credentials. Changing secret files on a persistent volume does **not** automatically change MySQL accounts; diagnose credential drift explicitly, never wipe the volume as a workaround.

`db:migrate` loads `.env.local` explicitly and is restricted to the owned loopback development schema. It runs reviewed migrations but seeds **zero** application data. Re-running is a no-op. A deployment migrator/backup procedure is outside Task1.

`db:test:prepare` is **destructive only to the two exact disposable schemas** `celestial_charms_integration_test` and `celestial_charms_e2e_test`. It checks explicit `TEST_PURPOSE=celestial-charms-foundation`, endpoint, user, Docker project/service/worktree labels and loopback binding before using the container's root secret. It recreates these schemas, migrates both, and records the actual server UUID in ignored `.tools/test-target.json`. Do not run it against any other database even if the name ends `_test`.

`getTestDb`, fixture writers and reset re-check purpose, exact allowlisted `_test` name, connection endpoint, container ownership, database identity and server UUID. `resetTestDatabase` deletes rows transactionally in foreign-key order; it never drops tables, disables foreign keys or deletes migration history. Integration files run sequentially, including independent-connection held-lock regressions. Playwright explicitly selects `E2E_DATABASE_URL`; it never seeds development data.

## Commands

Prefix npm commands with `python3 scripts/node-local.py` (or explicitly prepend this worktree's Node24 `bin` directory to PATH):

```sh
python3 scripts/node-local.py npm run dev
python3 scripts/node-local.py npm test             # all current unit + MySQL suites
python3 scripts/node-local.py npm run test:e2e     # Chromium + separate MySQL schema
python3 scripts/node-local.py npm run typecheck
python3 scripts/node-local.py npm run lint
python3 scripts/node-local.py npm run build
python3 scripts/node-local.py npm run db:generate
python3 scripts/node-local.py npx playwright test --config playwright.customer.config.ts # isolated capture transport, run AFTER ordinary E2E
```

The full local verification is `npm test`, ordinary `npm run test:e2e`, and the separate capture-browser command above, run **serially** because browser suites reset the same guarded E2E schema. Capture uses synthetic mail only and cannot prove live delivery. Playwright owns/stops its loopback server and refuses to reuse an unrelated running server. Automated axe does not constitute manual accessibility certification. The integration DB and E2E DB are disposable; never run their reset commands on preview.

For auth schema generation, the installed CLI was checked with `npx auth generate --help`; the executable is **auth**, not a guessed legacy CLI:

```sh
python3 scripts/node-local.py npx auth generate --config scripts/auth-schema.config.ts --adapter drizzle --dialect mysql --output .tools/generated-auth.ts --yes
```

`scripts/auth-schema.config.ts` is generator-only and creates no sessions or operational accounts. Its generated output matches the staff auth schema in `src/db/schema/auth.ts`. Server-owned roles are separate tables. Permissions, owner provisioning, sessions and auth routes were added in later tasks; this Task1 schema-generation example does not provision an owner.

## Shared contracts and migrations

- Lazy `readEnv(source)` validates six runtime keys and at least32 UTF-8 bytes for both secrets. No import queries a database or embeds runtime secrets into a client bundle. Public media/private staging roots must not overlap; deployment must also prevent symlink-based overlap.
- `AppDb` / `AppTx` derive from installed Drizzle/mysql2. `withTransaction` and `appendAudit` write in the caller's transaction. Metadata allows bounded numbers, known enum values, predefined reason codes and allowlisted changed-field names; never contacts, notes or arbitrary strings. Extend the allowlist with reviewed tests, not free-text logging.
- Integer INR values only. Strict decimal parsing does not use floating-point money arithmetic. Price limit is1,000,000,000 minor units. SQL BIGINT consumers are CHECK-bounded to JavaScript safe integers; unknown shipping/tax/total stay `null`, never silently zero.
- Foundation application tables explicitly use InnoDB, utf8mb4 and `utf8mb4_0900_as_cs` table defaults; inspect later migration defaults separately. Opaque business IDs/SKUs/slugs use NO PAD `utf8mb4_0900_bin` columns. Auth tables retain generated types with case-sensitive, accent-sensitive NO PAD defaults. SKUs are preserved literally; invalid ASCII tokens are rejected by SQL checks, not repaired.
- `0000` is generated Better Auth schema with reviewed explicit engine/charset defaults; `0001` is business foundation; `0002` tightens quote totals against MySQL's NULL CHECK semantics. Later migrations and snapshots are committed; inspect the current journal rather than assuming Task1 is the complete schema. Persistent-data migration rehearsal remains a separate release gate. `db:generate` should report no changes on a clean current tree.
- MySQL DDL implicitly commits. A failed migration may leave partial tables without a migration record: **do not** claim transactional schema rollback or blindly retry/drop development data. The recovered disposable test schema was recreated using the guard; development is migrated separately. Future persistent-data recovery needs a reviewed backup/recovery path.

## Exact pins and compatibility

The complete authoritative pin set is `package.json` + `package-lock.json`:

| Package | Pin |
|---|---|
| Node |24.21.0|
| next / @next/eslint-plugin-next |16.4.0|
| react / react-dom / React types |19.3.0|
| drizzle-orm / drizzle-kit |0.45.4 /0.31.11|
| mysql2 |3.24.5|
| better-auth / @better-auth/drizzle-adapter / auth |1.7.7|
| zod |4.6.7|
| vitest / vite |5.0.4 /8.3.4|
| @playwright/test / @axe-core/playwright |1.64.0 /4.13.0|
| sharp |0.35.5|
| typescript / tsx |6.0.3 /4.23.15|
| @types/node |24.19.2 (matched Node24, replacing recovered Node26 types)|
| eslint / oxlint |10.12.0 /1.88.0|
| typescript-eslint / eslint-plugin-react-hooks |8.71.2 /7.1.1|
| eslint-plugin-import-x / globals |4.17.1 /17.13.0|
| jsdom / dotenv |30.1.2 /18.0.7|
| @testing-library/react / dom / jest-dom |16.3.3 /10.4.2 /7.0.1|

Installed engine/peer compatibility and application commands were executed, not assumed from candidate metadata. No RC Drizzle or legacy CLI was substituted. React, jsdom and native sharp have local smoke verification in the task logs.

### Known tooling concerns — not a clean security gate

Current round2 `npm audit` reports **8 findings:4 high,4 moderate**, exit1. The high chain remains `@next/eslint-plugin-next → fast-glob → micromatch → braces`; removing eslint-config-next removes one reported high package, not the underlying advisory. The moderate esbuild chain comes through legacy Drizzle Kit tooling, also reachable as Better Auth's dependency/peer resolution; `npm audit --omit=dev` still reports4 moderate, exit1. Do not label either audit clean or assume it is purely dev-only from the top-level manifest.

Round2 replaces the EOL ESLint9 engine and removes the React/jsx-a11y packages whose peers exclude10. The deliberately split ESLint10.12.0 + Oxlint1.88.0 stack, peer/version evidence and every original enabled rule/options mapping are documented in [lint-coverage.md](lint-coverage.md). `npm run lint` must run both engines; ESLint alone is incomplete. The missing React19 deprecation inventory has a tested locally maintained guard; require-render-return remains explicitly enabled in the stable Oxlint distribution despite its upstream nursery classification. These maintenance obligations are visible for independent review, not an I3 waiver. Drizzle's old esbuild-kit loaders remain deprecated. Do **not** run `npm audit fix --force` or override unsupported peers.

Keep these warnings visible at review/launch. Do not deploy this slice publicly.

### Review round1 disposition (October 14, 2026)

**Historical round1: Task1 approval remained blocked by I3.** Passing lint and peer resolution did not establish maintenance support. The official ESLint support page confirms v9 EOL on August 6, 2026 and v10 current. Fresh official npm metadata still gives React plugin7.37.5 peers through ESLint9.7 and jsx-a11y6.10.2 through9, not10. No commercial maintenance contract has been arranged. Do not force peers, claim an unsupported10 combination is supported, or silently replace protections.

An isolated `@oxlint/migrate@1.88.0` candidate was exercised against this actual config, without changing package/lock pins. It converted79 rules but skipped seven, including `react/require-render-return` (nursery), `react/no-deprecated`, `@next/next/no-location-assign-relative-destination`, and hooks compiler config/gating. It also warned about parser/settings compatibility. This candidate is **not a verified equivalent maintained replacement**; it was not adopted. At round1, a hybrid lint configuration had not been validated. Round2 now supplies the supported installed hybrid and detailed support/coverage evidence in [lint-coverage.md](lint-coverage.md), with the original lint fixtures running both engines, complete86-rule configuration comparison and representative positive/negative replacements. Controller must independently re-review I3; neither this runbook nor passing tests authorize Task2 or deployment.

Primary references checked: ESLint support at `https://eslint.org/version-support/`, Oxlint migration at `https://oxc.rs/docs/guide/usage/linter/migrate-from-eslint.html`, and official npm registry package metadata (`npm view eslint-plugin-react version peerDependencies --json`, same for `eslint-plugin-jsx-a11y`, `eslint-plugin-react-hooks` and `typescript-eslint`). Prettier3.9.10 was used only as a pinned ephemeral formatter following `https://prettier.io/docs/cli`; it was not installed globally or added to the dependency graph.

| Advisory / exact installed chain | Reachability and current disposition | Owner / mandatory revisit |
|---|---|---|
| `GHSA-vfj7-8cjw-p6xm`, braces3.0.3 via micromatch4.0.8 / fast-glob3.3.1 / direct Next plugin16.4.0 | Deep untrusted brace patterns can exhaust the stack. Installed Next `dist/utils/get-root-dirs.js` sends `settings.next.rootDir` to fast-glob only when configured; this config does not supply that setting. No attacker-controlled application request path is demonstrated in Task1. Retained debt, not remediated; forbid untrusted lint configs/rootDir globs. | Controller/foundation dependency owner: revisit on patched compatible braces/micromatch/Next release, any lint rootDir/config input change, package/lock update, or before CI accepting external config or release approval. |
| `GHSA-67mh-4wv8-2f99`, esbuild0.18.20 via `@esbuild-kit/core-utils`3.3.2 / `@esbuild-kit/esm-loader`2.6.5 / drizzle-kit0.31.11 (also Better Auth optional peer graph) | Advisory concerns esbuild's serving API/CORS; the inspected legacy core-utils bundle calls transform/transformSync, not serve/context. No vulnerable application serving path is demonstrated. Forbid use of this legacy copy's serve/context API or serving API exposure. Remains4 moderate even with `--omit=dev`; top-level dev placement is not proof of production exclusion. | Same owner: revisit on compatible stable Drizzle/auth release removing the loader, any CLI/serve API usage or deployment/bundle change, and before release approval. |

Fresh round1 audits still return exit1: **9 package findings (5 high,4 moderate), two underlying advisory chains; production-only scan4 moderate**. Braces advisory reviewed at `https://github.com/advisories/GHSA-vfj7-8cjw-p6xm` lists no patched version; esbuild's upstream advisory `https://github.com/evanw/esbuild/security/advisories/GHSA-67mh-4wv8-2f99` is fixed from0.25.0, but upgrading the legacy loader's pinned0.18 API without compatibility evidence is not an approved override. npm suggests incompatible Next lint14.2.35 / Drizzle Kit0.18.1 changes: not adopted. Stable ORM/auth/runtime pins remain unchanged; round2 changes only the lint tool graph and preserves every pre-existing non-dev package version. Install-script approvals remain deliberately withheld; no blanket approval or audit-clean claim.

### Mandatory Task9 quote-service integrity gate (M2)

Current independent FKs **do not** prevent a quote for request A referencing an existing item from request B. No quote-service endpoint exists in Task1; direct SQL currently permits that mismatch. Until a separately reviewed relational migration is rehearsed, Task9's quote-service owner MUST validate ownership of **every** referenced request-item ID against the selected request inside the same database transaction as quote header/items, request status/event and audit writes. Do not rely on client input, existence-only item checks, or a pre-transaction read. Lock/serialize the request and ownership reads as needed; item reassignment must not race validation.

Mandatory Task9 real-MySQL regression: independently seed requests A/B with distinct existing items; attempt an authorized quote for A containing B's item and expect the intended validation/conflict error. Verify no quote/header/item/event/audit rows or request-status changes survive the failed transaction for either request. Also prove an all-A quote commits normally. This is an explicit downstream acceptance requirement, **not** an implemented or passing quote-service test. Controller must include it in the Task9 brief/review.

### Explicit test-file boundary

`loadTestEnv` parses `.env.test.local` without mutating/merging ambient variables. All five keys (`TEST_PURPOSE`, `TEST_DATABASE_URL`, `E2E_DATABASE_URL`, `AUTH_SECRET`, `REVIEW_TOKEN_SECRET`) must be nonempty in that file, with exact owned loopback schemas/purpose and valid32-byte secrets, before any Docker/DB access. Only allowlisted parsed values are selected by Vitest, Playwright and test preparation; ambient secrets/URLs cannot fill missing keys. Setup writes both test URLs when creating a new file; test preparation does not repair partial files. For an old file missing `E2E_DATABASE_URL`, explicitly add its separate E2E URL locally without copying development secrets. Missing/partial/invalid files fail closed with redacted errors; tests exercise actual config/script entry points against synthetic files without touching real credentials.
