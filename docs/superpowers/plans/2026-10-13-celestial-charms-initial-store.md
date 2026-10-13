# Celestial Charms Initial Store Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the approved mystical storefront, private product/inventory panel and guest order-request review flow using MySQL, without pretending payments or booking are active.

**Architecture:** A Next.js/TypeScript modular monolith with Drizzle/mysql2 and MySQL/InnoDB; Better Auth protects provisioned staff accounts. Business services own transactions and authorization; routes/pages are thin adapters. Browser carts are provisional; server-reviewed requests persist snapshots without reserving stock.

**Tech Stack:** Node 24 project-local runtime, npm, Next.js, React, TypeScript, Drizzle ORM/Kit, mysql2, Better Auth/Drizzle adapter, Zod, sharp, Vitest, Playwright, CSS Modules, Docker Compose/MySQL 8.4 development packaging.

**Spec:** `docs/superpowers/specs/2026-10-13-celestial-charms-store-design.md` (user approved).

## Global Constraints

- Brand **Celestial Charms**, English-only website, **B — Lunar Charm** CC crescent mark, approved v3 visual direction.
- Preserve forest `#142c25`, deep green `#0e211c`, ivory `#f3eee3`, antique gold `#cbb782`, burgundy `#653240`, body ink `#25342c`, muted text `#62685c`; Georgia/serif headings and Trebuchet MS/Arial body baseline.
- MySQL/InnoDB only for integration acceptance; no SQLite/PostgreSQL stand-ins.
- INR money uses integer minor units. Shipping/tax unknown is `null`/pending, not zero/free.
- `READY_STOCK`, `MADE_TO_ORDER`, `SOURCED_ON_REQUEST`; finite stock/capacity, explicit lead times and indicative sourced pricing.
- Requests do **not** reserve/decrement stock/capacity and are never paid/confirmed orders.
- Guest contacts: name, email, phone, Indian state and PIN code; optional product note. No full address, sensitive consultation intake or evidence uploads initially.
- Request states `AWAITING_REVIEW`, `IN_REVIEW`, `QUOTED`, `DECLINED`, `CANCELLED`; no paid/fulfilled toggles.
- Roles `OWNER`, `CATALOG_MANAGER`, `REQUEST_MANAGER`; enforce permissions on server services and routes.
- No live payment gateway, invoices, refunds, booking, customer signup/order-history, automated email, discounts/bundles or fabricated sales reports in this phase.
- Preserve existing docs/mockups; no invented product data, testimonials, contact email or tax configuration in production. Synthetic fixtures belong only to guarded test databases.
- No secrets/customer exports in Git or logs; exclude `.superpowers/`, `.tools/`, `.env*` except `.env.example`, uploads, backup files, test artifacts and dependency/build directories.
- No global Node upgrades, changes to unrelated containers/services, public port exposure, reverse-proxy edits or deployment without separate authorization.
- Plan approval/execution-method handoff precedes implementation. Dependency pins are candidates until installed compatibility/auth/migration tests prove them.

## Review Focus

1. Repeat submit after a lost response must create one request; the same token with changed data must not overwrite it (Task 8).
2. A changed price, archived variant, duplicate cart lines or depleted capacity between browsing and submit must trigger review/error, not silently accept stale prices (Tasks 7–8).
3. Camera images, forged MIME, oversized/decompression-bomb input and hostile filenames must not expose metadata, execute content or escape storage (Task 4).
4. Concurrent stock edits, stale quote versions and demoting the last owner must fail safely with an actionable conflict, not erase another user's work (Tasks 2, 5, 9).
5. Missing contact/policy/shipping/tax settings must hide unavailable features and clearly show pending configuration; they must never become fake zero fees, emails or invoices (Tasks 9–10).

---

## Starting point, environment and candidate pins

Inspection on October 13, 2026: repository root contains docs, `.superpowers/` and `.gitignore`; no Git initialization, package manifest or production application. Host Node is `v18.20.4`, npm `9.2.0`; Docker executable exists, but daemon/Compose readiness has not been verified. No application tests have run.

Use a verified official Node `v24.21.0` project-local runtime or isolated development container, not host Node 18. This Node 24 release is listed as LTS in the official release index.[13] Next's candidate requires Node >=20.9 and Vitest's candidate requires Node 22.12/24/26-family support, so host Node 18 is not an execution target.[1][10]

Current primary npm metadata was captured in `docs/superpowers/plans/2026-10-13-package-snapshot.json`:

| Package | Candidate exact pin | Provenance |
|---|---|---|
| next | 16.4.0 | [1] |
| react | 19.3.0 | [2] |
| react-dom | 19.3.0 | [3] |
| drizzle-orm | 0.45.4 | [4] |
| drizzle-kit | 0.31.11 | [5] |
| mysql2 | 3.24.5 | [6] |
| better-auth | 1.7.7 | [7] |
| @better-auth/drizzle-adapter | 1.7.7 | [8] |
| zod | 4.6.7 | [9] |
| vitest | 5.0.4 | [10] |
| @playwright/test | 1.64.0 | [11] |
| sharp | 0.35.5 | [12] |

During Task 1 resolve/pin compatible TypeScript, Vite, tsx, types, ESLint, React Testing Library, jsdom and axe tooling against these candidates; commit the complete lockfile. The auth schema-generator package observed in the primary registry is `auth` with the `auth` executable, version 1.7.7.[14] Confirm its installed help/config flags rather than guessing legacy CLI commands. Do not install the Drizzle RC from a website example. If any candidate fails compatibility, stop the foundation gate and document the supported alternative before continuing.

## File structure and shared decisions

```
src/app/                         thin Next routes/layouts
  (store)/                      homepage/shop/category/collection/product/cart/request/content
  admin/                        login + protected catalog/inventory/request/settings screens
  api/auth/[...all]/route.ts     Better Auth handler, public staff signup prohibited
  api/catalog/route.ts           public catalog queries
  api/cart/review/route.ts        cart validation and signed review
  api/requests/route.ts          guest POST only; no public request-detail GET
  api/admin/                    authorized product/media/inventory/request/settings adapters
  api/health/route.ts             public generic liveness/readiness, no credentials
src/components/                  accessible shared primitives/layouts
src/styles/                      approved tokens/global styles
src/modules/<domain>/            types, schema/validation, queries/services/components
src/db/{client,schema,transaction}.ts
src/db/schema/{auth,catalog,inventory,requests,content,security}.ts
src/lib/{env,errors,money,http}.ts
scripts/                         owner setup/recovery, test DB, media cleanup, release gates
public/brand/                    production CC crescent mark/wordmark (no session dependency)
drizzle/                         generated/reviewed MySQL migrations
storage/                         private staging + processed assets, ignored by Git
 tests/{unit,integration,e2e}/     isolated synthetic fixtures and real MySQL acceptance
 docs/runbooks/                   developer/deployment/backup/recovery/launch instructions
```

Task owners may split files further without changing contracts. Domain code never imports a UI page; client code never imports server DB/auth/secrets. Services require an `Actor` for privileged operations and append an audit record in the same transaction as the mutation.

Define in Task 1:

- `Role = 'OWNER' | 'CATALOG_MANAGER' | 'REQUEST_MANAGER'`; `Actor = { id: string; roles: Role[] }`.
- `FulfillmentMode`, `PublicationState = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'`, and `RequestStatus` with the exact values above.
- `AppDb`, `AppTx` derived from the actual installed Drizzle/mysql2 schema; `withTransaction<T>(db: AppDb, work: (tx: AppTx) => Promise<T>): Promise<T>`.
- `ServiceError` with code `VALIDATION | FORBIDDEN | NOT_FOUND | CONFLICT | CART_CHANGED | RATE_LIMITED | CONFIGURATION | INTERNAL`; `toApiResult<T>` redacts internal details.
- `Money = { currency: 'INR'; amountMinor: number }`; configurable constants: cart quantity 1..99 and at most50 normalized lines, stored balances 0..1,000,000, price 0..1,000,000,000 minor units, note <=2,000 UTF-8 bytes, image <=10 MiB and <=24,000,000 decoded pixels. These are planning choices, not client tax/shipping rules.
- IDs/keys are opaque, validated and case-sensitive. Store user-provided valid SKUs exactly (ASCII letters/digits/dot/underscore/hyphen, 1..64 characters); reject invalid tokens, do not silently repair them. Generated slugs are lowercase ASCII with unique collision handling; explicit invalid slugs are rejected. MySQL unique key/collation behavior must match these decisions.
- Guarded test helpers (integration files run sequentially; explicit race tests use independent connections, and E2E has a separate `_test` schema): `getTestDb(): Promise<AppDb>` requires a database name ending `_test`; `resetTestDatabase(db): Promise<void>` never touches another schema; `seedActor(db, roles): Promise<Actor>`; `seedPolicy(db, version): Promise<void>` publishes clearly synthetic policy fixtures only in a guarded `_test` schema; `seedCatalog(db, {mode?, quantity?, priceMinor?, status?, sku?}): Promise<{productId: string; variantId: string; slug: string; balanceVersion: number}>`.

All tests below are planned expectations, **not executed results**. Services throw `ServiceError`; routes translate it to the defined safe result/status. A task is complete only after RED is observed, minimal GREEN is executed, focused refactoring passes, and its named acceptance checks pass. Commit only intentional task files; never blindly `git add .`.

## Task 1: Reproducible runtime, schema and real-MySQL test foundation

**Files:** Create `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `vitest.unit.config.ts`, `vitest.integration.config.ts`, `playwright.config.ts`, `drizzle.config.ts`, `.env.example`, `compose.dev.yaml`, `src/lib/{env,errors,money,http}.ts`, `src/app/{layout,page}.tsx` (honest development placeholder), `scripts/auth-schema.config.ts` (generator-only configuration), `src/db/{client,schema,transaction}.ts`, `src/db/schema/*.ts`, `src/modules/shared/types.ts`, `scripts/test-database.ts`, `tests/helpers/{db,fixtures}.ts`, `tests/integration/foundation.test.ts`. Modify `.gitignore`. Later tasks extend these tables only with reviewed migrations.

**Interfaces:** Produces the shared contracts above, `readEnv(source): AppEnv` (DATABASE_URL, AUTH_SECRET, REVIEW_TOKEN_SECRET, APP_URL, MEDIA_ROOT, PRIVATE_STAGING_ROOT; TEST_DATABASE_URL is separate and only read by guarded tests; secrets require at least32 UTF-8 bytes), `appendAudit(tx, {actorId, action, entityType, entityId, metadata?}): Promise<void>` (allowlisted non-PII metadata), `formatInr(amountMinor): string` and `parseInrAmount(text: string): number` (strict decimal INR input, no exponent, negatives or more than two decimal places; no float arithmetic). Config is lazy at runtime so a build does not query a production database or embed secrets.

- [ ] Establish isolated Node 24, verify official archive checksum if downloaded, check Docker daemon/Compose and free loopback dev ports, initialize Git and commit approved docs/ignore rules. Do not install/upgrade a host MySQL/Node service. If Docker is unavailable, stop and request permission for a separately isolated MySQL environment; no substitute DB.
- [ ] Install/pin the candidate dependency set and compatible tooling; add scripts `dev` (loopback), `build`, `lint`, `typecheck`, `test:unit` (Vitest unit config), `test:integration` (isolated MySQL config), `test:e2e` (Playwright), `db:generate`, `db:migrate`, `db:test:prepare`. Test loaders use `.env.test.local` explicitly; development/staging secrets never become fixtures.
- [ ] Write failing `foundation.test.ts`: `rejects_non_test_database`, `rolls_back_all_writes_on_failure`, `rejects_duplicate_sku_and_negative_balance`, `uses_innodb_and_expected_collations`. Assert a thrown transaction leaves zero new rows; a duplicate exact SKU/negative balance is rejected; generated auth tables/migration use MySQL/InnoDB. Write unit env/money tests: missing secret/DB URL fails safely; formatting integer INR works without floats.

```ts
it('rejects_non_test_database', async () => {
  vi.stubEnv('TEST_DATABASE_URL', 'mysql://test.invalid/celestial_charms');
  await expect(getTestDb()).rejects.toMatchObject({ code: 'CONFIGURATION' });
  vi.unstubAllEnvs();
});
```

- [ ] Run `npm run test:integration -- tests/integration/foundation.test.ts`; expected RED from missing schema/contracts. Harness must be operational before interpreting this as RED; an unavailable server is a blocker, not a passing test cycle.
- [ ] Implement schema/contracts/env adapters and reviewed migration. Auth schema derives from the pinned Better Auth generator and app roles are server-owned. Business tables match spec: catalog/media, stock/capacity, request snapshots/events/quotes, content/settings, audit/rate limits. Money uses integer SQL fields mapped without unsafe JavaScript overflow; nullable unknown quote values are explicit.
- [ ] Run `npm run db:test:prepare`, targeted tests, `npm run typecheck`, `npm run lint`; inspect actual engines/charset/collations/constraints. Document pins and resolved CLI commands in `docs/runbooks/development.md`. Commit `chore: establish tested MySQL application foundation` with the exact created/modified files above and `drizzle/`.

## Task 2: Secure staff authentication, provisioning and permissions

**Files:** Create `src/modules/auth/{config,permissions,session,provisioning}.ts`, `src/app/api/auth/[...all]/route.ts`, `src/app/admin/{layout,page}.tsx`, `src/app/admin/login/page.tsx`, `src/app/api/admin/staff/route.ts`, `scripts/{bootstrap-owner,recover-owner}.ts`, `tests/unit/permissions.test.ts`, `tests/integration/auth.test.ts`.

**Interfaces:** Consumes `AppDb`, `Actor`, `appendAudit`; produces `requireActor(headers): Promise<Actor>`, `can(actor: Actor, permission: Permission): boolean`, `assertPermission(actor, permission): void`, `provisionStaff(db, actor, {email, role, password}): Promise<{userId}>` (password from masked operator input, never returned/logged), `reopen` permission reserved for Task 9. OWNER has all permissions; CATALOG_MANAGER has catalog/media/inventory read/write; REQUEST_MANAGER has requests read/write plus catalog/inventory read for availability review. Staff mutations share a stable DB guard-row lock so two concurrent last-owner changes cannot remove all owners. Permission names: `catalog.read/write`, `inventory.read/write`, `requests.read/write`, `settings.read/write`, `staff.write`, `audit.read`.

- [ ] Write RED tests: anonymous admin API =>401; catalog manager cannot read requests/settings or create OWNER; request manager cannot mutate stock; owner can provision; public auth signup cannot create any staff; actual Better Auth/MySQL login-session-logout roundtrip succeeds; stale/revoked session fails; demoting/removing the last owner =>CONFLICT, including two simultaneous owner changes; re-check current actor privileges inside the guarded staff transaction. Assert `can({id:"fixture",roles:["REQUEST_MANAGER"]},'catalog.write')` false and last-owner row unchanged on failure.

```ts
it('request_manager_cannot_write_stock', () => {
  const actor: Actor = { id: 'fixture', roles: ['REQUEST_MANAGER'] };
  expect(can(actor, 'inventory.write')).toBe(false);
  expect(() => assertPermission(actor, 'inventory.write')).toThrow(ServiceError);
});
```

- [ ] Run `npm run test:unit -- tests/unit/permissions.test.ts` and `npm run test:integration -- tests/integration/auth.test.ts`; expect permission/session behavior missing.
- [ ] Configure Better Auth/MySQL sessions and server authorization. Disable public staff registration; UI navigation mirrors permissions but is not the guard. Provisioning/reset uses verified supported auth-library server APIs and hashed-account formats, never invented password hashing or public-signup shortcuts; staff API password input is masked in UI and never returned. Protect mutation origins/session cookies, rate-limit auth persistently, set private/no-store admin responses and noindex metadata. Provision/recovery CLI uses masked terminal input, never password arguments, hardcoded secrets or console logs; verify operator access and audit recovery/revocation.
- [ ] Run focused tests with actual auth DB sessions and `npm run typecheck`. Verify login/logout via a browser fixture; do not request real credentials in chat. Record CLI recovery rehearsal using synthetic staff only.
- [ ] Commit `feat: secure staff authentication and authorization` with Task 2 files and any reviewed auth migrations.

## Task 3: Catalog/category/collection management and product editor

**Files:** Create `src/modules/catalog/{types,validation,service,admin-queries}.ts`, `src/modules/catalog/components/{ProductEditor,TaxonomyEditor}.tsx`, `src/app/admin/products/{page,new/page,[id]/page}.tsx`, `src/app/admin/categories/page.tsx`, `src/app/admin/collections/page.tsx`, `src/app/api/admin/{products,categories,collections}/route.ts`, `src/app/api/admin/products/[id]/route.ts`, `tests/unit/catalog-validation.test.ts`, `tests/integration/catalog-admin.test.ts`.

**Interfaces:** `parseProductInput(value: unknown): ProductInput` validates without silently repairing identifiers. `ProductInput` includes name/slug/description/materials/care/status/categoryIds/collectionIds/mediaIds and variants `{id?,sku,priceMinor:number|null,mode,leadTime:string|null,shippingWeightGrams:number|null}`. Produces `saveProduct(db, actor, input, expectedVersion?): Promise<{id, version}>`, `publishProduct(db, actor, productId, expectedVersion): Promise<void>`, `archiveProduct(...)`, `saveTaxonomy(db, actor, {kind,name,slug,parentId?}, expectedVersion?): Promise<{id}>`. Inventory quantities are edited through Task 5, not arbitrary product updates.

- [ ] RED: create product with two variants/categories and retrieve unchanged data; duplicate exact SKU fails; nullable price accepted only for SOURCED_ON_REQUEST; invalid negative/fractional price, forged role, invalid SKU or category cycle fails; draft/archived not publicly visible; stale expectedVersion =>CONFLICT; archive preserves referenced snapshots.

```ts
it('ready_stock_cannot_have_unknown_price', () => {
  expect(() => parseProductInput({
    name: 'Test candle', slug: 'test-candle', description: 'Test only',
    materials: '', care: '', status: 'DRAFT', categoryIds: [], collectionIds: [], mediaIds: [],
    variants: [{ sku: 'Test-Candle', mode: 'READY_STOCK', priceMinor: null,
                 leadTime: null, shippingWeightGrams: null }],
  })).toThrow(ServiceError);
});
```

- [ ] Run `npm run test:unit -- tests/unit/catalog-validation.test.ts`; `npm run test:integration -- tests/integration/catalog-admin.test.ts`; expect missing validation/services.
- [ ] Implement schema-validated transactional writes with permission/audit guards and optimistic versions. UI permits drafts, preview, publish/archive and editable categories/collections, honest missing-image state and optional variants; do not generate fake images or products. Enforce mode/lead-time and nonnegative nullable shipping fields. Media IDs must belong to processed assets, with full attachment checks completed in Task 4.
- [ ] Re-run focused tests and component validation tests; verify editor keyboard/error summaries and denial by direct API, not only hidden controls.
- [ ] Commit `feat: manage products variants and taxonomy` with the Task 3 files and migrations.

## Task 4: Safe images and persistent media attachment

**Files:** Create `src/modules/media/{types,validation,storage,service,cleanup}.ts`, `src/app/api/admin/media/route.ts`, `src/app/media/[key]/route.ts`, `src/modules/catalog/components/ImageUploader.tsx`, `scripts/cleanup-media.ts`, `tests/integration/media.test.ts`, `tests/unit/media-validation.test.ts`.

**Interfaces:** `Storage` methods `stage(bytes):Promise<{key}>`, `commit(stageKey,key):Promise<void>`, `remove(key):Promise<void>`, `readPublished(key):Promise<Uint8Array|null>`; `uploadImage(db, storage, actor, {bytes,filename,claimedMime}):Promise<{assetId,width,height,url}>`; `attachProductMedia(db,actor,{productId,assetIds,coverAssetId},expectedVersion):Promise<void>`; `cleanupStagedMedia(db,storage,now):Promise<number>`.

- [ ] RED tests upload a real synthetic JPEG/PNG/WebP fixture, strip EXIF on re-encode, persist/reload after process restart; reject SVG/script content, forged MIME, >10 MiB input, >24M pixels and path traversal; unauthorized =>FORBIDDEN. Failed DB attach/storage commit must not leave a publicly served orphan; draft/unprocessed media GET=>404.

```ts
it('svg_content_is_rejected_even_with_png_mime', async () => {
  await expect(uploadImage(db, storage, owner, {
    bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'),
    filename: '../../escape.png', claimedMime: 'image/png',
  })).rejects.toMatchObject({ code: 'VALIDATION' });
});
```
Here `db`, `owner` and `storage` are per-test guarded MySQL/actor fixtures and a `Storage` implementation rooted under the configured scratch directory; fixture setup is part of this task, not an external production dependency.

- [ ] Run `npm run test:unit -- tests/unit/media-validation.test.ts` and `npm run test:integration -- tests/integration/media.test.ts`; expect missing safe pipeline.
- [ ] Validate actual decode with sharp and limits, re-encode to WebP, generate opaque filenames, stage privately and make publication/attachment states explicit. Allow cover/reordering/alt text. Serve only processed assets referenced by published products; cleanup handles recovery after partial failures. Do not delete an asset still referenced elsewhere or historical data. Storage path is persistent/configurable and not a source-code upload directory.
- [ ] Focused GREEN plus browser upload/reorder/invalid-file feedback; verify published image URL cannot traverse or expose originals/metadata. Test fixtures remain labelled and test-only.
- [ ] Commit `feat: safely upload and publish product media` with Task 4 files.

## Task 5: Finite stock/capacity and audited adjustments

**Files:** Create `src/modules/inventory/{types,availability,service}.ts`, `src/app/admin/inventory/page.tsx`, `src/app/api/admin/inventory/route.ts`, `tests/unit/availability.test.ts`, `tests/integration/inventory.test.ts`.

**Interfaces:** `getAvailability(variant: {mode: FulfillmentMode; leadTime: string|null}, balance: {kind:'STOCK'|'CAPACITY';quantity:number}|null):{requestable:boolean;quantity:number|null;label:string}`; `adjustAvailability(db,actor,{variantId,kind:'STOCK'|'CAPACITY',delta,expectedVersion,reason}):Promise<{quantity,version}>`; sorted balance locking helper internal to service.

- [ ] RED tests: READY_STOCK quantity0 unavailable; MADE_TO_ORDER missing/zero capacity unavailable; source mode returns review-required without claiming stock; quantity5/delta-3 yields2; no negative result; wrong balance-kind/mode or missing reason rejected; REQUEST_MANAGER cannot adjust. Run two simultaneous updates at one version: exactly one succeeds and the other CONFLICT, balance/history coherent.

```ts
it('ready_stock_zero_is_not_requestable', () => {
  expect(getAvailability({ mode: 'READY_STOCK', leadTime: null },
                        { kind: 'STOCK', quantity: 0 }).requestable).toBe(false);
});
```

- [ ] Run `npm run test:unit -- tests/unit/availability.test.ts` and `npm run test:integration -- tests/integration/inventory.test.ts` to observe RED.
- [ ] Implement explicit balance rows and transaction-bound `FOR UPDATE`/guarded version updates, bounded deadlock retries and matching audit/adjustment history. Reject changing mode with incompatible balance state unless an explicit reviewed adjustment is supplied. Requests never call this mutator; quantity is not fake payment-confirmation stock.
- [ ] GREEN including MySQL concurrent updates, capacity labels and browser adjustment history. Repeat contention test several times; report actual executions, not a theoretical guarantee.
- [ ] Commit `feat: add safe stock and production-capacity controls` with Task 5 files.

## Task 6: Public catalog and approved responsive storefront

**Files:** Remove the Task 1 development-only `src/app/page.tsx` when introducing the store route-group homepage (avoid duplicate `/` routes). Create `src/modules/catalog/{public-queries,public-types}.ts`, `src/modules/catalog/components/{ProductCard,ProductGallery,FilterPanel}.tsx`, `src/app/(store)/{layout,page,shop/page,categories/[slug]/page,collections/[slug]/page,products/[slug]/page}.tsx`, `src/app/api/catalog/route.ts`, `src/components/{Header,Footer,Button,Field,EmptyState}.tsx`, `src/styles/{tokens,globals}.css`, CSS Modules near components, `public/brand/cc-lunar.svg`, `tests/integration/public-catalog.test.ts`, `tests/e2e/catalog.spec.ts`.

**Interfaces:** `CatalogQuery = {q?,categorySlug?,collectionSlug?,mode?,minPriceMinor?,maxPriceMinor?,availability?,sort:'featured'|'price_asc'|'price_desc'|'newest',page,pageSize}`; `listPublishedProducts(db,query):Promise<{items:PublicProductCard[],total,page}>`; `getPublishedProduct(db,slug):Promise<PublicProduct|null>`. Public serializers include product/media/availability only, never contact/internal audit data.

- [ ] RED tests exclude drafts/archives even by guessed slug; category/collection/query/price/mode/availability filters and stable pagination work; unknown sourced prices do not become zero-price sort entries (place them last); invalid bounds/query lengths fail safely; SQL-like search remains data. Verify public JSON has no admin/contact fields.

```ts
it('public_list_never_returns_drafts', async () => {
  await seedCatalog(db, { status: 'DRAFT', quantity: 5 });
  const result = await listPublishedProducts(db, { sort: 'featured', page: 1, pageSize: 12 });
  expect(result.items).toEqual([]);
  expect(result.total).toBe(0);
});
```

- [ ] Run `npm run test:integration -- tests/integration/public-catalog.test.ts` and initial `npm run test:e2e -- tests/e2e/catalog.spec.ts`; expect missing routes/views.
- [ ] Implement indexed bounded queries and typed public view models. Initial catalog/metadata reads occur dynamically at request time, not during image/build generation; do not enable Cache Components or share private query caches in this slice. Translate approved v3 into reusable components, selected CC crescent asset, catalog-led navigation and realistic empty states. Remove preview control bar, placeholder products and “UPI at checkout” wording from production. Show price-indicative/source-review and made-to-order lead times explicitly. Product pages have safe materials/care text and actual uploaded photos.
- [ ] GREEN, inspect screenshots at390/768/1280 widths; keyboard filters/nav/gallery, focus, reduced motion, no horizontal overflow. A missing image uses a clean labelled placeholder, not sample merchandise. Preserve draft preview files.
- [ ] Commit `feat: render approved Celestial Charms storefront` with Task 6 files.

## Task 7: Persistent cart and signed server review

**Files:** Create `src/modules/cart/{types,validation,browser-store,review,review-token}.ts`, `src/modules/cart/components/{Cart,AddToCart}.tsx`, `src/app/(store)/cart/page.tsx`, `src/app/api/cart/review/route.ts`, `tests/unit/cart.test.ts`, `tests/integration/cart-review.test.ts`.

**Interfaces:** `CartLine={variantId:string;quantity:number}`; `normalizeCart(lines):CartLine[]`; `removeAcknowledgedCartLines(current:CartLine[],submitted:CartLine[]):CartLine[]` removes only entries whose ID+quantity still match the acknowledged snapshot, retaining later user edits; `reviewCart(db,lines):Promise<CartReview>`; `CartReview={lines:ReviewedLine[],merchandiseSubtotalMinor:number|null,priceIndicative:boolean,changes:CartChange[]}`. `ReviewedLine` contains immutable variant/product IDs, SKU/name/quantity/current price/mode/version. `signCartReview(review,visitorId,now):string`; `verifyCartReview(token,visitorId,now):ReviewedLine[]`; review expires after15 minutes. Client does not supply trusted totals.

- [ ] RED tests merge duplicate quantities2+3 into5; reject fractions/negative/combined>99; recover from malformed/obsolete localStorage without crashing; cart remains after reload/error, and edits made while a request is in flight are not erased by acknowledgement. Review catches price/version change, archive/sold-out/missing capacity; sourced price-null =>subtotal-null/indicative; no shipping/tax numeric zero. Signed token alteration, wrong visitor or expiry rejected.

```ts
it('combines_duplicate_lines_before_enforcing_quantity_bound', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  expect(normalizeCart([{variantId:id,quantity:2},{variantId:id,quantity:3}]))
    .toEqual([{variantId:id,quantity:5}]);
  expect(() => normalizeCart([{variantId:id,quantity:99},{variantId:id,quantity:1}]))
    .toThrow(ServiceError);
});
```

- [ ] Run `npm run test:unit -- tests/unit/cart.test.ts` and `npm run test:integration -- tests/integration/cart-review.test.ts` for RED.
- [ ] Implement versioned local cart containing IDs/quantities only; live server review determines display data/prices. Present differences and require explicit acceptance of the reviewed cart. READY_STOCK product action is labelled “Add to cart”; the cart links to the form with “Continue to order request”; the form submits with “Submit order request”. Tokens are server-signed with a dedicated secret and visitor scope, not a stock hold. Display “Shipping and tax pending review” and “An order request does not reserve stock.”
- [ ] GREEN plus real browser add/edit/remove/reload and changed-price flow. Browser errors must not clear cart or imply payment readiness.
- [ ] Commit `feat: add persistent cart with server price review` with Task 7 files.

## Task 8: Private, idempotent guest order requests

**Files:** Create `src/modules/requests/{types,validation,submission,idempotency}.ts`, `src/lib/security/{visitor,origin,rate-limit}.ts`, `src/app/api/requests/route.ts`, `src/app/(store)/request/{page,received/page}.tsx`, `src/modules/requests/components/RequestForm.tsx`, `tests/unit/request-validation.test.ts`, `tests/integration/request-submission.test.ts`, `tests/e2e/request.spec.ts`.

**Interfaces:** `parseRequestInput(value: unknown): SubmitRequestInput` validates the submission shape and configured byte limits. `ContactInput={name,email,phone,stateCode,pinCode,note?}`; `SubmitRequestInput={lines:CartLine[],contact:ContactInput,reviewToken:string,idempotencyKey:string,policyVersion:string}`; `submitRequest(db,visitorId,input):Promise<{reference:string;status:'AWAITING_REVIEW'}>`; `fingerprintSubmission(input):string` canonicalizes semantic line order but does not discard meaningful contact/note changes; `limitAction(db,{scope,keyHash,max,windowSeconds},now):Promise<void>`; mutation origin rejects cross-origin requests. Visitor cookie is signed, HttpOnly/SameSite; contact values are never returned.

- [ ] RED tests transaction creates request+snapshots+initial event or no rows; same visitor/key/input repeated or simultaneous =>one request/same reference; changed fingerprint same key =>CONFLICT; different visitor cannot replay another request. Lost-response retry preserves identity. Changed price/version/availability since token =>CART_CHANGED and no rows. Unauthorized GET/detail lookup exposes no contacts.

```ts
it('replaying_same_submission_returns_one_reference', async () => {
  const item = await seedCatalog(db, { status: 'PUBLISHED', quantity: 5, priceMinor: 12345 });
  await seedPolicy(db, 'test-policy-v1');
  const visitorId = crypto.randomUUID();
  const lines = [{ variantId: item.variantId, quantity: 1 }];
  const review = await reviewCart(db, lines);
  const input: SubmitRequestInput = {
    lines, reviewToken: signCartReview(review, visitorId, Date.now()),
    idempotencyKey: crypto.randomUUID(), policyVersion: 'test-policy-v1',
    contact: {name:'Test buyer',email:'buyer@example.test',phone:'+919876543210',stateCode:'KA',pinCode:'560001'},
  };
  expect(await submitRequest(db, visitorId, input)).toEqual(await submitRequest(db, visitorId, input));
  // Query the guarded test DB: one OrderRequest, one RequestItem, one initial RequestEvent,
  // and the variant's physical quantity is still 5. Also exercise parallel replay separately.
});
```

- [ ] Add validation tests Indian state codes/PIN (six digits), bounded name/email/phone/note and UTF-8 byte limit, empty cart, replayed/expired/tampered review, cross-origin and rate-limit rejection. Limit new request submits to5 per15 minutes per visitor and50 per15 minutes per separately hashed IP scope; do not use only a composite cookie/IP key that cookie rotation bypasses. Replaying an already committed matching key returns its original receipt before new-submit rate/current-price/expiry checks and does not consume a new-submit allowance; no raw IP/contact logs. Hashing/fingerprints must use standard cryptographic libraries, not ad hoc algorithms.
- [ ] Run `npm run test:unit -- tests/unit/request-validation.test.ts`; `npm run test:integration -- tests/integration/request-submission.test.ts`; expect RED from missing service/security.
- [ ] Implement scoped matching-committed-request lookup first (including after token expiry or stock change), followed by atomic unique idempotency claim for a new submission, current variant revalidation, snapshot writes/event and duplicate-conflict recovery. A unique-key loser reads the committed matching fingerprint and returns only original reference; bounded retry handles transaction contention. Use proxy/client IP information only under an explicit trusted-proxy policy; never trust arbitrary forwarding headers. Create the idempotency key once per logical accepted payload and retain that key/review snapshot for network retry; regenerate only for an intentionally new payload. Do not log or permanently store guest form contacts in browser persistence. No stock/capacity writes, paid state, invoice or notification promises. Acknowledge only after commit. Received page uses scoped receipt state/token with reference only, no public ID-based details. Preserve cart on all errors, clear only confirmed submitted lines after acknowledgement.
- [ ] GREEN with MySQL parallel submits/forced rollback, network-retry E2E and privacy assertions. `Promise.all` two requests for current same stock is permitted: neither reserves/confirms a sale.
- [ ] Commit `feat: persist safe guest order requests` with Task 8 files.

## Task 9: Request queue, versioned quotes and controlled transitions

**Files:** Create `src/modules/requests/{admin-queries,review,quotes}.ts`, `src/modules/requests/components/{RequestQueue,RequestReview,QuoteEditor}.tsx`, `src/app/admin/requests/{page,[id]/page}.tsx`, `src/app/api/admin/requests/[id]/{route,transition/route,quote/route}.ts`, `tests/unit/request-transitions.test.ts`, `tests/integration/request-review.test.ts`.

**Interfaces:** `transitionRequest(db,actor,{requestId,expectedVersion,to:RequestStatus,note?}):Promise<{version,status}>`; `reopenRequest(db,owner,{requestId,expectedVersion,reason}):Promise<{version,status:'IN_REVIEW'}>`; `QuoteInput={lines:{requestItemId,unitPriceMinor,quantity}[],shippingMinor:number|null,taxMinor:number|null,taxReviewed:boolean,note?}`; `calculateQuoteTotals(quote: QuoteInput): QuoteTotals`; `saveQuote(db,actor,{requestId,expectedVersion,quote}):Promise<{quoteVersion,requestVersion,totals: QuoteTotals}>`; `QuoteTotals={merchandiseMinor,shippingMinor,taxMinor,knownTotalMinor,finalTotalMinor:number|null,currency:'INR'}`.

- [ ] RED transitions only AWAITING_REVIEW→IN_REVIEW→QUOTED; DECLINED/CANCELLED allowed from active states; terminal reopen requires OWNER+reason/audit; direct paid/fulfilled status rejected. Simultaneous same-version quote/transition: one succeeds, other CONFLICT without overwritten history. Request manager cannot view unrelated private settings; anonymous/guessed ID cannot read contacts.

```ts
it('unknown_shipping_and_tax_never_become_a_final_total', () => {
  const totals = calculateQuoteTotals({
    lines:[{requestItemId:'fixture-item',quantity:2,unitPriceMinor:12345}],
    shippingMinor:null,taxMinor:null,taxReviewed:false,
  });
  expect(totals.merchandiseMinor).toBe(24690);
  expect(totals.shippingMinor).toBeNull();
  expect(totals.taxMinor).toBeNull();
  expect(totals.finalTotalMinor).toBeNull();
});
```

- [ ] Quote tests two units at12345 =>merchandise24690; shipping500/tax1000+reviewed =>final26190; missing shipping or unreviewed tax =>finalTotalMinor null, pending labels. False `taxReviewed` with fabricated numeric tax is rejected. Source price must be explicitly supplied by reviewer; mismatched item IDs/quantities and stale version fail. Historical quotes persist after product price edits.
- [ ] Run `npm run test:unit -- tests/unit/request-transitions.test.ts` and `npm run test:integration -- tests/integration/request-review.test.ts`; observe RED.
- [ ] Implement permissioned private queues with pagination/filter and transactionally versioned quotes/events. Keep quotes advisory, not paid orders/payment links/invoices. UI includes current availability, snapshot prices, pending shipping/tax and explicit conflict refresh; private notes stay private. Last review state does not change stock.
- [ ] GREEN including browser queue/detail/quote transition and stale concurrent edit. Check private API no-store and admin field sanitization.
- [ ] Commit `feat: review requests and preserve quote history` with Task 9 files.

## Task 10: Editable content/settings, honest reports and SEO

**Files:** Create `src/modules/content/{types,validation,service,queries,launch-gates}.ts`, `src/modules/reports/queries.ts`, `src/app/admin/{settings/page,content/page,audit/page}.tsx`, `src/app/(store)/{about/page,contact/page,faq/page,policies/[slug]/page}.tsx`, `src/app/api/admin/{settings,content}/route.ts`, `src/app/{sitemap,robots}.ts`, product `generateMetadata`/JSON-LD helper, `tests/integration/content-reports.test.ts`, `tests/unit/launch-gates.test.ts`.

**Interfaces:** `getPublicSettings(db):Promise<{brandName,contactEmail:string|null,requestMode:true,publishedPolicyVersions:Record<string,string>}>`; `SettingsInput={brandName:string,contactEmail:string|null}`; `saveSettings(db,owner,input: SettingsInput,expectedVersion):Promise<{version}>`; `saveContent(db,owner,{slug,title,markdown,status,policyVersion?},expectedVersion):Promise<{id,version}>`; `getLaunchGates(db):Promise<{ready:boolean;missing:string[]}>`; `getDashboardCounts(db,actor):Promise<{publishedProducts?,lowStock?,lowCapacity?,requestCounts?}>` returns only permission-allowed actual counts.

- [ ] RED missing email hides mail CTA, missing approved policy returns safe unavailable state and blocks public launch readiness, missing shipping/tax stays pending. Product metadata/sitemap excludes drafts/archives/unpublished pages; request/admin routes noindex and never include contact PII; JSON-LD safely escapes hostile strings and does not claim final offers for unknown sourced prices. Sanitized Markdown cannot execute HTML/scripts.

```ts
it('missing_contact_is_not_a_guessed_email', async () => {
  const settings = await getPublicSettings(db);
  expect(settings.contactEmail).toBeNull();
  const gate = await getLaunchGates(db);
  expect(gate.ready).toBe(false);
  expect(gate.missing).toContain('CONTACT_EMAIL');
});
```

- [ ] Reports tests zero products/requests gives real zeros/empty states, not fixture placeholders; CATALOG_MANAGER sees no private request totals/details if not permitted; audit UI excludes raw secrets/contacts. An absent policy acknowledgement version prevents public request submissions unless an explicitly labelled local-development-only policy fixture is configured.
- [ ] Run `npm run test:unit -- tests/unit/launch-gates.test.ts` and `npm run test:integration -- tests/integration/content-reports.test.ts` for RED.
- [ ] Implement editable plain/Markdown content with safe rendering, draft/publish/version controls and owner permissions; no guessed biography/email or silently generated legal policy. Apply contact toggle, dynamic metadata/canonicals, safe published sitemap, robots/noindex and genuine accessible reports/audit pagination. Owner sees missing launch inputs as actionable configuration, not a bogus “ready” badge.
- [ ] GREEN and browser verify missing configuration, settings update and role-appropriate dashboard. Keep automatic email, tax invoice and payment modules absent.
- [ ] Commit `feat: manage content settings and launch readiness` with Task 10 files.

## Task 11: Integrated acceptance, Linux packaging and operational handover

**Files:** Create `tests/e2e/{owner-catalog-request,authorization,accessibility,recovery}.spec.ts`, `tests/integration/operations.test.ts`, `Dockerfile`, `.dockerignore`, `compose.yaml`, `.github/workflows/ci.yml`, `src/app/api/health/route.ts`, `scripts/{backup,restore,launch-check}.ts`, `docs/runbooks/{deployment,backup-restore,owner-recovery,launch-checklist}.md`; modify test/scripts/config as needed without widening scope.

**Interfaces:** `getHealth(db):Promise<{status:'ok'|'degraded'}>` safe HTTP response; `backupTo(outputDir):Promise<{manifestPath}>` backs up DB+media with integrity metadata; `restoreFrom(manifestPath,{targetDatabase,mediaRoot,confirmIsolated:true}):Promise<void>` enforces isolated target, no implicit production overwrite; `launch-check` reports named unresolved gates without publishing/deploying.

- [ ] Write RED integrated journey: synthetic owner login → category/product+image/stock → public browse/cart → guest request → owner review/quote; assert persisted snapshots/private contacts, no stock decrement and no live payment/invoice/email claim. Browser retries retain one request; role/API denials and malformed uploads remain guarded.

```ts
test('request_mode_never_offers_payment', async ({ page }) => {
  const item = await seedCatalog(await getTestDb(), {status:'PUBLISHED',quantity:5,priceMinor:12345});
  await page.goto('/products/' + item.slug);
  await page.getByRole('button', {name:'Add to cart'}).click();
  await page.goto('/cart');
  await expect(page.getByText('Shipping and tax pending review')).toBeVisible();
  await page.getByRole('link', {name:'Continue to order request'}).click();
  await expect(page.getByRole('button', {name:'Submit order request'})).toBeVisible();
  await expect(page.getByRole('button', {name:/pay now|confirm payment/i})).toHaveCount(0);
});
```
The separate full-journey test submits valid fixture details, asserts the acknowledged reference and actual test-DB request, then logs in as the test owner to review that same reference.

- [ ] Add operations RED: app restart preserves DB/media, readiness reports degraded safely if DB unavailable, failed writes recover without partial rows, backup restore into fresh isolated MySQL reproduces row counts and image checksums. Browser accessibility tests at390/768/1280 plus axe; keyboard request form/filter/nav focus, reduced-motion and error announcements. Manual screen-reader/contrast results must be recorded separately from automated checks.
- [ ] Run `npm run test:e2e -- tests/e2e/owner-catalog-request.spec.ts` and `npm run test:integration -- tests/integration/operations.test.ts`; observe the missing operational behavior, not a fabricated pass.
- [ ] Implement non-root packaged web process, MySQL persistent volumes, health checks, environment validation and backup/restore/runbooks. Runtime env secrets are external; dev MySQL binds loopback, production ports/HTTPS/reverse-proxy left to separately authorized deployment. CI uses isolated MySQL and lockfile install, type/lint/test/build gates, dependency+secret scan, uploaded sanitized test artifacts. Do not make CI upload DB/contact backups or secrets.
- [ ] Run full acceptance: `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:integration`, `npm run test:e2e`, `npm run build`, configured dependency/secret scans, container health/restart and isolated backup/restore. Capture actual counts/exit codes/errors and note unresolved launch settings. A scan/network/tool failure is a blocker or documented limitation, never a pass.
- [ ] Commit `chore: verify and package initial store for Linux handover` with Task 11 files; conduct fresh whole-branch review and applicable Superpowers verification-before-completion before reporting the application complete. Deployment/payment activation remain unauthorized.

## Cross-task review and acceptance map

- Spec1–3 identity/scope/UI/routes: Tasks3,6,7,8,10; no deferred feature accidentally advertised.
- Spec4 stack/compatibility/storage/Linux: Tasks1,2,4,11.
- Spec5 finite catalog/stock/capacity: Tasks1,3,5,7,8.
- Spec6 guest flow/idempotency/admin quotes/states: Tasks7–9; pending shipping/tax and no automatic email explicit.
- Spec7 relationships/snapshots/privacy: Tasks1,3,8,9.
- Spec8 security/roles/recovery/env/operations: Tasks1,2,4,8,10,11.
- Spec9 future payments/booking: scope guard only, no speculative implementation.
- Spec10 real test stages: every task has RED/GREEN and Task11 integrated/browser/restore checks.
- Spec11 missing launch settings: Task10 exposes, Task11 documents/blocks publication without inventing values.

Self-review completed against the approved spec: no unassigned current-phase requirement; shared names/types above are the authoritative interfaces; Review Focus items have owners/tests; uncertain vendor versions are a foundation compatibility gate rather than guessed APIs. Basic catalog, auth and request units form one coordinated plan because they share the schema/permissions/public serializers; each task still has an independently testable delivery gate. This review is plan analysis, not execution.

## Execution handoff

This plan is ready for user review, not yet executed. Recommended method: **Subagent-driven**, because the transaction/idempotency, role/upload security and price-review interfaces warrant a fresh task review before dependent work proceeds. Native execution is also available; it uses this plan with one independent final branch review. No estimates, paid subscriptions or live hosting changes are approved by plan review.

## Sources

[1] https://registry.npmjs.org/next/latest
[2] https://registry.npmjs.org/react/latest
[3] https://registry.npmjs.org/react-dom/latest
[4] https://registry.npmjs.org/drizzle-orm/latest
[5] https://registry.npmjs.org/drizzle-kit/latest
[6] https://registry.npmjs.org/mysql2/latest
[7] https://registry.npmjs.org/better-auth/latest
[8] https://registry.npmjs.org/%40better-auth%2Fdrizzle-adapter/latest
[9] https://registry.npmjs.org/zod/latest
[10] https://registry.npmjs.org/vitest/latest
[11] https://registry.npmjs.org/%40playwright%2Ftest/latest
[12] https://registry.npmjs.org/sharp/latest
[13] https://nodejs.org/dist/index.json
[14] https://registry.npmjs.org/auth/latest
