# PaySplit — Product Requirements Document (PRD)

**Version:** 1.0  
**Status:** Project specification

## 1. Product overview

PaySplit is a personal-finance application that routes a user's incoming salary into destinations such as savings, obligations, and transfers to other people according to rules configured by the user. A split can run on a monthly pay cycle or through a user-triggered “Run now” action.

The product has web and mobile experiences backed by one API.

## 2. Problem statement

People often receive income into one account and manually distribute it across many obligations and savings goals. Manual distribution takes time, is easy to forget, and makes it difficult to maintain a reliable record of where money went.

PaySplit aims to make this process predictable, transparent, and auditable.

## 3. Product goals

- Allow a user to register and securely access an account.
- Verify identity using a regional KYC provider sandbox.
- Let users configure wallets, beneficiaries and salary split rules.
- Calculate allocations deterministically and accurately.
- Execute a split on a schedule or on demand in sandbox mode.
- Keep an auditable ledger and transaction history.
- Notify users about verification and money-movement events.
- Provide clear status, receipts and statements.

## 4. Users and key needs

### Primary user — salaried individual
Needs to distribute each salary consistently without manually calculating every destination.

### Beneficiary
A person or business receiving a payout configured by the account holder. Beneficiaries do not need access to the account holder's dashboard in the initial scope.

### Product operator / support role
Needs traceable events, provider references, failure reasons and audit history to investigate issues. An operator console is a later-stage capability unless required by the role-specific assessment.

## 5. Scope

### In scope
- Email/password or OTP authentication, sessions and password reset.
- KYC identity verification and liveness through a real provider sandbox.
- Income source linking or simulated salary pay-in through a payment sandbox.
- Savings wallets and beneficiary management.
- Fixed-amount and percentage split rules with order/priority.
- Monthly scheduled execution and manual execution.
- Sandbox transfers and savings movements.
- Double-entry ledger and transaction history.
- Dashboard, search, filters, receipts and statements.
- In-app and email notifications.
- Profile and security settings.
- Audit logging, observability, rate limiting, data export and automated tests.
- Responsive web client and mobile client sharing the backend API.

### Out of scope for this sandbox build
- Real-money movement.
- Production banking or custody.
- Credit, lending or investment products.
- Unapproved use of real identity documents or live customer funds.
- Production-grade regulatory/legal claims.

## 6. Functional requirements

### Authentication
- Users can create an account and sign in.
- Passwords are stored only as secure hashes.
- Users can reset passwords and terminate sessions.
- Sensitive endpoints require authentication and authorization.

### KYC
- A user can start identity verification.
- Nigeria path supports NIN and/or BVN verification plus selfie/liveness through a Nigerian provider sandbox such as Dojah, Smile ID or Prembly.
- Verification state is normalized internally: `not_started`, `pending`, `in_review`, `approved`, `rejected`, `requires_action`.
- Users may create split rules while unverified.
- Disbursement is blocked until KYC is approved.
- Provider callbacks are verified before changing verification state.

### Income, wallets and beneficiaries
- A user can configure an income source or trigger a simulated pay-in in sandbox mode.
- A user can create and view savings wallets.
- A user can add, edit, deactivate and view beneficiaries.
- Payout details are protected and masked in normal UI views.

### Split rules
- Rules support fixed amounts and percentages.
- Rules have a destination, active state and explicit priority/order.
- The system validates rule configuration against the expected income context.
- The engine defines deterministic rounding and remainder handling.
- Over-allocation is rejected or explicitly handled according to the agreed rule policy; it must never silently create money.
- Insufficient funds are reported clearly and do not create an unbalanced ledger.

### Execution
- A user can preview a split before execution.
- A user can run a split manually.
- A monthly scheduler can initiate a split for the configured pay cycle.
- A given user/pay-cycle execution must not be duplicated.
- Provider calls are safe to retry using idempotency controls.
- Partial success and failed transfers are represented explicitly.
- KYC approval is required before disbursement.

### Ledger and transaction history
- Every money movement has balanced debit and credit entries.
- Ledger entries are immutable; corrections use reversing/compensating entries.
- Balances are derived from ledger activity rather than silently overwritten.
- Transactions expose pending, success, failed and retrying states.
- Users can filter and paginate history.
- Users can download receipts and account statements in CSV/PDF.

### Dashboard and notifications
- Dashboard shows balances, next scheduled split, recent activity and KYC state.
- In-app and email notifications cover verification outcomes, successful or partial splits, failed/retrying transfers, insufficient funds, upcoming splits and security alerts.
- UI supports loading, empty, error and success states.

### Settings and privacy
- Users can update profile and security settings.
- Users can export their data.
- Sensitive personal data is not written to logs.

## 7. Core business rules

1. **Currency:** each monetary amount includes a currency code.
2. **Representation:** store NGN in integer kobo; do not use floating-point arithmetic for money.
3. **Priority:** execution order must be explicit and deterministic. Proposed convention: lower numeric priority executes first; confirm this policy before implementation.
4. **Percentage calculation:** calculate using integer arithmetic and a defined precision/rounding policy.
5. **Remainder:** unallocated remainder stays in the user's available balance unless the user has explicitly configured a remainder destination.
6. **Over-allocation:** reject invalid configurations before execution; never allow total allocations to exceed available income.
7. **Insufficient funds:** do not execute allocations beyond available funds without an explicit, documented partial-execution policy.
8. **KYC gate:** rules may be configured before verification; disbursements remain blocked until KYC approval.
9. **Idempotency:** one execution per user and pay-cycle key; retries must not create duplicate payouts.
10. **Ledger:** each posted journal balances; no direct editing/deletion of posted ledger entries.

## 8. Illustrative allocation

Income: ₦600,000 (60,000,000 kobo)

| Destination | Rule | Amount |
|---|---:|---:|
| Tithe | 10% | ₦60,000 |
| Mother | Fixed | ₦100,000 |
| Brother | Fixed | ₦50,000 |
| Savings | Fixed | ₦200,000 |
| **Total allocated** | | **₦410,000** |
| **Remaining** | | **₦190,000** |

This is an illustrative example, not a universal default.

## 9. Non-functional requirements

- **Security:** authentication/authorization, least privilege, protected PII, secret management and audited sensitive actions.
- **Reliability:** idempotent execution, safe retries, webhook reconciliation and duplicate-run prevention.
- **Correctness:** deterministic allocation calculations and balanced ledger journals.
- **Accessibility:** target WCAG 2.2 AA for web and mobile.
- **Localization:** correct currency formatting and timezone-aware scheduling.
- **Performance:** paginate potentially large transaction lists; avoid loading unbounded history.
- **Observability:** structured logs, health checks and error tracking.
- **Maintainability:** provider adapters isolate vendor-specific SDKs from core financial logic.
- **Testability:** unit, integration and end-to-end tests cover money logic, failure paths and permissions.

## 10. Success measures

Proposed project-quality targets (not official Talent Nation scoring thresholds):
- All allocation-engine unit tests pass, including rounding and insufficient-funds cases.
- Every posted ledger journal balances.
- Repeated execution requests with the same idempotency key produce no duplicate transfer.
- Webhook retries do not duplicate state transitions or payouts.
- Core user flows work in supported browser/mobile viewports.
- Setup and test instructions can be followed from a clean checkout.

## 11. Acceptance criteria

The initial product is acceptable when a user can register, complete sandbox KYC, configure beneficiaries and rules, preview a split, trigger a sandbox execution, inspect the resulting ledger/transactions, and receive status notifications. The system must prevent disbursement before KYC approval, prevent duplicate execution, preserve balanced ledger entries, and clearly represent provider failures and partial outcomes.
