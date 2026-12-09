# PaySplit — Product & Engineering Documentation

**Version:** 1.0  
**Prepared:** 8 December 2026  
**Product:** PaySplit — fintech salary-splitter

This pack separates the PaySplit product and engineering specification into practical documents:

1. `PRD.md` — product requirements and acceptance criteria
2. `UX-UI-Specification.md` — screens, wireframes, interaction flows and design system
3. `System-Architecture.md` — architecture, components, integrations and delivery plan
4. `API-Documentation.md` — proposed REST API contract
5. `Database-Design.md` — relational data model and integrity rules
6. `Tool-Choices.md` — selected stack and rationale
7. `Security.md` — security, privacy and operational controls

## Important assessment constraints

- PaySplit is a sandbox project. **No real money must move.**
- The assessment scope expects real provider sandbox integrations rather than mocked integrations.
- KYC is required before disbursement. Users may configure rules before KYC approval.
- The product scope describes both web and mobile clients sharing one backend API.
- Talent Nation's canonical OpenAPI contract/reference sandbox, if supplied, is the source of truth for client/API compatibility. This pack's API document is a proposed implementation contract and must be reconciled with the official contract when available.
- Free tools and free tiers are preferred; provider terms and availability must be checked at implementation time.

## Suggested repository placement

Place this folder's contents in the project repository under `docs/`.

## Product example

Monthly income: ₦600,000  
- Tithe: 10% = ₦60,000
- Mother: ₦100,000
- Brother: ₦50,000
- Savings: ₦200,000
- Remaining: ₦190,000

All monetary values are represented internally as integer minor units (kobo for NGN), never floating-point values.
