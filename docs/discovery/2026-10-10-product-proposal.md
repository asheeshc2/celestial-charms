# Premium botanical commerce and booking — provisional proposal

Date: October 10, 2026
Status: DISCOVERY DRAFT — NOT APPROVED FOR IMPLEMENTATION.

This is the first-deliverable proposal, not an implementation plan or finalized Superpowers design. Business answers and explicit design approval are required before scaffolding, dependency installation or product code. No application has been created, no tests have been run, and no delivery dates or budgets have been agreed.

## 1. Inspection and reference study

The directory `/home/n8nuser/witch_craft-shopping-site` was empty when inspected. It is not a Git repository. No AGENTS.md, CLAUDE.md or GEMINI.md was found in the directory or its ancestors. There is no existing stack, documentation, application, database or test suite to preserve. This document is the only project addition so far.

Witch Way Out provides useful product-type navigation for crystals, jewellery, oils, altarware, candles and herbs, alongside intention collections, bundles and service entry points.[1] Its desktop presentation was inspected in a browser: dark storefront, atmospheric photography and a broad multi-row menu. Our proposal borrows the idea of product-type plus intention discovery, not its branding, imagery, text or layout.

Apoorva's storefront includes jewellery, crystals, oils, books, ebooks, intention collections and service navigation.[2] Its service collection mixes physical ritual goods with personalized reports and audio offerings.[3] Its desktop header was inspected in a browser and is highly category-dense. Our proposal uses a shorter primary navigation and distinguishes scheduled consultations from asynchronous services and physical products. A collection labeled services is not evidence of a transaction-safe calendar booking system.

The supplied `reikcrystalproducts.com` failed DNS resolution in the browser. Direct extraction also failed, and exact-domain search returned no results. No findings are claimed for this reference; request a working address or screenshots. No reference checkout was submitted and no transaction or backend was tested.

## 2. Confirmed discovery answers and revised launch boundary

The following user answers supersede conflicting earlier proposals in this document:

- Brand: **Celestial Charms** (exact spelling supplied by user). User authorizes creating an original logo using the initials of both words: **CC**. User selected **B — Lunar Charm**, the CC initials with a crescent moon, from the visual preview. Apply B to the storefront identity; the monogram SVG is in `docs/design/celestial-charms-cc-b-draft.svg`. Selection approves the logo direction only; final small-size and wordmark refinement and overall homepage/full-design approval are separate. Preserve readability in a small favicon and avoid copied reference/franchise artwork. Draft logo/visual approval is separate from permission to implement the storefront.
- Audience: viewers arriving from reels, shorts, WhatsApp status and other online content. Proposed response: a mobile-first social-to-product shopping journey; this is a design recommendation, not a claim about measured traffic.
- Desired feeling: mystical witchcraft, voodoo, spells and crystals, inspired by the supplied Witch Way Out reference and a Harry Potter-like atmosphere. Proposed response: original wizarding/apothecary-inspired art, not copied franchise imagery, branding or characters. User has approved the homepage colors and overall layout shown in visual preview v3, with the selected B — Lunar Charm logo. This is visual approval only; it does not resolve remaining gateway, tax, shipping or full-design implementation decisions.
- Website interactions: English only. Personal communication with the client may use Hindi and English.
- Business: India-based. INR is the proposed store currency; shipping destinations and coverage still need confirmation.
- Fulfillment: some candles and spell jars are made to order; some candles and crystals are procured from sellers according to customer requirements. User has approved confirming supplier availability and final price before sending a payment/checkout link for sourced items. User will maintain product inventory and requires a protected product-management panel. Ordinary stocked products follow direct checkout; sourced-request items remain a distinct confirmation flow rather than being falsely marked in stock. Made-to-order products use their own capacity/lead-time configuration rather than unlimited artificial stock.
- Required product administration: upload product images, enter available quantity, price and description, and assign the product to a category. Recommended accompanying fields: product name, SKU, fulfillment type, optional variants, shipping weight/dimensions and production/dispatch lead time. Recommended actions: create/edit categories; draft/preview/publish/archive products; choose/reorder a cover image; edit price/quantity; see low-stock/out-of-stock states. Additional recommended fields/actions remain proposals pending full-design approval.
- Proposed inventory behavior: stock is reserved during checkout and deducted exactly once on verified order finalization. Manual stock adjustments are recorded with a reason/history. Zero-stock ready-stock products show sold out; made-to-order or sourced items must not bypass finite-stock safeguards. Product and upload permissions are enforced on the server; uploads need validated type/size and safe storage. Historic order item details remain unchanged when the product is edited. Product-management acceptance tests cover authorized upload and editing, category assignment, publishing, invalid data, unauthorized writes and concurrent stock changes. Approval of the sourcing recommendation and requested panel is not approval of the complete design or authorization to implement yet.
- Shipping: charged to the customer according to location. Courier, origin address, zone/pincode coverage, weight rules and fee calculation method remain unconfirmed.
- Payments: UPI required eventually. User confirms there is currently no merchant payment-gateway account and will add a gateway later. Do not request credentials or make gateway onboarding a prerequisite for catalog/admin development. User-approved pre-gateway mode: product browsing and cart work; customer can submit an order enquiry/request for review, clearly labelled not a paid or confirmed purchase; payment checkout is disabled and no UPI-success simulation, receipt-as-proof flow, COD or manual-payment workflow is assumed. Requests do not consume stock indefinitely or generate a paid-order/tax-invoice confirmation. If request submission is approved, persistence, admin review, safe contact handling and controlled stock reservation rules belong in the final design. Future payment adapter will support provider-hosted UPI checkout, server verification and idempotent webhooks after provider/account setup, sandbox testing and explicit activation. Live order payment/invoice issuance remains gated on completed business/tax/payment configuration.
- Invoices: automatically generated tax invoices requested. Registration, invoice identity, tax classifications/rates and issuance rules remain unconfirmed; no rate or compliance status is assumed.
- Returns: client-requested policy accepts damaged products with a package-unboxing video. Record this as requested business policy, not approved legal wording; final published terms require review. Claim deadline, evidence handling, replacement/refund choice and reverse-shipping responsibility remain unconfirmed.
- Consultations: not active now. Launch contact is email to the practitioner's personal address, which has not been supplied. Recommendation: a clear email contact link initially, with no public calendar, booking checkout, consultation pricing or intake database at launch. No inbox access or email sending is authorized by this answer.

### Scope impact

Launch focuses on commerce, custom/sourced fulfillment, location-based shipping, verified UPI payments, invoice generation and email enquiries. Booking schema, workflows, tests and roadmap sections elsewhere in this draft are FUTURE-PHASE reference only, not launch commitments. Do not implement dormant booking infrastructure before a separate approved requirement. Replace the homepage consultation CTA with an email/contact CTA. Budget, stack, brand identity, catalog size, hosting and production policies remain undecided. No implementation approval has been given.

### Database amendment

User requests MySQL instead of PostgreSQL. The current consolidated specification supersedes the earlier PostgreSQL proposal: Next.js/TypeScript with MySQL/InnoDB, proposed Drizzle/mysql2 and Better Auth MySQL adapter. No database has been created or migrated. Historical PostgreSQL schema/booking notes below are not instructions for current implementation. Full amended-design approval remains pending.

### Hosting responsibility

User will handle website hosting on a Linux server and will arrange hosting at a later stage. Hosting-provider selection is intentionally deferred and must not block design discovery. Provider, distribution, runtime/database/storage capabilities and server sizing remain unconfirmed. Proposed approach: a portable application with documented Linux deployment requirements, with exact hosting/deployment validation during launch preparation. This does not establish a hosting budget, approve the proposed stack, or authorize deployment. Do not change this machine's services, reverse proxy or production configuration on the basis of this answer.

### Remaining business decisions

Please answer these grouped discovery questions; unknown answers may stay explicitly open:

1. **Brand and customers:** What is the client's brand name, who is the primary customer, and what should they feel when they visit? Which logo, product photography, practitioner biography and written content already exist? What launch languages are needed?
2. **Market and catalog:** Where is the business based, where will it ship, and how large is the launch catalog including variants and one-of-a-kind crystals? Are digital downloads or made-to-order products launch requirements? Who confirms tax registration, classifications, invoice details and return rules?
3. **Services and policies:** What services launch, with what prices, durations, delivery modes and practitioners? Are sessions live or asynchronous? Can customers choose the practitioner, and do rooms or other shared resources also need reserving? What are weekly availability, time zone, lead/buffer times, cancellation, refund and rescheduling rules? If deposits are used, how and when is the balance collected? If staff approval is required, does it happen before payment or after, and how long should the slot remain held? What intake details, attachments or private notes are needed, who can access them and for how long? Are external calendars already used?
4. **Operations and payments:** Is there an approved gateway or existing merchant account, a courier partner, cash-on-delivery requirement and email provider? Who manages stock, fulfillment and appointments, and what permissions should each staff member have?
5. **Launch priorities, budget and technology:** Which proposed features are mandatory at launch and which may follow later? What are the build budget, recurring hosting budget and desired launch date? Is there an existing domain/hosting account, a preferred stack, and a named person responsible for maintenance after handover?

### Independent builder review

A fresh reviewer read the draft and identified no serious internal contradictions. The review found five additional decisions affecting planning: launch priorities, deposit-balance collection, manual approval/payment sequencing, shared appointment resources/practitioner assignment, and intake/access/retention requirements. These are now included above. Their answers are still pending; the review does not make this an approved or implementation-ready design.

## 3. Product requirements document

### Intent and success

Create a trustworthy premium store where customers can buy ritual materials and book the practitioner without manually negotiating every purchase or appointment. Brand positioning must be respectful and avoid fear-based selling or promises of guaranteed health, relationship or financial outcomes.

Primary users: product shoppers, consultation clients, the practitioner, fulfillment staff and the business owner. Roles are permissions, not merely different navigation menus.

Proposed success measures, with targets to be agreed: checkout and booking completion, payment reconciliation exceptions, fulfillment turnaround, administrative effort and repeat purchases. Safety acceptance: no double-confirmed overlapping appointments, no negative sellable inventory, no duplicate payment fulfillment, no unauthorized access to customer records.

### Proposed launch scope

- Configurable categories and collections; search; price, material, intention and stock filters; sorting and pagination.
- Product pages with images, accurate materials/ingredients, care and usage warnings, variants, price, availability, delivery expectations and related items.
- Persistent cart; server-calculated pricing; checkout; supported gateway; transactional reservations; customer accounts and order history.
- Discounts and simple bundles; shipping zones/rates; shipment records and tracking links; cancellation and refund administration.
- Ready-stock, made-to-order and sourced-on-request product handling, with clear lead times and availability. Procurement confirmation/payment sequencing still requires discovery.
- Location-based customer-paid shipping, automatic invoice generation from approved business/tax settings, verified UPI checkout, and an email enquiry contact.
- Appointment booking, deposits, service calendars, reminders and self-service appointment changes are deferred; their sections below are future reference only.
- Admin catalog, stock/custom fulfillment, orders, customers, promotions, content, notification settings and basic reports. Appointment/schedule administration is deferred.
- SEO product/category/service pages, canonical URLs, sitemap, accurate structured data, metadata and editable policy pages.

Proposed exclusions, pending approval: marketplace/multi-vendor features, subscriptions, loyalty schemes, group-session capacity, complex warehouse routing, mixed product-and-appointment checkout and external-calendar two-way synchronization. Digital delivery and asynchronous custom reports are discovery decisions, not silently included. Future catalog additions should use editable records rather than code changes.

India-based operation is confirmed. INR, one inventory location and guest checkout remain proposed defaults; service/practitioner assumptions are deferred. Tax and shipping settings will be configurable; no tax rate or registration status is assumed. Business-approved invoice details, classifications and reviewed policies are required before launch.

## 4. Sitemap and customer journeys

### Public

Home; Shop; Category; Collection/Intention; Search; Product; Cart; Checkout; Order confirmation; Services; Service detail; Book appointment; Booking confirmation; About the practitioner; Journal; Article; Contact/FAQ; Privacy; Terms; Shipping; Returns/refunds; Booking/cancellation policy.

### Customer

Sign in/recovery; Profile and addresses; Orders/order detail/tracking; Appointments/appointment detail; Cancel or reschedule.

### Staff

Dashboard; Products/categories/collections; Inventory; Orders/shipping/refunds; Services; Calendar/availability; Customers; Discounts/bundles; Content; Notifications; Reports; Staff/permissions; Settings/audit history.

### Journeys

- Product shopper: category or intention → filter → product/variant → cart → address and shipping → reviewed total → gateway → verified order → delivery updates.
- Consultation client: service expectations/pricing → timezone/calendar → valid slot → contact/minimal intake → policy acknowledgement → deposit/payment if required → verified confirmation → reminder → attendance or permitted cancellation/reschedule.
- Returning client: authenticated dashboard → previous order or appointment → reorder/book again.
- Administrator: role-appropriate dashboard → exception or task → action with confirmation → auditable state change → notification.

Separate product and booking checkouts are the proposed launch default. They share identity and payment infrastructure but avoid unclear shipping and appointment cancellation interactions.

## 5. UI/UX design direction

Working direction: **Botanical Sanctuary** — an editorial apothecary, not a Halloween shop.

Proposed color tokens: forest `#18382D`, ivory `#F6F1E7`, burgundy `#672A3C`, antique gold `#B29A62`. These are candidate tokens; contrast and combinations must be measured before approval. Use ivory for readable surfaces, forest for navigation/primary actions, burgundy for occasional accents and gold for restrained ornament, not small body text.

Proposed typography: an editorial serif heading family such as Cormorant Garamond and a readable sans-serif body such as Source Sans 3; licensing and asset delivery will be checked during planning. Original or licensed photography: crystals, dried botanical materials, candle wax, linen and wood. Fine botanical linework and soft texture only where they do not obscure content.

Home structure: compact navigation → restrained atmospheric hero with Shop / Email your enquiry actions → categories → curated products → practitioner/services → educational content → consented testimonials → footer. Product detail: clear image gallery, variant selection, price/stock and purchase action, followed by materials, care, delivery and related products. Booking: service → date/time → details → payment → confirmation, with timezone and cancellation terms visible.

Components: shared spacing/type/button tokens; image-consistent cards; explicit stock badges; calm hover states; no required interaction dependent on hover. Mobile filters in an accessible drawer, readable totals and compact booking calendar with a list alternative. Error, empty, loading, sold-out, payment-pending and unavailable-slot states belong in the designs.

Accessibility target: WCAG 2.2 AA verification, including keyboard operation, meaningful focus, screen-reader labels, error summaries, reduced-motion preference, contrast and manual calendar testing. This is an intended target, not a current compliance claim. Optional next discovery step: browser-based visual mockups, only with the user's agreement.

## 6. Architecture and trade-offs

These are proposals, not stack decisions.

### Recommended if custom ownership and booking rules justify the budget

A TypeScript modular monolith: Next.js storefront and protected admin/server endpoints; PostgreSQL as the source of truth; a maintained ORM with SQL migrations for constraints; Better Auth as the proposed authentication library; object storage for images; a separate background worker consuming a durable PostgreSQL-backed outbox; a transactional email provider; Razorpay as a candidate if Indian merchant eligibility and business acceptance are confirmed.

Next.js documentation distinguishes authentication, session management and authorization and recommends established authentication solutions.[4] Better Auth documents a framework-independent TypeScript authentication library; it is a candidate, not yet integrated or security-audited for this project.[8] PostgreSQL supports range exclusion constraints for non-overlapping reservations, making it a proposed database-level appointment guard.[5]

Deploy the web process, worker and managed database with separate staging and production environments. Prefer managed database/backups and object storage over self-hosting everything. A host must support an actual worker; request handlers alone are not a reminder scheduler. Exact library versions, ORM, hosting vendor and email provider are builder choices evaluated during approved planning against current compatibility and budget.

Pros: coherent shared product/booking model, explicit transaction guarantees, full visual control. Cons: custom admin/business logic, ongoing security maintenance, support and infrastructure costs.

### Alternatives to evaluate before approval

- Managed commerce plus a booking platform: prefer when launch speed and low internal maintenance dominate; assess subscription costs, design limits, split administration, exportability and whether required booking guarantees are actually supported.
- WooCommerce plus a vetted booking extension: evaluate for a WordPress-capable operator and budget-conscious launch; assess extension licensing, patching, performance, conflicts and database-backed booking behavior.

These are planning trade-offs, not a claim that any specific platform/extension already satisfies the requirements. Merchant approval and provider restrictions must be checked for the actual catalog and services before committing to the gateway.

## 7. Proposed relational schema

All relationships use foreign keys. Money uses integer minor units plus currency; totals are calculated on the server. Customer-visible purchase details and policy versions are snapshotted so future edits do not alter historical purchases.

| Domain | Proposed records and key fields |
|---|---|
| Identity | User; library-managed Session/Account/Verification; Role; UserRole; CustomerProfile; Address |
| Catalog | Product (slug, type, publication, descriptions); Variant (unique SKU, attributes, price, tax category); Media (ownership/alt/order); Category(parent); ProductCategory; Collection; ProductCollection; Tag |
| Stock | InventoryItem(variant, location, on_hand, reserved); InventoryReservation(quantity, expiry, state); InventoryMovement(reference, delta, reason) |
| Cart/promotions | Cart; CartItem; Discount(validity, rule, limit); DiscountRedemption; Bundle; BundleComponent |
| Commerce | Order(customer or guest, currency, totals, statuses, address/policy snapshots); OrderItem(SKU/price/tax snapshots); Shipment(carrier, tracking, status); ReturnRequest |
| Payments | PaymentAttempt(provider_order_id, target, expected amount/currency, status); Payment(provider_payment_id unique); Refund(provider_refund_id unique); WebhookEvent(provider/event_id unique, state, retries) |
| Services | Service(duration, price, deposit rule, lead/buffer/window, mode); Practitioner(timezone); ServicePractitioner |
| Scheduling | AvailabilityRule(local weekday/hours); AvailabilityException(local dates, overrides/closures); ResourceOccupancy(practitioner, buffered timestamptz range, active flag, expiry, booking/block reference) |
| Booking | Booking(customer/contact, service/practitioner, UTC start/end, timezone, price/policy snapshot, operational status); private BookingIntake; BookingEvent(change history) |
| Operations | ContentPage; NotificationTemplate; NotificationPreference; NotificationJob; OutboxEvent; AuditEvent; versioned ShippingRule/TaxRule/BusinessSetting |

PaymentAttempt references exactly one Order OR Booking through nullable foreign keys with a CHECK constraint, not an unenforced generic target id. Payment status is independent from order fulfillment and appointment status. Booking operational states: pending, confirmed, cancelled, completed; expose refund state separately and a refunded display label when applicable.

Inventory reservation changes use atomic conditional updates/row locks and checked nonnegative available quantities. Bundle components are reserved atomically. ResourceOccupancy is the single conflict source for appointment holds, confirmed bookings and admin blocks; an exclusion constraint covers each practitioner's active buffered interval.[5] Ranges are half-open, allowing truly adjacent appointments when their configured buffers permit. Expired holds must be explicitly deactivated inside serialized resource operations and by a worker; a time-dependent index predicate is not the expiration strategy. Multi-practitioner/resource capacity needs discovery and a revised model if required.

## 8. Transaction and booking workflows

### Store checkout

1. Accept product identifiers and quantities, not trusted browser totals. Validate variants, stock, discounts, addresses, shipping and configured tax rules on the server.
2. In a transaction, create an idempotent checkout/order with price snapshots, stock reservations and promotion reservations. Commit before making gateway network calls.
3. Create a provider order using the internal expected amount/currency, with retry-safe attempt tracking and reconciliation; preserve or release reservations through explicit states if the call fails.
4. Collect payment through provider-hosted checkout; never store card data. Browser success remains pending verification.
5. Verify provider-supported signatures and server-side payment details, matching provider order, amount, currency, capture/final-success state and intended local target. Razorpay's integration documentation describes server-side signature verification and payment-status checking.[6]
6. Verify webhooks using the raw request body and webhook secret; store an event's unique identity and process idempotently. Razorpay documents raw-body signature validation, duplicate events and event ordering concerns.[7]
7. Atomically finalize once: confirmed payment, inventory movement/reservation consumption, promotion usage, order state and outbox notification. Duplicate/reordered callbacks must not repeat fulfillment.
8. Failed/abandoned sessions release reservations. A late captured payment after expiry must not oversell: attempt safe re-reservation, otherwise move into a visible reconciliation/refund queue.
9. Staff fulfill and add carrier tracking; refund/payment state changes are verified with the provider, recorded and notified. Restocking follows the approved returns policy, not automatic assumptions.

### Booking

1. Show service-specific availability from local weekly rules, exceptions, lead/window/buffers and active resource occupancy, converting displayed times to the selected IANA timezone. Public responses contain availability only, never client details.
2. Revalidate and transactionally claim occupancy before showing payment; simultaneous contenders produce one successful hold and a friendly conflict response for the others.
3. Free service confirms after server-side validation unless manual approval is enabled. Paid/deposit booking stays pending until verified payment; a paid deposit does not mean the full balance is paid.
4. A verified payment confirms only if the hold still owns the interval or the interval can safely be re-acquired. Otherwise reconcile/refund; never displace an existing client.
5. Confirmation and reminders go through the durable outbox. Reminders include booking version/state checks so cancelled or rescheduled appointments do not receive stale messages.
6. Cancellation validates ownership and the snapshotted policy, releases occupancy transactionally and starts the policy-appropriate provider refund. Refunded status follows provider verification.
7. Reschedule atomically acquires the new interval and changes the booking before releasing the old interval; a conflict leaves the old appointment intact. Re-lock affected resources consistently to avoid deadlocks.
8. Staff complete sessions or make authorized overrides, with audit entries. Changes to availability must surface existing appointment conflicts rather than silently cancelling them.

## 9. Implementation roadmap and milestone gates

No dates are committed until business discovery, catalog size and resource availability are known.

| Stage | Deliverable | Exit gate |
|---|---|---|
| Discovery (now) | Answers, scope, policies, stack trade-offs, reviewed written design | Explicit user approval of the complete design |
| Planning | Superpowers writing-plans; small tasks, risk spikes if approved, test/acceptance mapping | Reviewed implementation plan |
| Foundation/design | Git initialization if approved, environment example, CI, schema/migrations, authentication/roles, approved responsive components | Migration and authorization tests; visual approval |
| Catalog/content | Products, variants, stock admin, categories, collections, search, SEO and policies | Catalog/search/accessibility checks |
| Commerce | Cart, shipping/tax configuration, discounts/bundles, sandbox checkout, payment/refunds, orders/tracking | Concurrency, replay and payment failure tests |
| Booking — future phase, excluded from launch | Separate discovery and approval before availability/blocks, holds/calendar, deposits, cancellation/rescheduling or admin calendar | Future booking tests only after approval |
| Operational completion | Staff permissions, reports, customer account workflows and content/notification administration | End-to-end staff/customer acceptance |
| Launch hardening | Performance, accessibility, security checks, approved content/policies, backups/restore, live provider readiness | Staging acceptance and explicit production approval |
| Handover | Operator guide, deployment/runbooks, monitoring, ownership and maintenance arrangement | Client walkthrough and agreed support |

After design approval, invoke Superpowers writing-plans first. During implementation use applicable TDD, small reviewable stages, code review and verification-before-completion skills. A milestone is complete only when its actual tests and named acceptance criteria have been executed successfully.

## 10. Security, deployment and QA strategy

### Security

Enforce role/action and record-ownership checks on every server endpoint; customer A cannot read customer B's order, intake or booking. Require strong staff authentication and propose MFA; protect session cookies; validate inputs; handle CSRF/origin appropriately for mutation transport; rate-limit login/booking/checkout endpoints. Restrict uploads and rendered content; keep booking intake minimal, encrypted in transit, appropriately protected at rest and absent from ordinary logs. Audit privileged writes without dumping customer data.

Use runtime environment secrets and a placeholder-only `.env.example` during the approved foundation stage. Planned keys include DATABASE_URL, AUTH_SECRET, APP_URL, PAYMENT_KEY_ID, PAYMENT_KEY_SECRET, PAYMENT_WEBHOOK_SECRET, EMAIL_API_KEY, EMAIL_FROM and storage configuration. Provider SDK variable names will be finalized with the selected integrations. Never include real values or customer exports in Git. Do not expose server keys through public frontend environment variables.

### Deployment and operations

Separate sandbox/staging and live credentials, domains and databases. CI: lint/type checks, unit/integration tests, build, dependency/secret scans and selected browser tests. Use reviewed migrations and explicit rollback/forward-fix plans. Establish encrypted backups, restore drills, retention rules and recovery objectives with the client. Monitor uptime, errors, payment reconciliation, webhook lag/failures, inventory inconsistencies, reminder failures and expired-hold cleanup. Define who receives alerts and who can respond.

Shipping, tax, privacy, retention and refund policy decisions need client/professional sign-off; this proposal does not establish legal compliance. Server-side transaction safety needs real PostgreSQL integration tests, not only mocked unit tests.

### Testing matrix

- Catalog: query/filter/sort/pagination, variants, sold-out products, empty states and SEO metadata.
- Cart: quantities, changed prices/stock, currency rounding, configured taxes/shipping, coupon expiry/limits, bundles and server-total tampering.
- Payments: sandbox success/failure/abandonment, invalid signatures, wrong amount/order/currency, authorization versus capture, duplicate/reordered events, callback/webhook races, gateway timeout/retry and late payment after hold expiry.
- Inventory: simultaneous final-unit checkouts, bundle/component contention, expiration release, refund/return restocking and transactional rollback.
- Booking: simultaneous same/overlapping slot attempts, differing durations/buffers, admin-block races, expired holds, holidays, lead/window boundaries, timezone conversion and daylight-saving edge cases.
- Changes: cancellation cutoff, reschedule conflict preserving old slot, partial/deposit refunds, provider refund failures and stale reminders.
- Authorization: anonymous/customer/staff permissions, cross-customer object access and direct API calls bypassing hidden UI.
- UX: mobile/tablet/desktop, keyboard and screen-reader paths, measured contrast, validation/error announcements, reduced motion, network failures and recovery without duplicate submission.
- Operations: worker restart/retries, notification deduplication, backup restoration and migration rehearsal.

Proposed tooling: unit/component runner appropriate for the chosen TypeScript stack, real PostgreSQL integration fixtures, Playwright browser journeys and automated accessibility checks plus manual review. Test tooling versions are selected during planning. Current executed application tests: NONE — no application exists.

## 11. Approval checkpoint

This proposal can be corrected or rejected without rework to product code. Answer the discovery groups, confirm the third reference, and optionally request browser mockups. Then consolidate the approved direction into `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`, obtain the required builder check and ask for explicit design approval. Do not treat approval of this provisional direction as approval of unstated policies or permission to launch.

## Sources

[1] https://www.shop.witchwayout.in
[2] https://apoorvastore.com
[3] https://apoorvastore.com/collections/spiritual-services
[4] https://nextjs.org/docs/app/guides/authentication
[5] https://www.postgresql.org/docs/current/rangetypes.html
[6] https://razorpay.com/docs/payments/server-integration/nodejs/integration-steps
[7] https://razorpay.com/docs/webhooks/validate-test
[8] https://www.better-auth.com/docs/introduction
