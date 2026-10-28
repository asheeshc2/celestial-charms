# Storefront Retail Refresh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Deliver a product-first, readable, attractive responsive storefront on the existing local preview.

**Architecture:** Retain the existing Next.js/React components, forest/ivory/gold palette and serif brand accents. Adjust shared typography conservatively, then use scoped storefront/header/card/filter/detail styles to reduce chrome and improve product visibility. No data model or commerce behavior changes.

**Tech Stack:** Existing pinned Next.js/React/TypeScript/CSS Modules, Vitest and Playwright; no dependency additions.

**Spec:** User-approved chat direction, 28 October 2026: smaller balanced headings, readable product details, compact header/filter area, larger product imagery, clearer prices, consistent cards, desktop-width use and tighter mobile spacing. User explicitly said “Use your judgement and go ahead with your recommendations”; no further design or execution-method approval required.

## Global Constraints
- Preserve forest-green, ivory, gold and crescent identity, English and INR.
- Keep request-only/unpaid/unconfirmed semantics, sample labels, sourcing status and no stock reservation.
- No schema, dependency, credentials, SMTP, account-release flags, policy publication, payment, ingress or unrelated Compose changes.
- Never commit credentials, API secrets or customer data. Private legal drafts remain private and uncommitted.
- Existing worktree `/home/n8nuser/witch_craft-shopping-site/.worktrees/celestial-charms-initial-store`, branch `feat/celestial-charms-initial-store`; preserve unknown edits.
- Live preview review read-only. Database-mutating tests must attest owned isolated test targets; never reset preview. Prevent private env-file autoload in tests.
- Desktop cards remain four columns, mobile two where readable (320px included). No clipping/line-clamping away important product names/status or price information.
- Local preview cutover only, after review and verification, using `.tools/preview/compose.yaml` and `candidate-override.yaml`; preserve all data/media/config.

## Review Focus
- Long real product names/descriptions must wrap without overflow or footer overlap.
- Mobile filters remain discoverable and keyboard-operable, desktop filters remain usable, URL behavior preserved.
- Large/zoomed text and 320px screens retain complete actionable controls.
- Shared styles must not regress cart/request, account closed feedback or admin login/forms.
- Product prominence must improve with actual images and pricing, not fake trust claims, discounts or inventory.

## Task 1: Responsive retail presentation and regressions

**Files:**
- Modify `src/styles/globals.css`, `src/components/Header.module.css`, `src/components/Footer.module.css` as required.
- Modify `src/modules/catalog/components/ProductCard.module.css` and actual catalog filter CSS/component and `(store)` home/shop/detail markup only where needed.
- Test: `tests/e2e/retail-layout.spec.ts` (new) and relevant existing layout/interaction unit tests.

**Interfaces:** Existing component props, links, request/cart/filter APIs and auth boundaries are unchanged. Produces style/layout behavior and executable geometry/typography regressions.

- [ ] Inspect actual home/shop/category/product markup, typography tokens and tests. Record clean unit baseline with envDir:false and no private env autoload.
- [ ] Add failing browser regressions with concrete checks: desktop catalog h1 <=48px at1440; mobile h1 <=36px at390; product metadata >=12px, card names >=16px, prices >=16px; first card image starts <=480px at1440x900 and <=560px at390x844 with filters collapsed; no horizontal overflow at320/390/768/1440; full long-detail content ends before footer. Preserve existing non-enumeration and release-closed behavior.
- [ ] Run against baseline and retain expected RED evidence before changing production files. Use owned isolated fixture for test seeding; live preview read-only measurements may supplement.
- [ ] Implement measured typography, compact navigation/intro/filter grouping, image-led cards with clearer price hierarchy and mobile spacing. Fix percentage vertical detail gap with fixed/clamped row gap. Designer choices: body16px, metadata12–13px, card names16–20px, normal titles32–48px desktop/28–36px mobile, max content width1280px with16px mobile gutters. Home hero can be44–60px desktop if balanced and compact. Do not add fake social proof or new functionality.
- [ ] Run new regressions GREEN, full unit, lint/typecheck and ordinary/captured-mail browser suites in isolated setup. Inspect real populated home/shop/category/long product/cart/account/admin-login screenshots; preserve keyboard/accessibility checks and state semantics. Tests that depend on intentional old layout should be updated to meaningful equivalent assertions, not weakened.
- [ ] Commit only scoped source/tests/this plan; write implementation report with commands, exit codes, RED/GREEN evidence, screenshots and concerns. No deployment by implementer.

## Task 2: Review, build and guarded local preview cutover

**Files:** ignored operation evidence and `.tools/preview/candidate-override.yaml` only.
**Interfaces:** Consumes reviewed Task1 commit; produces healthy actual preview at127.0.0.1:3102 with identical DB/media/settings.

- [ ] Independent task/spec/code review and correct important findings; final review includes shared CSS consumers and no out-of-scope changes.
- [ ] Run final full test gates, build distinctly tagged preview and production images, production smoke against attested isolated target.
- [ ] Save private preview fingerprints; retain rollback mapping. Recreate only web, not MySQL, using actual preview Compose paths.
- [ ] Verify exact image, healthyHTTP200, loopback bindings, unchanged tables/media/runtime/config/flags before any authenticated smoke.
- [ ] Re-run public read-only layout screenshots/metrics on actual updated preview across mobile/tablet/desktop and long product; retain selected before/after evidence. Stop only owned temporary test services; preserve volumes.
- [ ] Report deployed result and remaining privacy/signup approvals accurately. Do not call the service publicly launched.
