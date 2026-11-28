# Private privacy-policy publication and local activation record

## Final state — 29 October 2026

Parent completed authorized local-preview publication and activation at source0fae34c21a41412f37a5f7cd36286cf624ff19b4. Exact body published as privacy-2026-10-29-local-0fae34c through OWNER saveContent; CAPTURED snapshot/page/audit read back. Private policy body SHA2562c232d4e528d7053b15dfea0286ec817e13bc7d7236ac1cdfad7490ed7b8d083 is unchanged. All three customer release flags are true on healthy signup-0fae34c image, bound only127.0.0.1:3102. Desktop1440/mobile390 hydrated registration/unchecked required adult declaration/privacy link checks passed with no form submission or extra mail.

Initial activation rolled web/config back because anonymous-session GET created its expected rate bucket. Publication remained immutable. Parent identified exact loopback get-session bucket from installed auth code and live equality checks, added narrowly bounded preservation allowance with11 positive/negative tests, and retried successfully without a second publication. All prior rate rows preserved; only content/page/snapshot/audit and that single smoke bucket changed. Catalog/media40, SMTP/settings/customer/staff rows and MySQL identity preserved. Owned test containers stopped.

Manual handoff/registers initialized at /root/.local/share/celestial-charms-preview/privacy-operations (directory0700/files0600): Ashu is technical administrator responsible for diary/case execution; approved business contact handles intake. Existing24backup files inventoried for review, not approved for deletion. First daily review30October2026 and monthly review1November2026. This records handoff, not completed recurring human work, inbox staffing or automated erasure. No real cleanup performed. Public launch, final domain, public security/off-host recovery remain separate.

The preparation chronology below is historical; its pending-publication wording does not describe this final state. The notes file remains private/uncommitted, while the approved policy body is now served on the local preview.

**Updated:** 29 October 2026. Companion: `privacy-policy-draft.md`, final proposed publication body with effective date 29 October 2026. These files remain private and uncommitted. If publication is delayed, reconcile the effective date with actual publication rather than silently backdating it.

## Authority and confirmed facts

- Owner approval of the policy approach and signup activation was received on 29 October 2026. Do not request the same approval again. Publication and runtime activation remain the parent operator's separate steps after independent review; this task performed neither.
- Bhasha Yadav operates Celestial Charms as an individual/sole proprietor. Approved contact: Bhasha Yadav, asheeshc2@gmail.com; address A36, Overseas apartment, Sector 9, Rohini, New Delhi 110034. No additional formal grievance appointment is invented.
- Ashu reports that the Docker application/database run on the administrator's own server in India, not a rented VPS/cloud service. Do not imply the sole proprietor owns that hardware or extend the country claim to every external service.
- Final public domain is deliberately deferred until public hosting. It is not an unresolved local-preview implementation decision and must not be fabricated from the loopback origin.
- Owner reports no separately arranged backup service/provider. Local operational maintenance copies exist. They still need exact inventory/access/expiry/hold review; none was deleted in this task.
- Approved purposes: accounts, enquiries and order requests; no sale of personal information, marketing or promotional email in this phase. Intended audience: adults 18 or over. Contact-based access/correction/closure/deletion/withdrawal handling is approved.
- Approved retention: unverified registrations 30 days; accounts reviewed after 24 months of evidenced inactivity with notice before deletion; closed unsuccessful enquiries 12 months from closure; routine backups 30 days; legal/dispute obligations separately reviewed. Approval does not authorise unreviewed real-data cleanup.

## What changed from the earlier draft

The policy no longer contains publication placeholders, unsupported provider promises, a blanket counsel-approval mandate or stale statements that retention approval is missing. It states manual reviewed operation, not automatic precision or complete erasure. The publication body describes account collection and adult self-declaration without claiming verified age or persisted per-signup consent evidence. The contact route is the approved privacy contact, not an invented formal statutory role.

Section 7 describes the actually exercised procedures: exact-ID unverified deletion with token cleanup; disablement/session revocation; unlinked account deletion; disabled/minimized linked identity; enquiry contact/event/quote-note minimization with unchanged acknowledgement history; exact-file backup expiry; and manual suppression on restore. It explains retained references, history and other copies, instead of equating partial minimization with whole-record deletion. Full exceptions, provider deletion, general export/correction APIs, scheduler and automatic restore suppression are not represented as implemented.

`docs/runbooks/backup-restore.md` now distinguishes current local copies/no external provider from **unchanged public-launch requirements** for protected off-host recovery, encryption/access review, monitoring and recovery ownership. It cross-references the suppression/hold register before reopen. Local restore success is not evidence that these public-launch requirements have been met.

## Technical evidence and boundaries

- Task 2 source commit `fa53c09619ab5e5ea4059a8467d7c84b790514ee`: signup-only verified-published-policy gate, required literal adult declaration and collection notice; existing login/recovery/session access not made dependent on continued policy publication. No DOB/consent/activity/hold schema added.
- Task 1/3 exact named SQL and executable single-file expiry recipe: `docs/runbooks/customer-privacy-operations.md`; synthetic consumers: `tests/integration/privacy-operations.test.ts`. All mutation SQL is loaded from that runbook, not copied into a competing implementation. Operator hold/activity/outcome/notice checks remain human decisions.
- Final clean-environment `npm test` retry: 422 unit tests and 260 integration tests passed. Two earlier full runs each had 422 passing units and integration 259 passed/1 failed: first `unambiguous v1 JSON document remains restorable on owned server` timed out at 120 seconds; later `rehearses on fresh isolated 0008 rows and refuses rerun/wrong identity` exceeded its 15-second test limit while its synchronous child ran for about 325 seconds. No tests, guards or timeouts were relaxed; idle checks preceded unchanged passing retries. Intermittent restore/migration latency remains unexplained, not fixed. Ordinary browser 83/83, captured browser 10/10, lint, typecheck and build passed in the clean runner. The first ordinary-browser invocation also passed but its npm alias bypassed the earlier runner's environment-file hiding condition, so it is not clean-isolation evidence; a separate fully clean ordinary run replaced it. Detailed commands, failures and hashes are in the ignored `task-1-3-report.md` beside the task ledger.
- Fresh ownership/loopback/worktree/recorded UUID/InnoDB checks preceded mutating tests. New privacy tests mutate only the guarded 3318 integration schema. Existing full logical restore and migration rehearsals use the independently owned 3319 target. Neither target is the preview database.
- The suppression test writes/reads a minimal synthetic identity snapshot and reapplies the exact customer deletion recipes after reintroduction on 3318. This is not a full end-to-end disaster restore; existing 3319 restore tests exercise actual logical restore separately. No claim of an automated restore hook.
- A simulated restore is kept conceptually closed; no preview ingress, customer-release flags or live data were changed. No real cleanup, real mail, publication, deployment or Netlify action occurred.

## Manual case tabletop performed (synthetic; no mail)

The operator worksheet was walked through against these scenarios:

| Scenario | Disposition recorded in this exercise |
| --- | --- |
| Requester cannot establish identity | No disclosure or mutation; seek proportionate clarification. |
| Verified person corrects saved profile | Use existing authenticated profile save with validated name/phone/state/PIN; read back exact owner record. Historical request snapshot/acknowledgement is not overwritten. Full regression includes the existing profile correction/history-preservation test. |
| Linked request is on dispute hold | No erasure or false CLEAR decision; explain restriction and retained reason. Disablement needs its own hold-compatible approval if necessary. |
| Child-data report | Private intake, proportionate verification and specific-record risk/hold/disposition assessment. No invented age check or parental-consent implementation. |
| Old account has no sessions | Activity remains unknown; creation age/absence is not proof of inactivity. No deletion. |
| Inactivity notice did not arrive | Follow up; no deletion based on send attempt. |
| Restore has no suppression register | Keep access closed until recovered/reconciled. |

This is a tabletop, not a test of privacy-mailbox login, inbox arrival, actual response staffing or a legal deadline. No message was sent to the contact address. Test capture mail is not real delivery evidence.

## Provider evidence

Saved SMTP host metadata identified Rediffmail Pro on 29 October 2026; no credentials are copied here. Official-source evidence supplied by the parent is in `/root/.hermes/cache/scratch/charms-signup-provider-research-20261029.md`; underlying fetched HTML/text is in `charms-signup-source-text-20261029/` under the same scratch root.

- Rediff general privacy policy (`https://m.rediff.com/w3c/policy.html`) warns that information may remain archived after account deletion/termination.
- Rediff business-email security page (`https://workmail.rediff.com/secure-business-email-prevent-hacking-spoofing`) advertises government-approved data-centre storage in India.
- These statements do not prove every processing/subprocessor location, account-specific retention, deletion from recipient inboxes or an independently audited contract. The policy attributes the storage statement and preserves those limits rather than reopening provider identity or inventing guarantees.

## Historical evidence, not rerun here

On 28 October 2026 the user confirmed receiving controlled verification and password-reset messages; the supplied report recorded 33 browser checks. On 29 October 2026 the parent's read-only readiness check saw healthy loopback preview `navigation-e65f61c`, SMTP version 10 with receipt-confirmed metadata, all customer flags unset and privacy unpublished. Those facts are historical supplied evidence, not a fresh live activation result from this task. No additional real sends were needed or performed.

The earlier legal research ledger remains in `/root/.hermes/cache/scratch/charms-privacy-draft/`. It contained government-hosted statutory/Gazette sources and dated observations. This task did not recheck current applicability, subsequent amendments or deadlines, and does not certify legal compliance. Do not promote old research, an assistant recommendation or a downloaded PDF into a new mandatory counsel gate. Applicable obligations still require their own assessment for public launch.

## Remaining parent/operator steps

- Independently review the source/runbook/tests and private body, including explicit partial-minimization limits and retained-record reasons.
- Publish through the existing OWNER versioned service with a demonstrably unused version and correct expectedVersion; independently read the exact page and CAPTURED snapshot. Do not edit earlier snapshots or backfill unknown legacy consent.
- Only after that review/publication, perform the separately authorised local-preview activation and read-back. This document does not assert signup is enabled.
- Maintain the private case/hold/suppression/backup registers and execute the manual diary after activation. Real cases require individual authority, fresh checks and exact IDs; no operation on existing data is authorised here.
- Before public launch: final domain, HTTPS/ingress/security/incident readiness, verified privacy-contact staffing/access and applicable obligations, actual backup inventory/protection/off-host recovery and alert responsibility, and any needed external-provider contractual details. No invented public-ready claim or global legal-compliance claim.
