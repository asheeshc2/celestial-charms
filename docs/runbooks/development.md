# Local foundation development

Task1 only: an honest placeholder and shared contracts, not an operational shop, auth/session service or admin UI. Do not create production catalog, staff or customer records. No deployment, host-runtime upgrades or unrelated services are needed.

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

`getTestDb`, fixture writers and reset re-check purpose, exact allowlisted `_test` name, connection endpoint, container ownership, database identity and server UUID. `resetTestDatabase` deletes rows transactionally in foreign-key order; it never drops tables, disables foreign keys or deletes migration history. Integration files run sequentially. Independent-connection race tests can be added later. Playwright explicitly selects `E2E_DATABASE_URL`; it never seeds development data.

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
```

The full verification is `npm test` **and** `npm run test:e2e`; a unit-only run is not foundation acceptance. Playwright owns/stops its loopback server and refuses to reuse an unrelated running server. The browser smoke checks only the placeholder and its automated axe results, not full commerce journeys or accessibility certification.

For auth schema generation, the installed CLI was checked with `npx auth generate --help`; the executable is **auth**, not a guessed legacy CLI:

```sh
python3 scripts/node-local.py npx auth generate --config scripts/auth-schema.config.ts --adapter drizzle --dialect mysql --output .tools/generated-auth.ts --yes
```

`scripts/auth-schema.config.ts` is generator-only and creates no sessions or operational accounts. Its generated output matches `src/db/schema/auth.ts`. Server-owned roles are separate tables. Real permissions, owner provisioning, sessions and auth routes belong to Task2.

## Shared contracts and migrations

- Lazy `readEnv(source)` validates six runtime keys and at least32 UTF-8 bytes for both secrets. No import queries a database or embeds runtime secrets into a client bundle. Public media/private staging roots must not overlap; deployment must also prevent symlink-based overlap.
- `AppDb` / `AppTx` derive from installed Drizzle/mysql2. `withTransaction` and `appendAudit` write in the caller's transaction. Metadata allows bounded numbers, known enum values, predefined reason codes and allowlisted changed-field names; never contacts, notes or arbitrary strings. Extend the allowlist with reviewed tests, not free-text logging.
- Integer INR values only. Strict decimal parsing does not use floating-point money arithmetic. Price limit is1,000,000,000 minor units. SQL BIGINT consumers are CHECK-bounded to JavaScript safe integers; unknown shipping/tax/total stay `null`, never silently zero.
- All26 application tables explicitly use InnoDB, utf8mb4 and `utf8mb4_0900_as_cs` table defaults. Opaque business IDs/SKUs/slugs use NO PAD `utf8mb4_0900_bin` columns. Auth tables retain generated types with case-sensitive, accent-sensitive NO PAD defaults. SKUs are preserved literally; invalid ASCII tokens are rejected by SQL checks, not repaired.
- `0000` is generated Better Auth schema with reviewed explicit engine/charset defaults; `0001` is business foundation; `0002` tightens quote totals against MySQL's NULL CHECK semantics. Snapshot files/journal are committed. Future migrations need review and an actual MySQL rehearsal. `db:generate` should report no changes on a clean foundation.
- MySQL DDL implicitly commits. A failed migration may leave partial tables without a migration record: **do not** claim transactional schema rollback or blindly retry/drop development data. The recovered disposable test schema was recreated using the guard; development is migrated separately. Future persistent-data recovery needs a reviewed backup/recovery path.

## Exact pins and compatibility

The complete authoritative pin set is `package.json` + `package-lock.json`:

| Package | Pin |
|---|---|
| Node |24.21.0|
| next / eslint-config-next |16.4.0|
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
| eslint |9.39.5|
| jsdom / dotenv |30.1.2 /18.0.7|
| @testing-library/react / dom / jest-dom |16.3.3 /10.4.2 /7.0.1|

Installed engine/peer compatibility and application commands were executed, not assumed from candidate metadata. No RC Drizzle or legacy CLI was substituted. React, jsdom and native sharp have local smoke verification in the task logs.

### Known tooling concerns — not a clean security gate

At foundation verification, `npm audit` reports **9 findings:5 high,4 moderate**. The high chain is `eslint-config-next → @next/eslint-plugin-next → fast-glob → micromatch → braces`; the registry's latest braces remains3.0.3, with no patched compatible release observed. The moderate esbuild chain comes through legacy Drizzle Kit tooling, also reachable as Better Auth's dependency/peer resolution; `npm audit --omit=dev` still reports4 moderate. Do not label that audit clean or assume it is purely dev-only from the top-level manifest.

ESLint9.39.5 is deprecated/EOL upstream. ESLint10.12.0 supports Node24 and Next's broad ESLint peer, but currently installed/latest `eslint-plugin-react`7.37.5 and `eslint-plugin-jsx-a11y`6.10.2 do not support ESLint10 peers. Retained the peer-compatible9 pin rather than forcing a broken10 install; a fully maintained lint stack remains unresolved. Drizzle's old esbuild-kit loaders are deprecated as well. Do **not** run `npm audit fix --force` (its suggestions downgrade Drizzle/Next tooling to incompatible major releases). This is local foundation evidence, not production security approval.

Keep these warnings visible at review/launch. Do not deploy this slice publicly.
