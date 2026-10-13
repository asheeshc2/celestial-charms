# Celestial Charms — initial store and admin design

Date: October 13, 2026
Status: USER APPROVED — proceed to Superpowers implementation planning; plan review/execution-method selection and separate production-deployment approval remain required.

Approval record: following the independently reviewed MySQL amendment, the user explicitly approved the complete first-version design and MySQL stack. No production application code has been started. Design approval authorizes the planning stage, not an unreviewed deployment or future payment/booking activation.

MySQL amendment review: the independent builder read the updated specification and checked the Drizzle/mysql2, Better Auth MySQL adapter and InnoDB locking documentation. No serious compatibility/transaction issues or additional questions blocking initial-store planning were identified. Actual pinned-version compatibility and database behavior still require executed foundation tests; this is not an implementation-test pass.

Previous review outcome (before the MySQL amendment): the independent builder found no additional build-changing questions, serious contradictions or unsafe initial-flow assumptions beyond the explicitly proposed scope/stack calls and named launch gates. This is design review, not implementation, legal or deployment verification. The user has approved the logo/homepage and request-only flow, but has not yet approved this complete written design.

This document consolidates the discovery conversation and supersedes conflicting launch requirements in `docs/discovery/2026-10-10-product-proposal.md`. That older document remains research/history and future-feature reference. This is not an implementation task plan or authorization to deploy.

## 1. Intent, confirmed decisions and approval boundary

Build an English-language mystical product store for an India-based business, primarily serving visitors arriving from reels, shorts and WhatsApp statuses. Ashu will manage inventory through a private administration panel and arrange Linux hosting later.

Confirmed by the user:

- Brand: **Celestial Charms**.
- Logo: **B — Lunar Charm**, CC initials with a crescent moon.
- Homepage layout/colors approved in `docs/design/celestial-charms-visual-v3.html`.
- Product image, quantity, price, description and category management are required.
- Some candles and spell jars are made to order; some crystals/candles are sourced according to requests.
- Sourced products: confirm supplier availability and price before collecting payment.
- Customer pays location-dependent shipping.
- Automatic tax invoices are desired once valid finalized-order and business/tax workflows exist; tax rates and registration status are not supplied.
- No merchant payment gateway currently exists. Add verified UPI payment integration later.
- Until then, browsing/cart culminate in an **order request**, visible in admin and clearly not paid or confirmed.
- Consultations are inactive. Personal email enquiries replace appointment booking.
- Requested damage-return policy includes an unboxing video; final policy wording, evidence process and claim window are not approved.

The user has now explicitly approved the complete first-version scope and MySQL technology design. Create and review the implementation plan next; application scaffolding, dependencies and production code begin only after the plan/execution-method handoff. Production deployment and future payment/booking activation remain separately gated.

## 2. Proposed initial delivery and deferred features

### Initial delivery

1. Responsive storefront, approved branding and reusable accessible components.
2. Editable categories/collections, products/variants and safe image uploads.
3. Product search, category/collection filters, price/availability/fulfillment filters, sorting and pagination.
4. Product detail pages showing accurate price, quantity availability, materials/care warnings and fulfillment expectations.
5. Persistent browser cart with server revalidation before request submission.
6. Guest order-request form, transaction-safe request persistence, duplicate-submission protection and private admin review.
7. Admin authentication, catalog/inventory controls, request management, contact/content settings and basic stock/request reports.
8. SEO metadata, sitemap and policy-page infrastructure; only approved text is published.
9. Automated unit/integration/browser tests, placeholder environment file and documented Linux deployment/backup procedures.

### Deferred until separate activation/approval

Live payment checkout, paid orders and fulfillment tracking, automatic tax invoices, refunds, customer registration/order-history accounts, automated email delivery, discounts/bundles, sales reports and appointment booking. These are not discarded: they are later milestones rather than disguised as working functionality in the initial request-only store. Guest request confirmation is included; it is not account-based order tracking.

Do not build speculative appointment tables/endpoints or a mock gateway into production. Do not advertise UPI checkout, emailed confirmations, free shipping, guarantees, real reviews or paid orders when those facilities/data do not exist.

## 3. Visual system and sitemap

Use the approved v3 preview as the layout reference, not as production HTML to blindly paste. Preserve the original CC crescent direction and original artwork only; no copied franchise or reference-store content.

Preview tokens to retain: forest `#142c25`, deep green `#0e211c`, ivory `#f3eee3`, antique gold `#cbb782`, burgundy `#653240`, body ink `#25342c`, muted text `#62685c`. Preview uses Georgia/serif for editorial headings and Trebuchet MS/Arial for body text; keep this baseline unless a separately approved typography refinement is needed. Reviewed text-token contrast checks are in `docs/design/verification.md`; this is not a complete accessibility certification.

Real uploaded product images replace labelled illustrative product placeholders. Preserve drafts for review, but production empty states must be honest when there are no products. Default branding/copy is editable; do not invent a practitioner biography or testimonials.

Public routes: Home; Shop; Category; Collection; Search; Product; Cart; Submit request; Request received; About; Contact; FAQ; Privacy; Terms; Shipping; Damage/returns policy. About/FAQ/collections and contact information appear only when configured/published. No booking routes or calendar at launch.

Admin routes: Login; Dashboard; Products; Product editor; Categories/collections; Inventory adjustments; Requests; Request detail/history; Content/contact/settings; Audit history. Navigation and route permission checks must match.

Mobile prioritizes direct product links from social content, readable pricing, filter drawers, clear availability and request actions. Keyboard focus, semantic headings, accessible labels/errors, reduced motion and touch-friendly controls are required. Loading, empty, network error, archived-item and request-received states must be designed.

## 4. Proposed architecture and trade-offs

Revised recommendation at the user's request: **Next.js + TypeScript + MySQL (InnoDB)**, with a maintained authentication library and migration-managed relational data. Use a modular monolith with separate catalog, inventory, request, admin/auth, media and settings modules; no microservices or unnecessary Redis dependency.

Propose Better Auth for admin email/password sessions; staff accounts are provisioned deliberately, not through an open public admin signup. Its documentation includes account/session management and email/password authentication.[3] Next.js recommends established authentication libraries and distinguishes authentication from authorization.[1] The application must still enforce permissions and ownership for its own records.

Propose **Drizzle ORM + mysql2** for schema/migrations and database access: Drizzle documents native mysql2 integration.[4] Better Auth documents a Drizzle adapter configured with provider `mysql`.[5] Verify a mutually compatible stable release set, auth schema/migrations and session flows during the approved foundation milestone; do not blindly install an RC because a docs example uses it. Exact versions remain builder-owned. The reviewed Prisma ORM 8 transaction documentation states that this release does not support MySQL.[2] Therefore Prisma is not proposed for this MySQL design; this observation is release-specific, not a claim about every Prisma release. Use parameterized SQL when row locking or constraints are not expressible safely through the chosen ORM.

Use InnoDB for all transactional business tables, utf8mb4 text, explicit uniqueness/collation decisions and UTC date storage/display conversion. Test behavior on the actual selected MySQL server, not SQLite or PostgreSQL substitutes. MySQL documents `SELECT ... FOR UPDATE` locking reads within a transaction, with locks released on commit or rollback.[6] Proposed stock/capacity mutations lock existing balance rows or use guarded atomic updates, acquire multiple resources in consistent order and use bounded retries for deadlocks/lock failures. Request snapshots/events stay in one transaction; unique submission keys and version checks retain their existing semantics. Migration recovery must be validated against MySQL rather than assumed from another database.

Use a storage adapter: development/local private upload staging plus a persistent media directory or S3-compatible storage for deployment. Asset URLs must be portable and migrations/redeployment must not erase images. Only safely processed published product images are publicly accessible; secrets, original unsafe files, audit data and customer/request records are not.

Propose Docker Compose packaging for a portable Linux deployment: web process, MySQL and persistent volumes; add a separate worker when durable notifications/payments require it. This is an application packaging choice, not permission to change this host, deploy, open ports or modify a reverse proxy. Local developer setup can use the available toolchain after approval; exact Linux distribution/server capacity is a later deployment check.

Trade-offs: custom TypeScript stack matches the approved visual identity and tailored request/admin flow, but requires ongoing patching and database/storage operations. Managed commerce may reduce custom maintenance but introduces provider costs and platform constraints; WooCommerce is another option if the operator prefers WordPress/extension maintenance. No budget, launch deadline, platform purchase or paid subscription has been approved. Full-design approval should confirm this revised MySQL custom-stack recommendation before proceeding. The initial storefront/admin/request feature scope and approved visual design are unchanged.

## 5. Catalog and inventory model

Product fields: name, unique slug, SKU/variant identifiers, description, materials/ingredients, care/safety information, INR price in integer minor units, publication state, category/collections, fulfillment mode, lead-time description, images/alt text/order, optional shipping weight/dimensions and configurable tax classification.

Each product has at least one variant; additional variants can hold separate stock/prices. Publication states: draft, published, archived. Fulfillment modes:

- **READY_STOCK:** finite sellable quantity. Zero stock displays sold out and prevents new request submission for that variant.
- **MADE_TO_ORDER:** explicitly configured finite remaining production/order capacity and lead time, separate from physically stocked quantity. Zero/unconfigured capacity means unavailable; never silently imply unlimited stock.
- **SOURCED_ON_REQUEST:** no promise of stock or final price. Listed price, if shown, is explicitly indicative; request requires availability/price review and cannot become a payable order automatically.

Requests alone do not decrement/reserve physical stock or production capacity. Availability is checked at submission and review, but not guaranteed: the UI states **a request does not reserve stock**. This avoids unbounded holds while no payment/finalized-order lifecycle exists. Manual stock/capacity adjustments are transactional, permission-checked and recorded with reasons; customer requests never directly write quantities. Full stock reservations become a separate verified-payment milestone.

Use bounded integers, nonnegative quantity/price/capacity constraints, foreign keys and unique SKU/slug constraints. Archived products remain linked to historical request snapshots; do not hard-delete referenced records. Historical prices/descriptions are snapshots, not mutable joins presented as original requests.

## 6. Request and admin workflow

### Customer

Product/category → choose variant/quantity → cart → submit request details → receive an on-screen acknowledgement with reference and explicit awaiting-review label.

Required request contact: name, email and phone; location: Indian state and PIN code for shipping review. Do not require a full street address until fulfillment needs it. Optional note is about product preferences, not a prompt for sensitive health/spiritual history. No attachments or unboxing-video uploads at this stage. Country scope defaults to domestic India in this design; international shipping requires later approval.

At submission, validate publication, current server price, ready-stock quantity or made-to-order capacity, input bounds and allowed fields. If the product/price/availability changed, return a clear cart update and require acknowledgement before submitting. Sourced requests display that price/availability are not final. Merchandise subtotal may be shown; shipping and tax are explicitly **pending review**, never falsely zero/free or a final payable total.

Accept a scoped unique submission/idempotency token with an input fingerprint. Same token/same input returns the same acknowledgement; changed input with the same token is rejected. Create the request, line-item snapshots and initial status event in one database transaction. Failure must not leave orphan items or false success. Clear submitted cart only after persistence is confirmed; preserve it on network/server errors. No public customer details are returned.

Acknowledgement shows a non-secret reference to the submitter only; it does not permit public request lookup by a sequential id. No public detail/status endpoint is included initially. The page must not claim an email was sent. Automated email is deferred; the owner uses supplied contact information manually outside the application until email delivery is configured separately.

### Admin

View paginated request queue → inspect contact and snapshotted items → check current availability → record notes and optional shipping quote → change review state.

Request states: **AWAITING_REVIEW → IN_REVIEW → QUOTED**, with **DECLINED** or **CANCELLED** from active states. QUOTED is not paid/confirmed. Edits after quotation create a version/history entry. Terminal requests cannot be silently reopened; an explicitly audited owner action is required. Use record version checks to avoid staff overwriting simultaneous changes. No paid/fulfilled toggles exist in request-only mode.

A reviewed quote can include configured line-price adjustments and an explicit location-based shipping amount with notes; totals stay server-calculated and tax-unconfirmed quotes are labelled accordingly. This records the proposed quote in admin, not an automated payment link or customer tax invoice. Conversion into finalized order/payment is deferred.

Product administration: upload/reorder photos; create/edit products/variants and categories; enter price/quantity/capacity/lead time; preview; publish/archive; record stock adjustments. Validate uploads by actual decodable format and bounded size, safely re-encode supported raster images, reject SVG/executable uploads, generate safe filenames, and clean orphaned staged assets after failures. Initial defaults and upload limits are builder-owned configurable choices.

Owner controls staff provisioning/settings. Proposed roles: OWNER (all administration), CATALOG_MANAGER (catalog/media/inventory), REQUEST_MANAGER (request/customer-contact review), with least privilege enforced on each action. All privileged mutations leave an audit event.

Dashboard reports actual product/request totals and low stock/capacity. No fabricated sales revenue or payment charts.

## 7. Relational schema boundaries

- Library-managed User, Account, Session, Verification plus server-owned Role/UserRole permissions.
- Product; ProductVariant; Category; ProductCategory; Collection; ProductCollection; MediaAsset; ProductMedia.
- InventoryBalance/CapacityBalance; InventoryAdjustment (reason, actor, before/after or delta, timestamp, optimistic version).
- OrderRequest (reference, idempotency key/fingerprint, contact/location, state, version, timestamps, policy acknowledgement version); RequestItem (product/variant reference plus names/SKU/price/quantity/fulfillment snapshots); RequestEvent (actor, transition, private notes); RequestQuote/QuoteItem (versioned values, shipping/tax-known flags, review notes).
- ContentPage; BusinessSetting; AuditEvent; database-backed RateLimitRecord or equivalent durable limiter selected during planning.

Request contact records are private. Money stores currency and integer minor units. Missing shipping/tax values are nullable/explicit pending states, not zero. Nullable lead times/prices must produce honest sourced-item displays. Request reference uniqueness is independent from access control.

No payment/booking schemas are needed in this initial slice. Future Order and Payment reference retained request snapshots explicitly. Preserve interfaces/module boundaries for later additions rather than building fake integration endpoints.

## 8. Security and operational design

Server-side authorization on every admin/API/media mutation; no trust in hidden buttons, client-supplied roles or public signup role selection. Secure sessions, request origin/CSRF controls appropriate to transport, validation, output escaping/content sanitization, database-backed rate limits and generic login errors. Enforce safe field limits and avoid request contacts/secrets in logs. Admin pages/private endpoints must not be publicly cached or indexed.

Protect uploads and restrict public data serializers. Log administrative actions without dumping sensitive content. Bootstrap the first owner through a controlled non-public setup flow after approval; no hardcoded admin password and no credentials requested in chat. A documented recovery mechanism is required before deployment even if automated reset email is unavailable.

Placeholder `.env.example`, environment validation, separate development/staging/production settings and no committed secrets/customer exports. Existing `.gitignore` already excludes `.superpowers/` and local environment secrets. App assets must not depend on preview session tokens. Publish original brand assets from a production asset path after approval.

Proposed operations: HTTPS at deployment, persistent database/media storage, backups of both, tested restoration, migration rehearsal, health/readiness checks and admin-visible exceptions. Define production retention and monitoring/alert owner before public launch. Tax/business identity, damage-policy wording, privacy/terms, real photos and contact email are publication gates, not reasons to fabricate configuration during local development. If the personal enquiry email is absent, hide the mail link and flag missing contact configuration to admin; do not send to a guessed address.

## 9. Future verified commerce and booking

When the merchant account is available: select/verify provider suitability, configure server secrets, create provider orders from server totals, verify signed callbacks and raw-body webhooks, match expected payment/order/amount/currency/captured status, process duplicates and ordering idempotently, reserve/consume/release stock transactionally and reconcile late payments safely. No browser-only success proof, card storage or manual screenshot-as-proof flow. Activation requires sandbox tests and explicit production approval.

Automatic invoice issuance follows the approved finalized-order lifecycle and verified business/tax configuration. Numbering, issue point, tax category/rates and correction/refund documents require confirmed requirements; do not hardcode them now. Shipping/tracking/refund modules, customer accounts and other complete-commerce requirements are added with that milestone rather than implied by order requests.

Appointments require fresh discovery once consultations activate: services/durations/practitioners, availability/blocks, timezone/buffers, transaction-safe conflicts, paid/free/deposit/manual-approval rules, rescheduling/cancellation and notifications. No customer consultation data is collected publicly now. If booking is later approved, the proposed MySQL conflict guard is a stable practitioner/resource row locked inside a transaction before querying overlaps and writing a hold, booking or block; all competing mutations must follow the same lock protocol, with indexed interval queries and concurrency tests. Do not carry PostgreSQL-specific range/exclusion assumptions from the historical proposal into MySQL. That future design still requires separate review.

## 10. Milestones and acceptance strategy

After approval invoke **superpowers:writing-plans** first, then use applicable TDD, review and verification skills in small stages.

1. Foundation: agreed stack/version compatibility, Git initialization if approved, schema/migrations, secure admin provisioning, environment checks and tests.
2. Catalog/admin: safe image management, categories/variants, quantities/capacity, publication and audited adjustments; real database persistence and direct-API authorization tests.
3. Storefront: approved CC crescent/visual tokens, browse/search/filter/detail/cart and accessible responsive states; no pretend catalog data.
4. Request workflow: validated guest submissions, idempotency, snapshots, admin review/quotes/state transitions and reports.
5. Hardening/handover: full local/staging tests, production build, secrets/dependency checks, Linux packaging/runbook and restore rehearsal; no production deployment without separate authorization.
6. Later: payment/full-commerce activation, then booking only when requested.

Executed verification currently covers the visual prototype only; no application tests exist yet. For implementation execute:

- Unit/component tests: validation, money/currency formatting, cart quantities, catalog filters, capacity rules, request transitions and quote calculation.
- MySQL/InnoDB integration: constraints, rollback, idempotency races, concurrent manual stock/capacity adjustment and request-version conflicts. Since requests do not reserve stock, simultaneous requests may be accepted for the same currently available item; neither becomes a confirmed sale.
- Authorization/security: unauthenticated/direct API writes, each role, guessed ids, unsafe uploads, private-data serialization, content injection and rate-limiter behavior.
- Browser journeys: admin login → upload/publish product → browse/cart → submit guest request → private admin review; price/stock changes, offline retry, duplicate submission, invalid input, missing configuration and empty catalog.
- Desktop/mobile, keyboard, focus/error announcements, measured contrast and screen-reader spot checks; automated accessibility plus manual review.
- Ops: production build, migrations, restart persistence for images/data, backup/restore and appropriate failure recovery.

Report actual commands/results; acceptance is not satisfied by mocks alone. Do not claim full accessibility, live payment readiness or deployment success from a static preview.

## 11. Calls made by the architect and remaining launch configuration

Proposed calls for approval: custom Next.js/TypeScript/MySQL (user-requested database change); Better Auth with the MySQL Drizzle adapter; Drizzle/mysql2 proposed and stable version compatibility settled during planning; guest initial requests; no customer signup yet; request-only flow does not reserve stock; finite made-to-order capacity; manual admin quotes; domestic India initial scope; email automation/promotions/bundles/full commerce deferred; least-privilege staff roles; portable Linux packaging.

Missing client inputs: build budget/deadline/catalog size, real imagery/content/contact email, shipping coverage/rates/courier/origin, business/invoice/tax identity and settings, policy wording/evidence handling, domain/server details and merchant account. These can remain explicit development placeholders, but applicable configuration/publication/payment gates must be satisfied before going live. No estimate or recurring expense has been agreed.

This design is user-approved. Product implementation begins after implementation-plan review and execution-method selection; production deployment is not authorized by this approval.

## Sources

[1] https://nextjs.org/docs/app/guides/authentication
[2] https://www.prisma.io/docs/orm/fundamentals/transactions
[3] https://better-auth.com/docs/introduction
[4] https://orm.drizzle.team/docs/get-started-mysql
[5] https://www.better-auth.com/docs/adapters/drizzle
[6] https://dev.mysql.com/doc/refman/8.4/en/innodb-locking-reads.html
