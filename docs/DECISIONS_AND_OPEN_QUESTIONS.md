# Decisions and Open Questions

## Recommended decisions
1. Start as a modular monolith plus worker, not microservices.
2. Use PostgreSQL as source of truth; Prisma for data access.
3. Use pnpm + Turborepo for the requested monorepo.
4. Keep one shipment domain shared by consumer, business and enterprise workflows.
5. Separate shipment, booking, offer, payment and payout entities.
6. Treat AI as an optional assistant; manual booking must always work.
7. Use provider adapters for payments, maps, notifications, AI and storage.
8. Require >=80% overall coverage with >=90% target on critical domain paths.
9. Launch by region after operational/legal readiness; do not claim all-country support before verification.
10. Preserve the current app design and working behavior unless changes are approved.

## Must be answered before live launch
### Business model
- Is Loadify a marketplace, broker, software provider for transporters, or a combination in each country?
- Who contracts with the customer and who is liable for loss/damage?
- Is the first launch local last-mile, intercity freight, household moving, or a narrow mix?
- Will customers pay Loadify, the carrier, or both?

### Geography and operations
- Which first city/country and launch date?
- Which vehicle classes and cargo categories are permitted?
- What licences, insurance, tax invoices, consumer rules and carrier checks apply?
- Which support hours/languages and emergency escalation are available?

### Payments
- Which payment provider is supported in the first country?
- Are cash-on-delivery, cards, bank transfer or business invoicing required?
- What are commission, payout, reserve, refund, chargeback and dispute rules?
- Will Loadify ever hold funds or offer credit? If yes, obtain legal review first.

### Pricing and matching
- Fixed upfront pricing, driver bidding, or both depending on job type?
- Who controls rate cards and minimum fares?
- What happens when no drivers respond?
- How are tolls, waiting, loading assistance, extra stops and route changes charged?
- How long does an offer remain valid?

### Product
- Is current mobile app one role-switching app or separate customer/driver apps?
- Which screens are complete, and which use mock data?
- Is the web portal in scope for MVP?
- Is voice input required at launch or can it follow text-based AI booking?
- Are multi-stop shipments required for the first pilot?

### Engineering and operations
- Hosting provider/region, database provider, storage provider and budget?
- Expected pilot concurrent users, daily shipments and peak GPS updates?
- Who reviews verification documents, disputes, fraud alerts and payouts?
- What support/uptime commitment is realistic for the pilot?

Do not block the initial code audit on every answer. Record unknowns and implement configurable foundations where sensible; do not invent legal or operational policy.
