# Manual customer privacy operations

This is an operator worksheet, **not a scheduled purge or a complete erasure system**. Schedule approval is not authority to delete existing records or backups. Rehearsals use synthetic isolated data only. No production/customer operation, publication, mail or release activation is authorized by running the tests.

## Responsibility, clocks and private evidence

The store operator owns the case register and due-item diary; nominate an authorized deputy for absences. Review unverified-registration and routine-backup due items daily, and inactivity/enquiry due items monthly. Record overdue work, exceptions and the next review; these are manual targets, not exact automatic execution times.

| Category | Trigger | Disposition after individual review |
| --- | --- | --- |
| Unverified registration | At least 30 days after `customer_user.created_at`, still unverified | U below, only if no linked request and clear holds |
| Inactive account | Review after 24 calendar months of evidenced inactivity | Investigate, notify, set case-specific follow-up; no automatic purge |
| Closed unsuccessful enquiry | At least 12 calendar months from latest matching closure event | E below only for confirmed unsuccessful outcome, no reopening/hold; decide retention of remaining evidence separately |
| Routine backup | 30 days from recorded creation of that copy | B below, reviewed exact files only |
| Legal/dispute/security obligations | Separate reason and review date | Restrict use; do not silently inherit the routine deadline |

Choose an explicit UTC `asOf`. Subtract 30 elapsed days for the day-based categories. For month-based categories use calendar months, clamping an invalid day to the last day of the destination month, retaining time of day. Record the calculated UTC cutoff, not an implicit database `NOW()`. Example rehearsal: asOf `2026-10-29T00:00:00Z`; unverified/backup cutoff `2026-09-29T00:00:00Z`, enquiry cutoff `2025-10-29T00:00:00Z`, inactivity review threshold `2024-10-29T00:00:00Z`. Equality is due; even one millisecond newer is not.

Keep these outside Git, with restricted operator access (directories 0700, files 0600) and appropriate encryption:

- **Case register:** case ID, verified requester/authority and proportionate identity-check result (do not routinely copy identity documents), exact customer/request IDs, purpose, approved field/action list, target identity, observed row version/update time, UTC cutoff, activity/outcome evidence, hold review/result/reviewer/time, notice and delivery/follow-up evidence, approver, execution/read-back counts, exceptions, retained fields/reason/review date. No blanket approval by email match.
- **Suppression register:** exact IDs and applied dispositions, timestamps and affected backup IDs; minimum information needed to avoid restoring deleted data. Keep it separately recoverable, access-restricted and reviewed for its own justified retention. It is still personal/linkable data, not anonymous. Record pending intent before a change, mark committed only after read-back; reconcile pending entries before reopening after any crash.
- **Backup register:** exact path for every copy/file, creation time, category, digest, filesystem identity, responsible owner, permitted access, due date, hold reason/review date, approved removal, observed result. Inventory existing local maintenance snapshots; absence of an external backup provider does not mean absence of copies. No existing copy is approved for deletion by this runbook.

There is no durable last-active, hold, unsuccessful-outcome or notice-delivery table. `CLEAR`, `UNSUCCESSFUL` and `APPROVED` below are **fresh human findings in the private register**, not facts SQL discovers. Missing/unknown evidence means STOP. Do not replace them with default constants in a bulk job. Never infer inactivity from account creation date, missing/expired sessions or an absent profile. Never infer failure from `QUOTED`, `DECLINED` or `CANCELLED` alone: a sale may have concluded elsewhere.

## Mandatory execution envelope (all SQL worksheets)

1. Verify the authorized target's host, schema, server UUID, operator identity and InnoDB against the case. Test runs must use the existing worktree/Compose/loopback/UUID guards; never point test resets at preview. Production work needs a separate per-case authorization.
2. Freeze **all app, staff, account, request, mail-token, job and administrative writes** and drain in-flight transactions. Restrict access while working. A database row lock alone does not cover external hold changes, email already in transit or every application path. Stop if the freeze cannot be established. Coordinate hold-register updates with the same operator lock. Review holds again immediately before applying.
3. Have an authorized recovery plan and protected consistent backup if needed; register any new copy and its expiry/holds. Do not create perpetual copies just to perform deletion. Preserve immutable policy publications. Inspect request contacts, event/quote notes, item snapshots, exports, correspondence, audit/security logs and backup locations separately.
4. Use **one connection**, timezone UTC, `multipleStatements:false`, prepared `?` parameters, `START TRANSACTION`, then exactly one reviewed ID per worksheet. Never interpolate customer values into SQL. Bind the observed version/update time from the approved review, not a newly fetched value that silently refreshes authorization.
5. Run the lock recipe first; it must return **exactly one** eligible row. Compare linked IDs/child counts with the reviewed case under lock. Zero, extra, changed or unexpected rows: `ROLLBACK` and reopen review. Execute the listed sequence only after those checks. SQL blocks are individual steps, not standalone authorization. Any error or unexpected affected count: `ROLLBACK`, not partial continuation. Do not disable foreign keys.
6. Read back all intended changes **before COMMIT** and compare protected rows/acknowledgements to the case snapshot. Require the stated header affected count. Then commit once, independently reconnect/read the exact IDs, update the register and only then release the write freeze. Record sanitized counts, not passwords, links, full contact exports or SQL parameter dumps. Rollback is available only before commit; restoring a backup after commit may reintroduce personal data and requires R below.

## U — unverified registration

Read-only candidate report; this is not a deletion list. Bind `[cutoffUtc]`. Hold review remains external, so held candidates can appear here.

```sql recipe:unverified-candidates
SELECT u.id, u.created_at, u.updated_at
FROM customer_user u
WHERE u.email_verified = 0 AND u.created_at <= ?
  AND NOT EXISTS (SELECT 1 FROM order_request r WHERE r.customer_id = u.id)
ORDER BY u.created_at, u.id
```

U transaction: `lock-unverified` `[customerId, cutoffUtc, holdDecision, approval]`; compare ID and dependencies; `revoke-customer-tokens` `[customerId]`; `delete-unverified` `[customerId, cutoffUtc]` (affectedRows **1**). Read back absent identity, sessions, credentials, profile and tokens for that exact ID. Cascades remove the three FK children; verification rows have **no FK**, so explicit exact `value = userId` removal is essential. Never search/delete tokens by email or by a token-identifier substring. Unexpected request links mean review, never disabling FK checks.

```sql recipe:lock-unverified
SELECT u.id, u.created_at, u.updated_at
FROM customer_user u
WHERE u.id = ? AND u.email_verified = 0 AND u.created_at <= ?
  AND BINARY ? = 'CLEAR' AND BINARY ? = 'APPROVED'
  AND NOT EXISTS (SELECT 1 FROM order_request r WHERE r.customer_id = u.id)
FOR UPDATE
```

```sql recipe:revoke-customer-tokens
DELETE FROM customer_verification WHERE value = ?
```

```sql recipe:delete-unverified
DELETE FROM customer_user
WHERE id = ? AND email_verified = 0 AND created_at <= ?
  AND NOT EXISTS (SELECT 1 FROM order_request r WHERE r.customer_id = customer_user.id)
```

## C — contact request, account closure and inactivity review

Receive access/correction/withdrawal/closure/deletion or child-data reports through the published privacy contact. Log receipt and requested scope. Verify identity proportionately using an established channel and relevant account/request evidence; possession of an email spelling, request reference or a matching staff email is not sufficient. Failed/uncertain verification: no data disclosure or mutation; request proportionate clarification and retain only necessary case evidence. Escalate urgent security/child concerns without inventing DOB collection or verified-age capabilities.

For access, enumerate only the verified person's actual records and redact third parties/secrets; never export password hashes, tokens, other customer or staff data. For correction, compare requested field values against the actual profile/account/request record, approve an exact field list and correct through the existing authenticated profile path where applicable. It requires name/phone/state/PIN together; it is not a field-clearing tool. Identity/email changes and historical request corrections need a separately reviewed transaction, not a guessed generic UPDATE or overwritten policy acknowledgement. Communicate what was changed and what could not be changed. This runbook does **not** implement a general correction/export API.

For inactivity, examine this read-only observation recipe `[customerId]` plus surviving request/event activity and correspondence. NULL is **unknown**, not evidence of no activity; even non-NULL times can be incomplete. Obtain sufficient last-activity evidence, record the 24-month review result, send the required notice using the approved channel, record actual send/delivery status and set an individually reviewed follow-up date. No blanket grace period is invented. Do not delete on uncertain activity, failed notice or unresolved response. The SQL below does not verify notice delivery.

```sql recipe:customer-activity
SELECT u.id, u.created_at, u.updated_at,
  (SELECT MAX(s.updated_at) FROM customer_session s WHERE s.user_id=u.id) last_session,
  (SELECT MAX(p.updated_at) FROM customer_profile p WHERE p.customer_id=u.id) last_profile,
  (SELECT MAX(r.updated_at) FROM order_request r WHERE r.customer_id=u.id) last_request,
  (SELECT MAX(e.created_at) FROM request_event e JOIN order_request r ON r.id=e.request_id WHERE r.customer_id=u.id) last_request_event
FROM customer_user u WHERE u.id = ?
```

For an approved closure, choose **one** disposition in the case:

- **DISABLE:** end account use, revoke sessions and verification/reset tokens; retains credentials/profile/identity. Not erasure. A legal hold may permit disablement but forbids erasing its evidence: obtain a separate documented hold-compatible authorization; do not falsely label the hold CLEAR to run this worksheet.
- **DELETE:** after clear holds, remove profile/credentials and delete only an unlinked identity. If links exist, STOP or obtain approval for MINIMIZE instead; never silently switch the case's disposition.
- **MINIMIZE:** where specifically retained request history requires the FK identity, disable and remove profile/credentials, replace name/email/image with a unique noncontact tombstone. Record retained ID, timestamps, FK/history and their specific reason/review date. This is not whole-person erasure. Later specific request disposition may remove the FK need.

C transaction: `lock-customer` `[customerId, approvedUpdatedAt, holdDecision, approval]`; `lock-customer-links` `[customerId]` and compare exact reviewed links; `disable-customer` `[customerId]` (affectedRows **1**); `revoke-customer-sessions` and `revoke-customer-tokens` `[customerId]`. For DELETE/MINIMIZE also `remove-customer-profile`, `remove-customer-credentials` `[customerId]`, then respectively `delete-unlinked-customer` `[customerId]` or `minimize-customer` `[freshRandomUUID + '@deleted.invalid', customerId]`, affectedRows **1**. Duplicate tombstone email or unexpected link: rollback, investigate. Read back active=false or absent, no sessions/tokens, and for deletion/minimization no profile/credentials. Verify old cookies, verification and reset links no longer work in an isolated rehearsal. Never send a test reset to a real customer to prove this.

```sql recipe:lock-customer
SELECT id, active, updated_at FROM customer_user
WHERE id = ? AND updated_at = ? AND BINARY ? = 'CLEAR' AND BINARY ? = 'APPROVED'
FOR UPDATE
```

```sql recipe:lock-customer-links
SELECT id, version, policy_version, policy_snapshot_id, policy_acknowledged_at
FROM order_request WHERE customer_id = ? ORDER BY id FOR UPDATE
```

```sql recipe:disable-customer
UPDATE customer_user SET active = 0 WHERE id = ?
```

```sql recipe:revoke-customer-sessions
DELETE FROM customer_session WHERE user_id = ?
```

```sql recipe:remove-customer-profile
DELETE FROM customer_profile WHERE customer_id = ?
```

```sql recipe:remove-customer-credentials
DELETE FROM customer_account WHERE user_id = ?
```

```sql recipe:delete-unlinked-customer
DELETE FROM customer_user WHERE id = ? AND active = 0
  AND NOT EXISTS (SELECT 1 FROM order_request r WHERE r.customer_id = customer_user.id)
```

```sql recipe:minimize-customer
UPDATE customer_user SET name = 'Removed customer', email = ?, image = NULL, email_verified = 0
WHERE id = ? AND active = 0
```

**Scope exclusions:** customer namespace only. `user`, `account`, `session`, staff roles, SMTP settings and catalog are not targets, even for the same email. Guest history stays guest; never attach it by email. Account closure does not erase request header contacts, notes, mailboxes, logs or backups. Explain residuals and next review to the requester; do not promise that token expiry or disablement is full erasure.

## E — closed unsuccessful enquiry minimization

Read-only report `[closureCutoffUtc]` uses the event matching current status **and version**, requires it to be at least 12 calendar months old, and rejects a later version/time event. Creation date is irrelevant. Report includes neither proof of unsuccessful outcome nor hold clearance. A recent reclosure restarts the clock. QUOTED/open/reopened/missing/ambiguous event history are excluded.

```sql recipe:closed-enquiry-candidates
SELECT r.id, r.version, e.id closure_event_id, e.created_at closed_at
FROM order_request r JOIN request_event e ON e.request_id=r.id
  AND e.request_version=r.version AND e.to_status=r.status
WHERE r.status IN ('DECLINED','CANCELLED') AND e.created_at <= ?
  AND NOT EXISTS (SELECT 1 FROM request_event newer WHERE newer.request_id=r.id
    AND (newer.request_version > e.request_version OR newer.created_at > e.created_at))
  AND (SELECT COUNT(*) FROM request_event same_version WHERE same_version.request_id=r.id AND same_version.request_version=r.version) = 1
ORDER BY e.created_at, r.id
```

Before E, review off-platform outcome, correspondence, holds, all header/contact/note fields, events, quotes, item snapshots and linkage. Unknown outcome or successful off-platform sale excludes this recipe. Choose and document why a **minimal historical record** still needs retention and its review date; otherwise a separate whole-record disposition is required. This recipe removes ordinary contact/notes and linkage, **not the entire request or all personal data**. Item/quote monetary/product snapshots, actor IDs, reference, submission-key tombstone, timestamps and acknowledgement history remain linkable. Personalized product snapshots, external exports and audit/mail records need separate assessment. Do not call this anonymization or complete erasure.

E transaction: `lock-closed-enquiry` `[requestId, approvedVersion, closureCutoffUtc, holdDecision, outcome, approval]`; require exactly one row; `lock-enquiry-events`, `lock-enquiry-quotes` `[requestId]`, compare reviewed child IDs/counts. Save the exact `(policy_version, policy_snapshot_id, policy_acknowledged_at)` tuple and publication body/hash privately. `clear-enquiry-event-notes`, `clear-enquiry-quote-notes` `[requestId]`; `minimize-enquiry-header` `[freshCryptographicRandom32BytesHex, requestId, approvedVersion]` (affectedRows **1**). Before/after commit require unchanged acknowledgement tuple/publication, cleared header and all event/quote notes, null customer link and version incremented by one.

```sql recipe:lock-closed-enquiry
SELECT r.id, r.version, r.policy_version, r.policy_snapshot_id, r.policy_acknowledged_at
FROM order_request r JOIN request_event e ON e.request_id=r.id
  AND e.request_version=r.version AND e.to_status=r.status
WHERE r.id = ? AND r.version = ? AND r.status IN ('DECLINED','CANCELLED') AND e.created_at <= ?
  AND BINARY ? = 'CLEAR' AND BINARY ? = 'UNSUCCESSFUL' AND BINARY ? = 'APPROVED'
  AND NOT EXISTS (SELECT 1 FROM request_event newer WHERE newer.request_id=r.id
    AND (newer.request_version > e.request_version OR newer.created_at > e.created_at))
  AND (SELECT COUNT(*) FROM request_event same_version WHERE same_version.request_id=r.id AND same_version.request_version=r.version) = 1
FOR UPDATE
```

```sql recipe:lock-enquiry-events
SELECT id, request_version FROM request_event WHERE request_id = ? ORDER BY id FOR UPDATE
```

```sql recipe:lock-enquiry-quotes
SELECT id, version FROM request_quote WHERE request_id = ? ORDER BY id FOR UPDATE
```

```sql recipe:clear-enquiry-event-notes
UPDATE request_event SET notes = NULL WHERE request_id = ?
```

```sql recipe:clear-enquiry-quote-notes
UPDATE request_quote SET notes = NULL WHERE request_id = ?
```

```sql recipe:minimize-enquiry-header
UPDATE order_request
SET contact_name = 'Removed contact', email = 'removed@deleted.invalid', phone = '', state = '', pin_code = '',
  note = NULL, customer_id = NULL, fingerprint = ?, version = version + 1
WHERE id = ? AND version = ? AND status IN ('DECLINED','CANCELLED')
```

Do not delete/edit `policy_publication`, rewrite accepted versions/times or fabricate a legacy snapshot FK: historical NULL stays NULL. Retain the old `submission_key` so an old payload cannot create a duplicate, but replace its personal-data-derived fingerprint with random bytes so old replay conflicts rather than claiming the retired request is newly awaiting review. The new version without a closure event intentionally removes this tombstone from future candidate selection. Do not reopen/requote a retired row; staff must consult the private case register (no new UI lock is implemented). Normal active-request replay is unchanged. A future workflow enforcing retired status would require separate scope.

## B — reviewed routine backup expiry, one exact file

Inventory each archive and each file of a directory-form backup; approve the complete set of exact paths individually. Freeze backup writers, restrict directory access, recheck holds and archive integrity/recoverability before removing any component. Never use shell globs, recursive deletion, symlink traversal or a list inferred from `mtime`. If any component is held/unknown, retain the whole copy for review. Empty directories can be retained; they contain no backup payload.

The following real operator snippet removes **one** regular file from its immediate approved root. Extract the fenced block unchanged to a restricted `.mjs` file; with Node 24 run `node <operator-script.mjs> < <private-reviewed-entry.json>`. JSON parameters: absolute `root` and `path`, `sha256`, `device`, `inode`, ISO UTC `createdAt` and `asOf`, `hold`, `approval`, `classification`. Obtain device/inode/digest from the reviewed file and creation date from the backup register. It performs no discovery or scheduling. The strict input, hold, age, identity and content checks are exercised using scratch synthetic files; this is not a pretend unlink action.

```javascript recipe:expire-backup-file
import {readFileSync, lstatSync, unlinkSync, existsSync} from 'node:fs';
import {resolve, dirname, isAbsolute, parse} from 'node:path';
import {createHash} from 'node:crypto';
const fail = () => {throw new Error('STOP: backup entry requires review');};
const e = JSON.parse(readFileSync(0, 'utf8'));
if(e.hold !== 'CLEAR' || e.approval !== 'APPROVED' || e.classification !== 'ROUTINE') fail();
if(typeof e.root !== 'string' || typeof e.path !== 'string' || !isAbsolute(e.root) || !isAbsolute(e.path)) fail();
if(resolve(e.root) !== e.root || resolve(e.path) !== e.path || dirname(e.path) !== e.root || e.root === parse(e.root).root) fail();
for(let p=e.root;;p=dirname(p)) {
  const s=lstatSync(p); if(s.isSymbolicLink() || !s.isDirectory()) fail();
  if(p===dirname(p)) break;
}
const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
if(!iso.test(e.createdAt) || !iso.test(e.asOf)) fail();
const created=Date.parse(e.createdAt), now=Date.parse(e.asOf);
if(!Number.isFinite(created) || !Number.isFinite(now) || new Date(created).toISOString()!==e.createdAt || new Date(now).toISOString()!==e.asOf || created > now-30*24*60*60*1000) fail();
const before=lstatSync(e.path);
if(!before.isFile() || before.isSymbolicLink() || before.nlink!==1 || before.dev!==e.device || before.ino!==e.inode) fail();
if(!/^[a-f0-9]{64}$/.test(e.sha256) || createHash('sha256').update(readFileSync(e.path)).digest('hex')!==e.sha256) fail();
const after=lstatSync(e.path);
if(after.dev!==before.dev || after.ino!==before.ino || after.size!==before.size || after.mtimeMs!==before.mtimeMs || after.isSymbolicLink()) fail();
unlinkSync(e.path);
if(existsSync(e.path)) fail();
console.log('Exact reviewed backup file removed; record result privately.');
```

Read back each exact target's absence and every retained copy's continued presence/integrity; update the private register. On interruption record partial completion and re-review the remaining set, not a blind batch retry. **No rollback after unlink**; this does not prove secure physical overwrite, storage-provider deletion or destruction of other copies. Node path checks cannot eliminate replacement races with hostile filesystem writers; the write freeze and trusted restricted directories are mandatory. Hold copies use separate review/disposition, not a misleading renewed routine creation date.

## R — restore suppression and release review

Use the guarded isolated restore procedure in `backup-restore.md`, with public ingress, account release flags, background jobs and outbound mail off. The backup may predate privacy work; do not expose it merely because checksums/counts match. Reconcile the separately recoverable suppression/hold registers first, including pending cases, subsequent corrections and held data.

For every restored exact customer/request ID, compare it to the original case, review current holds, freeze writes and reapply the appropriate U/C/E recipe. For restored retired requests use the restored version and preserved original case evidence, never assume the version of the post-cleanup live row. If an ID is absent, record verified absence rather than substituting an email-matched identity. If a new hold conflicts with deletion, retain restricted access and resolve explicitly. Revoke stale sessions/tokens under the separately authorized restore incident plan; verify no unintended staff or policy-history changes. Compare all intended suppression outcomes and retained acknowledgement tuples before considering reopen. There is no automatic suppression during restore. If the register is missing/unreconciled, **keep access closed**.

Rehearsal scope: `privacy-operations.test.ts` reintroduces a minimal synthetic customer snapshot on guarded 3318, then executes the same C recipes, with an unrelated identity preserved. It is explicitly not a full disaster restore. Existing `operations.test.ts` and `customer-migration-rehearsal.test.ts` exercise the actual logical restore/migration entrypoints on independently owned 3319. Together these test separate restore and suppression steps, not an automated end-to-end production recovery system.

## Contact/child-report tabletop and limits

Run these cases with synthetic details and record decisions privately; no message is sent by this exercise:

| Scenario | Expected operator decision |
| --- | --- |
| Access/deletion requester fails identity check | No disclosure or SQL; record clarification/next review |
| Verified profile correction | Check exact profile ownership; approved field list, existing authenticated save, read-back; do not edit historical acknowledgement |
| Verified closure with request on hold | Explain restricted retention, do not run erasure with CLEAR; separately authorize disablement if compatible with hold |
| Child-data report | Prompt private review, proportionate verification, identify exact records and urgent risks; same hold/disposition process; no claim self-declaration verifies age |
| 24-month review with no session rows | Unknown activity; investigate/contact, not deletion |
| Confirmed inactivity but notice undelivered | Follow up through approved contact process; do not treat send attempt as notice receipt |
| Restore without suppression register | Remain closed, recover/reconcile register before any reopen |

A tabletop proves procedure review, not inbox access, real response time, successful delivery, legal compliance or every correction/erasure exception. Follow applicable requirements without inventing a universal deadline or mandatory counsel approval from this document. Report actual residual data and providers' separate handling honestly. No SQL here operates on provider archives, recipient mailboxes, server/security logs, staging files, staff identities or storage snapshots outside the approved inventory.
