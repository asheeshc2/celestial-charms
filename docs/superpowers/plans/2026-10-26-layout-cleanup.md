# Celestial Charms layout cleanup implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Follow the approved bounded repair scope below, not a brand redesign.

**Goal:** Repair the existing storefront, customer account and staff UI's layout and interaction clarity while retaining the approved brand.

**Architecture:** Scoped CSS and semantic component markup using the current Next/React stack. Preserve all APIs, business rules and deployment gates; no schema, dependency or authentication-policy changes.

**Tech Stack:** Existing Next.js 16.4.0, React 19.3.0, TypeScript, CSS modules/admin stylesheet, Vitest, Playwright, MySQL test isolation.

**Spec:** Existing `docs/superpowers/specs/2026-10-13-celestial-charms-store-design.md` visual tokens plus the user-approved chat scope: “Apply the cleanup across storefront, accounts and admin.” This is a bounded repair of that design, not a new product phase.

## Global Constraints

- Retain CC crescent, forest `#142c25`, deep green `#0e211c`, ivory `#f3eee3`, gold `#cbb782`, burgundy `#653240`, serif headings and existing body font.
- Never commit credentials, API secrets or customer data. No raw browser traces, provider replies or historical preview logs.
- Do not alter SMTP configuration, provider behavior, database schema, permissions, session boundaries, request ownership, payments, registration/release flags or data. No live email test actions.
- Keep orders as unpaid, unconfirmed requests without stock reservations.
- Work only in the existing feature worktree. Preserve unrelated modified root `compose.yaml`; never use it to start services. No merge/push/public deployment.
- No dependency installations or broad refactors. Product code changes limited to presentation/accessibility and the client-state changes necessary for disclosure/loading/feedback.
- Use the existing Node 24.21.0 binary in `.tools/node-v24.21.0-linux-x64/bin`. Mutating browser/integration suites only target verified owned isolated databases, never the live preview.

## Review Focus

1. Mail check/send/receipt must remain separate; checking a connection must never imply mail delivery or clear proof on an unchanged save.
2. Unsaved SMTP edits and in-flight input blocking must remain safe; feedback belongs near the action and cannot silently claim a newer configuration was tested.
3. At narrow widths and 200% zoom, labels/controls/navigation must not overlap; desktop filters stay available while mobile filters can collapse.
4. Account/password forms must never send credentials in GET URLs; disabled registration stays disabled, loading/errors are explicit, staff/customer identities remain separate.
5. Empty catalog evidence does not prove populated card/gallery layout; use existing synthetic isolated-browser fixtures before sign-off.

## Baseline evidence

A read-only live audit visited home, shop, cart, account, request, staff login, admin dashboard, mail settings, products, new product editor and inventory at 390 and 1440 CSS pixels. 22 saved snapshots; no horizontal overflow or automated axe A/AA violations on those states. No business writes or mail actions; temporary OWNER session signed out. Evidence lives in private scratch `charms-layout-review/audit.json` and screenshots. Current preview catalog is empty; do not seed it.

Actual defects: unstyled inline customer forms; inline/ambiguous SMTP receipt controls; disproportionate admin heading/spacing/plain technical status labels; mobile filters before results; broad `.header>div` applies nav minimum height to announcement.

### Task 1: Focused presentation cleanup with regression tests

**Files:**
- Modify `src/components/Header.tsx`, `src/components/Header.module.css` for scoped nav row and accessible mobile disclosure.
- Modify `src/modules/catalog/components/FilterPanel.tsx`, `FilterPanel.module.css`, and if needed `src/app/(store)/shop/CatalogView.tsx` for a mobile filter disclosure without duplicate controls/IDs.
- Modify `src/modules/customer-auth/components/AccountForms.tsx`; create scoped account CSS module shared with token/profile/history components as needed for consistent form layout.
- Modify `src/app/admin/admin.css`, `src/app/admin/page.tsx`, `src/app/admin/mail/page.tsx`, `src/app/admin/mail/MailSettingsForm.tsx`. Adjacent admin markup only if required for the same consistent presentation.
- Tests: extend existing unit files for affected components and add focused layout regression tests; adapt related browser selectors only to match clear revised copy.

**Interfaces:** Existing component props and HTTP contracts unchanged. Server-provided booleans/versions remain authoritative. No new server service/API.

- [ ] Add tests first: mail code labeled “12-character confirmation code” with helper “not an email address”; separate steps and accessible feedback; no check-triggered message send; existing proof/version and input blocking preserved. Run focused tests and capture intended RED.
- [ ] Add tests first: customer form groups/labels and safe POST fallback; session loading feedback, pending/error feedback without losing typed values; registration false has no signup form. Header menu Escape closes and restores focus; toggle label reflects state. Mobile filter disclosure has `aria-controls`/`aria-expanded` and preserves active query/GET semantics. Capture intended RED.
- [ ] Implement scoped presentation: consistent fields, 44px controls, readable headings/spacing, primary/secondary actions; labels above fields, descriptive field helper text. Password fields remain write-only.
- [ ] Mail layout: named steps for sender configuration/connection, test email and receipt confirmation. Explain sends to OWNER login mailbox, not the SMTP sender; code is received by email and not entered as an address. Keep 12-character server contract and expiry unchanged; do not hardcode a real mailbox or fake successful mail/error cause. Report generic send failure honestly in that action's context.
- [ ] Admin dashboard: compact useful header/nav, clearly grouped real counts and launch blockers with human-readable labels. Do not fabricate stats or hide missing setup.
- [ ] Account: cohesive sign-in/recovery/token forms using existing fonts/colors, explicit initial session-loading state and no raw inline control rows. Do not enable signup or duplicate login policies.
- [ ] Store: announcement scoped independently from nav row; mobile menu keyboard-friendly; mobile filters collapsed behind an accessible control, desktop expanded, active filters discoverable. Keep actual empty states and product list/gallery data contracts unchanged.
- [ ] Run focused and full unit suites, lint, typecheck; record real commands/results. Commit only approved source/test/docs files, never unknown Compose change. Report files and limitations.

### Task 2: Independent review and isolated browser acceptance

**Files:** regression browser coverage in `tests/e2e` where appropriate; private review/report artifacts in this plan's `.superpowers/sdd` directory.

- [ ] Fresh review of Task 1 diff for spec and quality, with the five review-focus boundaries. Fix substantive findings with covering tests.
- [ ] Run integration and ordinary/captured-mail browser suites serially against existing verified isolated test/restore databases, with all real email transport blocked. Check populated catalog/gallery fixture desktop/mobile screenshots.
- [ ] Exercise actual forms and screenshot at 390, 768, 1440 px plus 320px overflow check. Confirm label/control stacking, compact header, filter toggle, keyboard focus and readable status. Run axe on affected pages.
- [ ] Run production build; confirm no source-only claim of deployment.

### Task 3: Local preview web-only update and verification

**Files:** existing ignored `.tools/preview` packaging only; no root Compose or environment edits.

- [ ] Read actual preview image/Compose mounts and record baseline runtime/config digests and protected counts without values. No database migration.
- [ ] Build distinct candidate image; update web service only with the existing loopback Compose/runtime/volumes. Do not change MySQL or media.
- [ ] Read back exact running image/health, unchanged configuration/counts, blocked registration, and new rendered markup.
- [ ] Re-run read-only OWNER UI login/navigation/logout plus public desktop/mobile screenshots. Never click mail check/send/confirm or save settings.
- [ ] Report fixed areas, exact verification outcomes, local preview availability and outstanding SMTP provider rejection separately. No public-launch claim.
