# Storefront Navigation and Shopping Experience Revamp Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace confusing generic navigation and empty taxonomy sections with a coherent modern product-browsing storefront, visible search/cart and clear mobile shopping paths.

**Architecture:** Primary surface is Explore (product browsing), not an oversized marketing landing page. Retain Next.js/React/CSS Modules and existing commerce services. Server supplies published navigation/category imagery; client shell handles accessible mobile navigation and cart count with SSR-safe existing local-storage model. Existing catalog/query/request/cart contracts remain intact.

**Tech Stack:** Existing pinned Next.js, React, TypeScript, CSS Modules, Vitest, Playwright. No new dependencies.

**Spec / approval:** On 28 October 2026 user rejected the prior CSS-only refresh as confusing, specifically Shop/Categories/Collections/Cart/Account, supplied a screenshot showing plain category buttons and empty Collections text, requested research and a full website design revamp using assistant judgment. This supersedes the previous typography-only scope. User has opted out of additional design questions. Implement directly, test and update only the local preview after independent review.

## Research and design decision record

Read primary UX research and current examples on 28 October 2026:
- Baymard, Make Product Categories the Top-Level Navigation Items on Mobile Sites (Jan24 2023): https://baymard.com/research-articles/main-navigation-product-categories — product types visible at first mobile-menu level; utility actions visually separate. Small catalogs need no elaborate mega-menu.
- Baymard, Homepage and Category Navigation UX best practices: https://baymard.com/research-articles/ecommerce-navigation-best-practice — reinforces direct product paths, clear catalog scope. Do not import sitewide benchmark percentages into marketing claims.
- NN/g, The State of Ecommerce Search (Jun24 2018): https://www.nngroup.com/articles/state-ecommerce-search/ — visible desktop search field beside global navigation, not hidden within advanced filters.
- NN/g, Utility Navigation: https://www.nngroup.com/articles/utility-navigation/ — distinguish user tools/cart from product taxonomy.
- Baymard,35 Data-Driven Ecommerce Best Practices: https://baymard.com/blog/ecommerce-ux-best-practices — emphasize cart link at upper-right sitewide header with clear contrast and count.
- Shopify ecommerce navigation guide: https://www.shopify.com/enterprise/blog/ecommerce-navigation — header hierarchy/search/cart and descriptive labels. References are principles, not permission to copy a brand. Research used search-returned primary-source passages; direct URL extraction backend was unavailable. No claim of independently browsing third-party store UIs.

Original composition: ivory main shell, compact forest/gold brand accents, serif wordmark/editorial highlights, readable sans-serif navigation/product UI. Direct product types form the browsing row. Cart is visually distinct upper-right, labelled and counted; account is a secondary utility only if existing release gate permits it. Search is visible on every storefront page. No carousel, fake reviews, discounts, payment claims, copied third-party design or new remote assets.

## Global Constraints
- Preserve forest-green/ivory/gold/crescent identity, English, INR, existing40 labelled illustrated samples and request-only/unpaid/unconfirmed/no-stock-reservation semantics.
- Never commit credentials, API secrets or customer data. Private docs/legal remain uncommitted. No real SMTP emails for design QA.
- No dependencies, schema, payments, auth policy, SMTP settings, release/privacy/abuse flags, policy publication or public ingress changes. Display-only account availability must use existing canRegisterCustomers; do not weaken it or create a new auth gate.
- Worktree /home/n8nuser/witch_craft-shopping-site/.worktrees/celestial-charms-initial-store, branch feat/celestial-charms-initial-store, BASE6757d07f712c07dc16c3111b4783e1ea4b95e0d8. Preserve dirty root compose.yaml, private docs/legal and unrelated repair plan.
- Live preview127.0.0.1:3102 read-only until parent-controlled cutover. Mutating tests only on verified owned isolated DBs3318/3319. Block private env autoload; unit envDir:false. No reset/downgrade of preview.
- Existing public routes, product variant choices, pagination, query validation, price resolution, request idempotency, account/session boundaries and cart persistence remain functional. No invented direct-add choice when product has multiple variants.
- No merge/push/public release. Local preview uses .tools/preview/compose.yaml and candidate-override.yaml only.

## Review Focus
- Navigation must handle zero/one/many/long-named published categories without clipped links or unreachable taxonomy beyond first100; no draft/private taxonomy leaks.
- Badge must reflect normalized quantities after add/update/remove/request-clear/reload and storage events; failed writes must not change it, malformed/unavailable storage must not crash or mislead.
- Mobile menu keyboard/escape/focus/route-change/resize behavior, target size44px and no hidden cart behind hamburger; no stale overlay or body lock.
- Global search vs catalog filtering must preserve existing query constraints, category/collection scope and useful back navigation; no duplicated confusing visible search controls.
- Shared header/style changes cannot regress closed account/admin login, cart/request validation/feedback, long product details, native zoom or horizontal overflow.

## Task 1: Rebuild storefront navigation and product-led composition

**Files:**
- Modify src/components/Header.tsx and Header.module.css; add focused navigation/cart indicator helpers if needed.
- Modify src/app/(store)/layout.tsx to pass published categories and existing customer availability; expose no private runtime details to client.
- Modify src/app/(store)/page.tsx and scoped homepage CSS for image-led browsing; preserve existing published queries, use representative image from actual published products per shown category (bounded queries, no invented thumbnails). Keep no-image fallback text clean.
- Modify src/app/(store)/shop/CatalogView.tsx and scoped catalog styles/FilterPanel as needed; remove empty Collections message and duplicate bottom taxonomy clutter. Keep existing taxonomy pagination reachable when needed, including later empty page Previous navigation. No unconditional first-page-only category cap that strands existing routes.
- Modify src/modules/cart/browser-store.ts plus focused client hook/tests for a well-defined successful-write event; retain existing storage envelope and exceptions. Inspect all callers including RequestForm before change.
- Improve cart/detail presentation only as needed to match new shell, without business-logic rewrites. Existing ProductCard component may gain clear View details affordance but no invented quick-add option.
- Test new tests/unit/storefront-navigation.test.ts and tests/e2e/storefront-navigation.spec.ts (or repository-equivalent focused files); update prior retail tests only for deliberate new structure while preserving quantitative readability/overflow/footer checks.

**Interfaces / exact behavior:**
- Header receives published category name/slug pairs and accountAvailable boolean from server. Keep backwards-compatible defaults for isolated tests. Primary desktop row: Shop all followed by published product-category names. Current catalog has four; expose directly. No generic Categories/Collections anchor tabs as primary choices. Additional categories use accessible disclosure/directory without dropping existing taxonomy reachability.
- Header: logo left; labelled GET search /shop?q=... (maxLength120; ordinary server validation unchanged) in center desktop/second row mobile; Cart icon plus text and total quantity badge right. Cart remains visible outside closed/open mobile menu. Account is separate utility when actually available; do not advertise dead sign-in when gate is closed. Direct /account closed message remains.
- Mobile: compact brand/menu/cart row, visible search below; menu shows actual categories immediately plus Shop all; Escape closes and restores focus; keyboard activation works; navigation closes panel. Prefer native nonmodal disclosure with clean focus handling or properly implemented dialog, not hover-only menus. Only compact brand row may be sticky if used; do not obscure focus/content on zoom.
- Cart count uses normalized existing cart quantities, not monetary amount or unique-line count. SSR safe and updates same window only after successful writeCart, cross-tab storage events including storage clear, reload and request acknowledgement. No fake success when localStorage fails. Badge includes accessible label; zero state is clear.
- Home: concise headline explaining offered product types, product-led artwork using actual published media rather than a large duplicate logo. Compact promotional area, visible Shop all CTA; image-backed Shop by category tiles and featured products with truthful labels. Collections only when published/nonempty, secondary to categories. No empty publishing/admin messages on shopper-facing screens.
- Shop/category: concise title/breadcrumb/description, category navigation near products, result count and sort/filters separated visually. No huge always-expanded administrative-looking form above product results. Advanced filters can collapse at desktop/mobile with accessible summary and visible active-filter state; preserve sort/search/price semantics and valid GET submission.
- Product detail: clear image/details/options/add-to-request-cart hierarchy, complete long text and no footer overlap; cart: clear selected items, indicative amounts and Review request action, guest flow not blocked by account CTA.
- Readability: body16px, metadata>=12px, card names>=16px, prices>=16px; normal desktop titles<=48/mobile<=36. Mobile two cards where readable, four desktop. At1440x900 first catalog image top<=480;390x844<=560. Targets refer catalog first image, not a fixed new home ordering.

- [ ] Read actual source/callers and prior retail report. Record unchanged unit baseline and read-only before screenshots before edits.
- [ ] Write failing unit/browser tests for navigation hierarchy, working header search, no empty Collections/closed Account advertisement, visible counted cart, successful/failed storage cases, and menu keyboard/focus behavior; watch expected RED.
- [ ] Implement coherent composition across header/home/catalog/detail/cart; use existing brand assets and published media. Do not stop at CSS-only restyling of old menu.
- [ ] Verify tests GREEN; full units/integration/ordinary/captured browser suites serially in guarded isolated environment, lint/typecheck. Test first-level categories, search→product→select option→add→badge→cart→quantity/remove→badge; synthetic request completion updates badge, cross-tab/reload persistence, and existing old-password/session flows unchanged.
- [ ] Capture and inspect populated home/catalog/category/product/cart (empty+populated)/account-closed/admin-login at320/390/768/1440. Exercise menu open, search results, zero matches, active filters, long names, keyboard, axe and native200% zoom where available. Label actual vs CSS zoom accurately. Add inaccessible-navigation/empty-section assertions; compare composition, not just overflow.
- [ ] Commit scoped source/tests/new plan only. Report exact commands/exit codes/failures/retries, screenshots and remaining issues. No deployment by implementer.

## Task 2: Independent review and guarded local delivery

- [ ] Independent spec/code/visual review across full new commit range; resolve important findings with reviewed fixes.
- [ ] Build final tagged preview and production images; verify production smoke on owned isolated target before/after restart.
- [ ] Parent private baseline of all35tables/media/runtime/settings; preserve rollback mapping and recreate only preview web with reviewed image. No policy/flag changes.
- [ ] Verify exact running image, healthHTTP200, source hashes and unchanged data/media/settings before any authenticated checks.
- [ ] Read-only deployed desktop/mobile visual and navigation tests; use isolated tests for cart/request business writes. No emails, settings or requests on live preview. Cleanup owned tests, retain volumes and evidence.
- [ ] Report actual result and limits in plain language. Legal draft unresolved business/provider/retention facts remain separate; no invented publication commitments.
