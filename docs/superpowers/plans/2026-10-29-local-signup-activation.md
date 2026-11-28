# Local-preview signup activation — minimum implementation plan

> **For agentic workers:** Use `superpowers:executing-plans`, TDD and review when authorized by the parent. This read-only scope authorizes no implementation, commits, DB writes, mail or deployment.

**Goal:** Publish approved privacy text and enable signup on the existing loopback preview, with tested manual retention/rights handling.
**Architecture:** Reuse customer auth, OWNER content publication, immutable snapshots and SMTP proof. Small collection-notice/signup-gate change; no scheduler or schema migration required.
**Stack:** Existing Next/React, Better Auth, Drizzle/MySQL, Vitest/Playwright; local Node verified `v24.21.0`.
**Spec:** User's activation/retention approvals; private `docs/legal/privacy-policy-draft.md` and `privacy-review-notes.md`. Keep private operator details out of tracked plans/tests.

## Baseline / important warning

- Repository `/home/n8nuser/witch_craft-shopping-site`; implementation worktree `.worktrees/celestial-charms-initial-store`; branch `feat/celestial-charms-initial-store`, HEAD `e65f61c9ec4d1a0005c6c544d9b162b60536b778`.
- Preserve existing modified `compose.yaml`, untracked `docs/legal/` and `docs/superpowers/plans/2026-10-26-smtp-greeting-db-recovery.md`.
- **Root Compose has an unrelated `0.0.0.0` binding edit. Do not deploy with it.** Fresh Docker inspection confirms healthy preview image `celestial-charms-preview-web:navigation-e65f61c`, `127.0.0.1:3102`. Actual files: `.tools/preview/compose.yaml` + `.tools/preview/candidate-override.yaml`.
- Both owned foundation containers are stopped; configured loopback3318/3319 and project/worktree labels match. No need to start them for scoping.
- Supplied evidence, not retested: SMTP version10 receipt confirmed;33 recovery/browser checks and2 user-confirmed messages; customer flags unset, privacy unpublished. Do not repeat real sends.
- Inspection performed no DB connection, credential-file access, service start or application test. Findings are source/config inspection, not fresh passing tests.

## Exact existing interfaces

| Source | Finding / reuse |
|---|---|
| `src/modules/customer-auth/gates.ts:5–10` | `canRegisterCustomers(db, env): Promise<boolean>` checks three flags, receipt-confirmed SMTP and decryptability, **not published privacy**. |
| `src/modules/customer-auth/http.ts:50–65`, `session.ts`; `src/app/(store)/account/page.tsx`, store `layout.tsx` | The existing gate controls ALL auth/session access despite its name. Adding policy withdrawal to it would unnecessarily disable login/recovery/logout. |
| `customer-auth/http.ts:79–83`; `components/AccountForms.tsx:74–81` | Signup accepts exactly name/email/password; no collection/privacy/age notice. Origin/body limits, persistent limiting and mandatory verification already exist. |
| `src/modules/content/service.ts:19–22,37–57` | `saveContent(db, owner, input: ContentInput, expectedVersion?)` publishes snapshot/page/audit atomically. `getPublicSettings(db).publishedPolicyVersions.privacy` verifies PUBLISHED, nonempty, exact CAPTURED snapshot identity. |
| `src/app/api/admin/content/route.ts`; `/admin/content` | Existing OWNER publication path; no new publication API needed. `ContentInput`: slug/title/markdown/status/policyVersion plus separate expectedVersion. |
| `src/db/schema/customer.ts:16–60`; `requests.ts:33,44–49` | Sessions/accounts/profile cascade; verification rows have no customer FK. Linked requests prevent naive customer deletion. Request policy version/snapshot/time already exist. |
| `src/modules/shared/types.ts:8`; `requests/review.ts:31–63` | States: AWAITING_REVIEW, IN_REVIEW, QUOTED, DECLINED, CANCELLED. No completed/successful state; closed rows can reopen. QUOTED is not an unsuccessful closure. |
| `src/modules/requests/submission.ts:20–27,53–58` | Committed replay precedes current-policy check; preserve historical acknowledgements and unknown legacy NULL links. |

## Task1 — accurate policy plus manual process

**Modify privately:** both `docs/legal/` files above.
**Create:** `docs/runbooks/customer-privacy-operations.md` (generic).
**Reconcile:** `docs/runbooks/backup-restore.md` where it implies an arranged off-host backup service or unassigned retention.

- [ ] Finalize approved purpose/contact/adult/retention wording; remove draft scaffolding, set actual effective date, describe final domain as deferred to hosting rather than fabricate it. Do not reopen approvals.
- [ ] Describe manual reviewed retention, local backups and separate provider retention truthfully. Parent's retrieved evidence is in `/root/.hermes/cache/scratch/charms-signup-provider-research-20261029.md`: provider advertises India storage, but not every processing location; general policy warns archival retention after account termination. Store deletion must not imply provider archive erasure. No duplicate research needed.
- [ ] Write the operations below with parameterized SQL recipes, exact target/IDs, hold checks, rollback/read-back checks and a private case/backup register. No real contacts/customer data in Git.
- [ ] Later, publish final body via existing OWNER service with a demonstrably unused policy version and current expectedVersion. Read back exact page and CAPTURED snapshot. Do not alter previous publications or backfill historical requests.

Existing regressions: `tests/integration/content-reports.test.ts`, `request-submission.test.ts` cover publication reuse, snapshots, legacy history and replay. No policy schema/service rewrite needed.

## Task2 — collection notice and signup-only policy check

**Modify:**
- `src/modules/customer-auth/components/AccountForms.tsx`
- `src/modules/customer-auth/http.ts`, `gates.ts`
- `src/app/(store)/account/page.tsx`
- `tests/unit/account-forms.test.ts`
- `tests/integration/customer-auth.test.ts`
- `tests/e2e/customer-auth-enabled.spec.ts`

**Chosen small design (not a claim of legally mandatory age verification):**
- Add `canStartCustomerRegistration(db: AppDb, env?: CustomerReleaseEnv): Promise<boolean>` = existing release gate AND truthy verified `publishedPolicyVersions.privacy`. Use for account-page registration and **only signup** in HTTP; keep existing gate semantics for other auth routes/session/layout.
- Before submit explain required name/email/password, account verification/recovery and session/security use, optional profile, no marketing; link `/policies/privacy` for retention and the approved contact/closure route.
- Recommend unchecked required `I am 18 or over` self-declaration. JSON becomes exactly `{name:string,email:string,password:string,adultConfirmed:true}`; require literal boolean server-side and strip it before Better Auth. Update client body type for boolean. This is self-declaration, not verified age or blanket consent; no DOB/documents or persisted consent table.

- [ ] RED UI tests: visible notice/working policy link, unchecked declaration, submission blocked without it, input preserved on failure.
- [ ] RED integration tests: missing/false/string declaration or extra fields rejected; missing/draft/archived/empty/unverified/mismatched policy blocks signup with no customer/mail. Existing customer still signs in/recovers/signs out after policy withdrawal. Preserve flags/SMTP/origin/rate-limit tests.
- [ ] GREEN implementation and fixtures: `enable()` currently seeds SMTP only; seed captured synthetic privacy too. Update `register()` and explicit signup test bodies, retaining negative cases. Use existing `seedPolicy` in `tests/helpers/fixtures.ts`.
- [ ] Captured-browser fixture also currently seeds only SMTP: add synthetic policy, verify notice/link, check declaration, retain existing verification/login/reload/logout/reset flow. No real messages.

**Schema boundary:** Notice + self-declaration need no schema. Per-signup immutable acceptance evidence would require additional persistence only if explicitly required; current snapshots preserve publication text, not individual signup acceptance. Durable last-activity/hold fields become useful for future automation, not a prerequisite for reviewed manual handling.

## Task3 — retention operation without a new subsystem

**Create:** `tests/integration/privacy-operations.test.ts`; runbook from task1. Have tests exercise named parameterized SQL blocks from the runbook, not a different implementation. No public deletion API, cron or bulk purge CLI.

| Approved schedule / process | Minimum safe operation |
|---|---|
| Unverified registrations30days | Candidate `email_verified=false`, old `created_at`. Review exact IDs/holds; freeze writes, lock/recheck, reject unexpected linked requests. Delete `customer_verification` by exact `value=userId`, then customer with cascades. Preserve verified/recent/held records and staff namespace. |
| Inactive accounts24months, notice before deletion | Diary review; inspect surviving session/profile/request activity and correspondence. No durable last-active field exists; creation date or absent sessions do **not** prove inactivity. Unknown means contact/review, not purge. Record notice and follow-up date per case before closure. No new automatic grace period invented. |
| Contact-based correction/closure/deletion | Verify requester; enumerate records/holds. Disable customer/revoke sessions and verification immediately when closure approved; remove profile/credentials for deletion. Delete unlinked identity. If historical requests require retention, preserve FK through minimized disabled identity pending specific disposition; do not call disablement complete erasure. Review request contacts/notes separately; never delete same-email staff or attach guest history. |
| Closed unsuccessful enquiries12months | Candidate only DECLINED/CANCELLED with old latest matching closure event/version. Confirm no reopen, successful off-platform outcome, dispute or legal hold. Never use QUOTED or creation date alone. Review header contact fields, request/event/quote notes and account linkage. Preserve policy publications and historical version/snapshot/acknowledgement time. If retaining a minimal acknowledgement record, explain its specific retention reason and what was removed; do not call this whole-record erasure. Complete deletion versus historical evidence requires case-specific disposition, not unreviewed bulk removal. |
| Routine backups30days | Inventory exact paths/creation dates/class/expiry/holds privately, review due copies and delete only approved entries with read-back. No wildcard deletion/symlink traversal; existing local snapshots remain pending review. Hold reason/review date separately; never claim all copies erased from deleting a DB row. |
| Restore / child-data report | Restore into closed isolated access; reapply private deletion/hold register before reopening. Child reports use the same proportionate identity and data-disposition process; no invented age verification. |

Manual daily due-item review for30-day categories and monthly24-/12-month review is a practical implementation choice; record exceptions/overdue items rather than promise automatic precision. Use explicit UTC cutoffs and calendar months for month-based periods. Security/provider logs remain distinct, not silently swept into these rules.

- [ ] Test30-day boundaries, unverified cleanup/dependencies, verified/held/linked exclusions, transaction rollback and same-email staff preservation.
- [ ] Test account closure revokes old sessions/reset/verification links without altering SMTP, catalog, unrelated customers or historical request acknowledgements.
- [ ] Test old QUOTED/open/reopened/recently reclosed/unknown-outcome exclusions. Rehearse reviewed personal-data minimization while preserving exact acknowledgement tuple and snapshot. Explicitly review retired-record replay effects; ordinary active-request replay must remain unchanged.
- [ ] Rehearse backup expiry using only synthetic scratch directories/holds; verify exact selected removal. Rehearse suppression after synthetic restore. Tabletop contact intake, failed identity check, correction, held-data explanation and child report. No test email; do not claim inbox delivery from a tabletop.

**Important limit:** A schedule approval does not authorize destruction of existing records/backups. Retention operation can be reviewed/manual, and policy can say so; there is no need to build every eventual deletion/exception case into application code before enabling local signup.

## Test guards and later execution

- `scripts/test-env.ts`: explicit `.env.test.local` with all five required values; exact purpose `celestial-charms-foundation`, `cc_test@127.0.0.1:3318`, schemas `celestial_charms_integration_test` / `celestial_charms_e2e_test`. No ambient fallback.
- `scripts/test-target.ts`: project/service/worktree/loopback checks. `tests/helpers/db.ts`: DB identity + recorded UUID + InnoDB; FK-ordered reset. Keep guards. `db:test:prepare` destroys both disposable schemas; **never preview**.3319 is restore-only, unnecessary for schema-free activation unless testing that restore path.
- `vitest.unit.config.ts` lacks env-autoload prevention. Minimal test-safety edit: `envDir:false`; same in integration config while retaining explicit guarded `loadTestEnv()`. Extend `tests/unit/test-env-config.test.ts`. Installed Vite types support this option; clearing ambient environment alone does not stop `.env.local` loading. Use synthetic unit secrets.
- Later, after independently verifying/starting owned test targets, from worktree run:
  - `python3 scripts/node-local.py npm run test:unit -- tests/unit/account-forms.test.ts tests/unit/test-env-config.test.ts`
  - `python3 scripts/node-local.py npm run test:integration -- tests/integration/customer-auth.test.ts tests/integration/privacy-operations.test.ts tests/integration/content-reports.test.ts tests/integration/request-submission.test.ts tests/integration/customer-requests.test.ts`
  - `python3 scripts/node-local.py npx playwright test --config playwright.customer.config.ts` (capture only, serial after ordinary E2E; shared schema).
  - Full unit/integration regressions, lint/typecheck/build under established isolation; record actual exits. No installs/upgrades/migration required by this scope.

## Later activation / business decisions

After tests/review/publication, change **only actual private preview runtime** flags to literal `true`: `CUSTOMER_AUTH_RELEASE_ENABLED`, `CUSTOMER_PRIVACY_APPROVED`, `CUSTOMER_ABUSE_CONTROLS_APPROVED`. Web-only candidate cutover; preserve127.0.0.1 binding, APP_URL, volumes, keys and SMTP proof. Read back image/health/binding, flags, exact published policy/snapshot, account notice and anonymous session response. These smokes need no registration/mail. Preserve rollback image/config and policy history.

**No new business decision blocks implementing this local-preview slice.** Purposes, audience, identity/contact, activation and retention are approved. Per-case holds/disposition and notice follow-up remain operational decisions—not permission for blanket deletion. Final domain, external-provider specifics and public-launch legal review stay separate. The prior assistant's blanket “counsel must review” text is not evidence of a legal release requirement; this scope makes no legal-compliance certification.

**Not required:** full automated erasure/retention system, self-service export/delete UI, DOB/ID collection, CMP, new backup provider, completed-order status or consent/activity/hold migrations merely to activate this preview.
