# Direct purchase and inventory — current discovery decisions

## Authority and status

Latest owner decisions supersede the earlier gateway-deferred/request-only target for the NEXT phase: Cashfree online payments only, no COD; admin-configurable shipping by state or delivery zone; unavailable items accept a request order. The running application is still the request-phase implementation. This assessment is not implementation approval, payment activation, public launch, or a replacement for the complete updated PRD/design. Earlier request-only documentation describes existing implementation, not the newly clarified final business target.

## Source inspection

Inspected src/modules/inventory/{service.ts,InventoryPanel.tsx,availability.ts}, src/db/schema/inventory.ts, src/app/admin/inventory/page.tsx and discovery/2026-10-10-product-proposal.md.

Existing: variant/SKU stock balances, finite made-to-order capacity, manual audited quantity adjustments with reasons/history, permissions, transaction locks and version checks. No checkout reservation or payment/order-linked automatic movement implemented. Inventory UI is an adjustment/history panel, not full ecommerce operations. Existing quantity cannot simply be relabeled on-hand without a defined migration/fulfilment accounting model.

Specific gap: getAvailability currently makes zero-stock READY_STOCK and zero-capacity MADE_TO_ORDER non-requestable. SOURCED_ON_REQUEST already uses a request path. User's newly requested unavailable-item fallback therefore needs deliberate UI/API changes, not only changing labels.

## Approved direction (not implemented)

Owner accepted the recommendation bundle: “agreed with your points now what next ?”. The purchase/request split, Cashfree-only payment, no COD, inventory-state extension, separate mixed-basket flows, state/zone shipping and admin areas below are accepted design direction. Do not ask for approval of this same bundle again. Next: complete the detailed design and implementation plan; resolve tax/invoice and cancellation/returns business decisions, distinguish merchant activation prerequisites, and preserve existing history during the eventual cutover. This does not establish working payments or authorize live charges.

- Ready-stock available quantity: direct checkout, Cashfree only. Hold finite sellable quantity during payment; verified success converts hold to paid commitment exactly once; shipment reduces on-hand and committed quantities. Keep physical on-hand distinct from sellable availability so payment and dispatch cannot double-deduct.
- Separate stock states: on-hand, available, checkout-held, paid/unfulfilled committed, damaged/unavailable. Existing product and SKU controls remain; no multiwarehouse ERP required for initial scope.
- Expired/abandoned checkout releases its hold with payment reconciliation. A failed attempt does not necessarily close the order. Late success safely reacquires stock or enters explicit resolution/refund review, never silently oversells. Duplicate gateway events cannot duplicate orders/stock movements.
- Unavailable or supplier-sourced items: Request this item, no upfront payment and no stock guarantee. Admin confirms supply, price and lead time, then issues expiring payable offer/checkout with revalidation and allocation. Requests remain distinct from paid orders.
- Made-to-order: direct payment only when configured price, finite production capacity and lead time permit; otherwise request. Preserve earlier approved availability-before-payment for supplier-sourced items.
- Mixed basket: separately show buy-now items and requested items. Do not charge for unavailable requests or let them block available purchases. Separate later shipment fees shown before accepting request conversion.
- Shipping: flat per-order state/zone rates first; optional PIN overrides/exclusions with explicit precedence and overlap validation. Server validates state/PIN, destination coverage, chosen rule and fee before creating payment; save quoted shipping snapshot on order. No rule means unsupported delivery, not free shipping. Weight tiers/free-shipping thresholds optional later, not assumed approved.
- Admin: Products, Inventory, Orders, Item requests, Shipping zones, Payments/refunds. Inventory needs search/filters/low-stock visibility and clear balance columns in addition to current manual adjustments. Refund and restock are distinct; damaged returns do not become sellable automatically.

## Primary research

Retrieved official documentation using web.run during this assessment:
- Shopify, Understanding inventory states: https://help.shopify.com/en/manual/inventory-and-locations/fundamentals/inventory-states — separates on-hand, available, committed, unavailable and incoming.
- Shopify, Setting up shipping zones and rates: https://help.shopify.com/en/manual/fulfillment/setup/shipping-rates/setting-up-shipping-rates — zone-based flat, order-value and weight-based rates; model reference, not feature parity claim.
- Cashfree, Webhook idempotency: https://www.cashfree.com/docs/payments/online/webhooks/webhook-indempotency — multiple payment attempts, distinct cf_payment_id, successful payment validation and deduplication.
- Cashfree, Webhook signature verification: https://www.cashfree.com/docs/payments/online/webhooks/signature-verification — authenticate payload before acting.

## Next design boundary

Update full PRD, journeys, schema, inventory transaction model, payment/order/fulfilment states, tax/invoice requirements, cancellation/refund rules, private data/policy impact and migration/cutover plan coherently before implementation approval. Existing request history must remain historical, never converted to fabricated paid orders. Do not ask for gateway secrets in chat. Current merchant account readiness and approved tax/invoice details remain to be established for live payments; do not block bounded design work on credentials.

No source, runtime, inventory, payment or policy publication changed by this assessment.
