# SMTP greeting and preview DB recovery implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development. Follow RED/GREEN tests for product changes.

**Goal:** Apply the proven SMTP client-hostname correction and diagnose/repair preview DB connection exhaustion, preserving existing data and settings.

**Architecture:** Keep SMTP server TLS identity and client greeting separate. Add an optional validated operator `SMTP_CLIENT_HOSTNAME` consumed by the common transport options. Diagnose the DB ownership/lifecycle independently; fix only a demonstrated runtime lifetime defect, not the general explicit-close DB factory contract.

**Tech Stack:** Existing Next/TypeScript/Nodemailer/mysql2/Drizzle stack; no dependency or schema changes.

**Spec:** User approved the proposed two fixes in chat on 2026-10-26. Evidence: `.superpowers/sdd/2026-10-26-smtp-flow-review/helpdesk-comparison.md`.

## Global Constraints

- Never commit credentials, API secrets or customer data. Never print raw mail, passwords, connection URLs or query/row contents.
- Existing worktree/branch only; preserve unrelated root `compose.yaml` and review-only `docs/legal/`.
- Local preview only. Use `.tools/preview/compose.yaml` and its existing candidate override, never root Compose.
- No schema changes, MySQL restart/reset, data deletion, signup activation, policy publication, credentials/sender changes or Helpdesk edits.
- Preserve strict TLS/SNI, public-address pinning, authorization, saved SMTP version and receipt gates. A no-message positive control is not mailbox receipt.
- A bounded web-only restart is permitted after private backup and ownership/transaction checks to release this web process's idle connections. It is mitigation, not proof of a lifetime fix.
- Test database writes only to verified, separately owned isolated test targets.

## Review Focus

1. Invalid client hostname (CRLF, whitespace, IP literal, single label, excessive label/total length) must fail safely without leaking its value.
2. Check and send must use the same validated greeting while retaining original SMTP host for TLS SNI.
3. Unset optional hostname must preserve existing callers; never infer a sender/provider hostname or falsify machine identity.
4. Runtime DB reuse must survive the demonstrated reload/request boundary without cross-target contamination or merging customer/staff authentication identities.
5. Explicit factory callers/tests/scripts must retain independent pools and safe `end()` ownership; a closed pool must not silently poison an unrelated runtime.

## Task 1: SMTP client identity

Files: `src/modules/mail/transport.ts`, new `src/modules/mail/client-hostname.ts`, `tests/unit/mail-client-hostname.test.ts`, `.env.example`; optionally a focused transport regression file.

Interface: `readSmtpClientHostname(source: Record<string,string|undefined>): string | undefined`; `SMTP_CLIENT_HOSTNAME` is absent/empty for default behavior, otherwise an exact ASCII FQDN, no whitespace/control characters, IP/address literal, localhost suffix, invalid labels or excess length. Reject invalid configured values with a fixed safe CONFIGURATION error.

- [x] Write/run RED tests for hostname validation and `smtpOptions(...).name`; retain original `tls.servername` and mandatory TLS/network options.
- [x] Implement minimum parser and add its result to the shared options consumed by check/send; no DB/schema/UI changes.
- [x] Add a local accepting/rejecting SMTP greeting regression or equivalent real installed transport loopback test, proving the greeting on the wire with synthetic credentials only.
- [x] Document the optional deployment variable with a synthetic example; never commit the actual hostname or credential.
- [x] Run focused then complete clean-environment unit suite, lint and typecheck; commit only intended files after review.

## Task 2: DB lifetime diagnosis and repair

Confirmed diagnosis: reloadable staff/customer module-local caches recreate pools without ending old ones. Actual installed Next `afterEmit` invalidation and mysql2 pool machinery reproduce growth; unchanged module graphs and owned health pools remain bounded. Evidence `/root/.hermes/cache/scratch/charms-db-pool-audit-20261026/report.md` and `execution-ledger.json`. This is a viable demonstrated cause consistent with the live151 connections, not a reconstruction of every historical connection.

Files: `src/db/client.ts`, `src/modules/auth/runtime.ts`, `src/modules/customer-auth/runtime.ts`; new `tests/unit/runtime-db.test.ts` plus focused synthetic test helper as needed. No health route, auth configuration, schema or DB-setting change.

Interfaces: retain `createDb(url: string)` as an independent owned factory; add `getRuntimeDb(url: string): AppDb`. Cache only `{url, pool}` in one namespaced global slot stable across module evaluation, with synchronous construction. Share options timezoneZ, connectionLimit5, multipleStatementsfalse with the independent factory. Reject a different URL with a fixed sanitized restart-required CONFIGURATION error before allocation; no unbounded URL map. Create a fresh Drizzle schema wrapper for each accessor call. Staff/customer runtime objects stay module-local and keep their existing configuration/session/cookie/sender boundaries; only their pool accessor changes. Pool lifetime ends at worker shutdown, never at per-request/HMR disposal.

- [x] Capture aggregate live ownership/idle/transaction state and immutable private pre-operation backup/runtime/media manifest.
- [x] Reproduce pool multiplication with synthetic real-source/driver/Next-hook controls; preserve evidence and no-network guarantees.
- [x] Write/run expected RED regressions: eight fresh module graphs invoking both runtimes keep one pool/five connections; unchanged-graph runtime getters stay cached; same URL concurrent consumers queue/reuse one pool; changed URL fails safely without allocation.
- [x] Test ownership: two `createDb` calls remain independent and ending them or health success/failure does not close runtime pool. Auth-constructor retry reuses pool; invalid runtime config allocates none; staff/customer auth objects remain distinct. Exercise customer sender registration after module refresh.
- [x] Implement minimal runtime accessor and two call-site substitutions. Retain no-network synthetic tests and narrow actual installed Next cache-invalidation regression (or executable scratch acceptance with documented evidence).
- [x] Run focused/full unit, lint/typecheck. Parent runs full guarded integration/E2E and deployed acceptance after task review. Commit only intended source/tests after RED/GREEN; no credentials/private data.
- [x] Do not increase MySQL max_connections, change pool idle timers, globally memoize createDb or cache whole auth objects to mask accumulation.

## Task 3: Review, verification and local cutover

- [x] Independent focused review of both changes; fix Important/Critical findings with RED/GREEN evidence.
- [x] Run full unit/integration, lint/typecheck/build and scoped real browser smoke against safe owned targets.
- [x] Build a distinct preview image from reviewed source and smoke it in isolation.
- [x] Snapshot data/settings/media and runtime before cutover. Add only the verified machine FQDN to private runtime configuration as `SMTP_CLIENT_HOSTNAME`; record that sole allowed environment difference.
- [x] Recreate only preview web; verify exact image, loopback binding, health, source/config equality, unchanged MySQL identity and business-data/media digests.
- [x] Run repeated read-only route requests and compare DB connection counts across route/module reload boundaries.
- [x] Exercise actual saved-config SMTP check and envelope-only acceptance. One OWNER delivery test may follow only if healthy and within existing authorized mail scope; mailbox receipt still requires user confirmation.
- [x] Report deployed changes, real verification, any unresolved blockers and signup still disabled. No merge/push/public release.
