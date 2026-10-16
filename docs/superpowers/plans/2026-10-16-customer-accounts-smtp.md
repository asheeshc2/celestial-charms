# Customer Accounts and Owner SMTP Panel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add isolated verified customer accounts, an OWNER-configurable SMTP sender, saved contact information, and private request history to the existing unpaid guest-request store.

**Architecture:** Keep the existing Better Auth staff instance, its tables, routes and cookie unchanged. Create a second Better Auth customer instance with distinct model/table names, cookie prefix, auth base path and registration gates, then link only newly submitted, authenticated requests to a customer ID in the same transaction. SMTP configuration is OWNER-only, encrypted with a separate operator-provided key and validated by an owner-confirmed test email; real customer signup remains disabled until a separate explicit release gate is satisfied.

**Tech Stack:** Existing Next.js 16.4.0, Better Auth 1.7.7, Drizzle/MySQL 8.4, Node 24.21.0, Vitest/Playwright; SMTP adapter using a vetted compatible Nodemailer release after peer/security review. The worker must validate exact installed Better Auth adapter/table-mapping APIs and SMTP transport behavior in the package before using them (official documentation: Better Auth Database/Options/Email and Nodemailer SMTP). Do not replace existing auth or reset an existing DB.

**Spec:** `docs/superpowers/specs/2026-10-16-customer-accounts-design.md` (including its SMTP-panel addition) and unchanged initial store spec `docs/superpowers/specs/2026-10-13-celestial-charms-store-design.md`.

## Global Constraints

- Request-only: no payment, reservation, finalized order, invoice, automatic request email, guest-history claim, or public deployment.
- Staff identities/sessions and customer identities/sessions must be isolated even at the same email; staff OWNER provisioning and login remain intact.
- Customer registration, verification, recovery and request history fail closed until independently configured email delivery and release gates. No direct API bypass of disabled signup; never silently enable signup when SMTP test succeeds.
- Store no SMTP key in the database, Git or chat. `SMTP_CONFIG_KEY` is an independent, operator-held encryption key; password is write-only in the UI/API and authenticated-encrypted at rest.
- Only active OWNER may configure/test SMTP. Do not disable certificate checks, expose local-network SMTP probes, echo credentials in logs, or send tests to arbitrary browser-supplied addresses.
- Old guest requests stay unowned. Persist verified-customer ownership for new requests transactionally, preserving contact/policy/item snapshots, visitor-bound cart review and idempotency semantics.
- Preserve preview MySQL/media volumes. Unit, real-MySQL, browser, CI/build, migration rehearsal, dependency audit and operational gates remain independently reported.

## Review Focus

1. Staff and customer sharing an email: customer sign-in/session cannot access `/admin` or staff APIs; staff session cannot read customer requests.
2. Direct signup/reset calls when the release gate or SMTP readiness is off: must not create a usable session, send unsafe mail, or leak whether an account exists.
3. SMTP host resolves to loopback/private or rebinding address, STARTTLS downgrades, or invalid certificate: reject before network access/sending and avoid detailed browser-facing errors.
4. Idempotent request replay after a customer switch: never reassign a committed request or disclose another user's reference.
5. A customer-created request followed by password reset, staff status change or another account guessing the ID: revoked sessions fail; owner sees only public-safe status and snapshots.

---

### Task 1: Additive identity and ownership schema

**Files:** Create `src/db/schema/customer.ts`, `src/db/schema/smtp.ts`; modify `src/db/schema/index.ts`, `src/db/schema/requests.ts`, `tests/helpers/db.ts`; generate additive `drizzle/0009_*.sql` plus snapshot/journal. Test `tests/integration/customer-schema.test.ts`.

**Interfaces:** `customerUser`, `customerSession`, `customerAccount`, `customerVerification`, `customerProfile`, `smtpConfig`, `smtpTestChallenge` exported from schema. `orderRequest.customerId` nullable FK and index `(customerId,createdAt,id)`; do not change existing request rows or the staff user table.

- [ ] Write failing real-MySQL tests: existing guest rows retain NULL; a new customer owns only explicitly linked rows; absent customer or staff-only ID FK rejected, while an existing unrelated customer ID is structurally valid and must be rejected by the authenticated application boundary in Task 4; independent same-email customer/staff rows coexist; schema reset orders respect FKs; migration on nonempty source preserves existing data.
- [ ] Run `python3 scripts/node-local.py npm run test:integration -- customer-schema` and record the expected RED failure (not a missing test-server guard).
- [ ] Implement Drizzle models/migration, update guarded test cleanup and backup/restore coverage for new tables; rehearse against a disposable owned schema with nonempty legacy rows.
- [ ] Repeat targeted integration GREEN, `python3 scripts/node-local.py npm run db:generate`, and commit migration/schema/tests.

### Task 2: Encrypted owner SMTP configuration and delivery proof

**Files:** Create `src/modules/mail/{crypto,validation,transport,service}.ts`, `src/app/api/admin/mail/{route,test/route,confirm/route}.ts`, `src/app/admin/mail/{page,MailSettingsForm}.tsx`; modify `src/app/admin/page.tsx`, `.env.example`, deployment/backup runbooks. Test `tests/unit/mail.test.ts`, `tests/integration/mail.test.ts`, `tests/e2e/mail.spec.ts`.

**Interfaces:** `readMailSettings(db,actor): Promise<MailSettingsPublic>` (no secret fields); `saveMailSettings(db,actor,input,expectedVersion): Promise<MailSettingsPublic>`; `sendOwnerTest(db,actor): Promise<void>`; `confirmOwnerTest(db,actor,challenge): Promise<void>`; `sendAccountMail(db,{kind:'verify'|'reset',to,url}): Promise<void>` (server only). The key is private server runtime `SMTP_CONFIG_KEY`, with no default. SMTP is disabled in the absence of a valid key or verified configuration.

- [ ] Write failing unit/integration/browser tests: non-OWNER route/page denial; field bounds and IP/DNS private-target denial including DNS rebinding; TLS 465/587 only; malformed/missing encryption key; authenticated ciphertext tamper; blank secret preserves, replacement invalidates proof, removal disables delivery; GET never returns secret; audit contains changed field names but no credentials; optimistic-version conflict; controlled fake SMTP delivery, owner-only recipient, challenge expiry/replay, rate limit and unchanged config/version check.
- [ ] Run focused tests RED, implement crypto (AES-GCM or equivalent authenticated encryption), transport with validated TLS/certificate/timeouts and pinned publicly routable target, safe error handling and masked write-only UI. Use an in-memory fake SMTP implementation only in tests. Do not log delivery links, tokens or secrets.
- [ ] Run focused tests GREEN; confirm owner sees configuration and test controls but no customer or other staff does; update runbooks with key-loss/re-entry and real-delivery requirements. Commit.

### Task 3: Separate customer auth with verification and recovery

**Files:** Create `src/modules/customer-auth/{config,runtime,session,gates}.ts`, `src/app/api/customer-auth/[...all]/route.ts`, `src/app/(store)/account/{page,verify/page,reset/page}.tsx`, `src/modules/customer-auth/components/*`; update storefront navigation and placeholder config/runbooks. Test `tests/integration/customer-auth.test.ts`, `tests/e2e/customer-auth.spec.ts`.

**Interfaces:** `requireVerifiedCustomer(headers): Promise<{id:string;email:string}>`; `customerAuth` uses separate table mappings, cookie prefix and `/api/customer-auth`, with signup/recovery/verification endpoints explicitly allowlisted and bounded. `canRegisterCustomers(db,env): Promise<boolean>` needs explicit release flag AND current SMTP proof AND approved privacy/policy gating. Staff auth remains unchanged.

- [ ] Write RED tests: disabled direct signup; same-email staff/customer login and cookie isolation; unverified account denied session and requests; generic nonexistent-account reset; verification/reset expiry, reuse and email-link origin; customer reset cannot change staff password; password reset revokes customer sessions; throttling, CSRF/origin, bounded bodies and forged-cookie denial. Exercise mail callbacks through fake sender; inspect installed Better Auth verification-token handling, wrapping/hash storage if required to meet spec.
- [ ] Run targeted unit/integration RED. Implement distinct Better Auth routes/tables/cookies using installed supported APIs, strict non-GET route allowlist, verified email flow and server-side release checks; do not infer customer identity from email alone.
- [ ] Run targeted tests GREEN and browser sign-up-disabled/verification/login/reset journeys using isolated capture SMTP. Ensure preview stays disabled until real SMTP confirmation and release approval. Commit.

### Task 4: Private profile, request ownership and history

**Files:** Create `src/modules/customer/{profile,queries}.ts`, `src/app/api/account/{profile/route,requests/route,requests/[id]/route}.ts`, `src/app/(store)/account/{profile/page,requests/page,requests/[id]/page}.tsx`; modify `src/modules/requests/submission.ts`, `src/app/api/requests/route.ts`, request form and account navigation. Test `tests/integration/customer-requests.test.ts`, `tests/e2e/customer-requests.spec.ts`.

**Interfaces:** `getCustomerProfile`, `saveCustomerProfile` require verified customer ID; `listCustomerRequests(db,customerId,cursor)` bounded with stable keyset; `getCustomerRequest(db,customerId,id)` returns only public-safe item/contact snapshots and status. `submitRequest` takes optional authenticated verified customer identity, binds it inside existing transaction; committed replay requires matching identity rather than relinking.

- [ ] Write RED tests: profile validation/prefill and snapshot independence; guest flow unchanged; old/other guest request not claimable by email/reference; account A cannot list/detail B **or create/link a request with customer B's ID, even when that ID exists and satisfies the FK**; staff notes/quote internals excluded; unknown/invalid cursors; >one page after intervening write; forged/revoked/unverified sessions; idempotent replay after logout/account switch; in-flight form changes retained.
- [ ] Run targeted unit/real-MySQL/browser RED, implement transaction/route/UI changes without changing existing request semantics.
- [ ] Run GREEN targeted tests, then full unit+real-MySQL suites and browser journeys. Commit.

### Task 5: Integrated acceptance and release-gate handover

**Files:** Modify `docs/runbooks/{development,deployment,launch-checklist,backup-restore,owner-recovery}.md`, CI matrix only as needed; add integration/security tests where gaps remain.

**Interfaces:** No new public payment or production routes. Test-only synthetic account/mail sink cannot run in production.

- [ ] Rehearse additive migration on a guarded owned nonempty test database, backup/restore of account/SMTP config metadata (secrets only decrypt with independent key), rollback/recovery, customer-session revocation and SMTP key rotation/re-entry. Verify full owner staff login still works on preview; preserve existing OWNER and MySQL/media volumes.
- [ ] Run `python3 scripts/node-local.py npm run lint`, `typecheck`, `test:unit`, `test:integration`, `test:e2e`, `build`, `db:generate`, secret scan and `npm audit`; record actual exit codes and distinguish unresolved audit findings from passing tests. Do not call hosted CI run unless it ran.
- [ ] Build final-source Docker image and verify home/health plus actual staff and customer pages after restart; review SMTP egress/proxy and negative security flows with independent reviewer, resolve Important findings, complete whole-branch review. Keep public signup off pending real SMTP account and operator publication approval.

## Execution boundary

No SMTP host, sender address or SMTP credential has been supplied. The admin panel can be built and tested with isolated fake SMTP, but **real SMTP setup and a successful customer-delivery test must wait until the authorized owner enters values in the protected panel**. Public signup and deployment require separate operator approval and the existing launch gates. Do not put any credential or challenge value in Git, chat, test fixtures or logs.
