# PaySplit — System Architecture & Technical Specification

## 1. Architecture overview

```text
 Web client (React)       Mobile client
         |                     |
         +----------+----------+
                    |
               HTTPS / REST
                    |
             FastAPI application
                    |
   +----------------+----------------------+
   |                |                      |
 Auth & KYC     Split engine          Query/API services
   |                |                      |
 Provider ports  Ledger service       Dashboard/history
   |                |
   +--------+-------+
            |
      PostgreSQL
            |
 Scheduler / worker
            |
 Provider adapters
  - KYC provider (Nigeria adapter)
  - Payment provider sandbox
            |
 Signed webhooks + reconciliation
```

## 2. Selected stack

- Frontend: React + Vite
- Styling: Tailwind CSS
- Backend: Python + FastAPI
- Database: PostgreSQL
- ORM: SQLAlchemy
- Migrations: Alembic
- Authentication: secure token/session approach; JWT is the selected initial implementation option
- Password hashing: Argon2
- Nigeria KYC sandbox: Dojah (selected candidate option; verify current sandbox capabilities)
- Payment sandbox: Paystack (selected candidate option; verify required pay-in/transfer flows)
- Email: Resend
- Tests: Pytest
- API contract: OpenAPI
- Frontend hosting: Vercel
- Backend hosting: Render
- Database hosting: Neon or Supabase PostgreSQL
- Error tracking: Sentry

Provider capabilities, pricing/free tiers, regional eligibility and sandbox terms must be checked before implementation. A sandbox integration must not be represented as a production payment rail.

## 3. Architectural principles

1. Keep the split engine, ledger and scheduler independent of vendor SDKs.
2. Put each third-party integration behind a small adapter/port.
3. Normalize provider responses into internal statuses and records.
4. Use database transactions for financial state changes.
5. Use idempotency keys for execution and provider operations.
6. Treat webhooks as untrusted until signature/authenticity is verified.
7. Reconcile internal state against provider records.
8. Store money as integer minor units with explicit currency.
9. Make posted ledger entries immutable.
10. Do not assume salary is automatically deposited into PaySplit; the initial implementation may use a provider-supported sandbox pay-in or a clearly labeled simulated income event.

## 4. Backend modules

```text
backend/app/
  api/             # HTTP routes and dependency wiring
  models/          # SQLAlchemy ORM models
  schemas/         # Pydantic request/response models
  services/        # use cases and business orchestration
  integrations/    # provider ports and adapters
  security/        # authentication, authorization, hashing
  scheduler/       # recurring pay-cycle jobs
  webhooks/        # provider callback endpoints
  utils/           # shared helpers
  config.py
  database.py
  main.py
```

### Core services
- AuthService
- KycService
- BeneficiaryService
- WalletService
- SplitRuleService
- SplitCalculationService
- SplitExecutionService
- LedgerService
- PaymentOrchestrationService
- ReconciliationService
- NotificationService
- StatementService
- AuditService

## 5. Provider abstraction

### VerificationProvider
- `start_verification(user, region)`
- `get_verification_status(provider_reference)`
- `verify_webhook(headers, body)`
- `normalize_status(provider_payload)`

### PaymentProvider
- `create_payin(...)` where supported by the chosen provider
- `create_transfer(...)` where supported by the chosen provider
- `get_transaction_status(provider_reference)`
- `verify_webhook(headers, body)`
- `normalize_status(provider_payload)`

A region router selects the appropriate KYC adapter. The core engine must not import a specific provider SDK. Confirm that the selected payment provider supports the exact sandbox pay-in and transfer workflows required; do not infer support from a product name alone.

## 6. Money and allocation engine

- Store NGN values in kobo as integers.
- Use explicit currency codes.
- Percentage calculations must use integer/rational arithmetic and a documented rounding policy.
- Define a deterministic priority order.
- Validate all active rules before execution.
- Reject invalid over-allocation.
- Preserve the remainder in the user's available balance unless explicitly assigned.
- Represent partial execution and failures explicitly.
- Do not mutate balances directly; post balanced ledger journals.

## 7. Ledger model

Use a journal-and-entries model:
- `ledger_journals`: one balanced accounting event, linked to an execution or transaction.
- `ledger_entries`: immutable debit/credit lines belonging to a journal.
- `accounts`: internal financial accounts (user available balance, savings, clearing, provider payable, etc.).

For every posted journal: total debits must equal total credits in the same currency. Correct mistakes with reversing journals, not editing posted entries.

## 8. Execution lifecycle

```text
DRAFT
  |
VALIDATE (KYC, funds, rules, cycle key)
  |
CALCULATE
  |
CREATE EXECUTION + LEDGER INTENT
  |
SUBMIT PROVIDER OPERATIONS
  |
PENDING / PARTIAL / SUCCESS / FAILED
  |
WEBHOOK + RECONCILIATION
  |
FINAL STATUS + NOTIFICATIONS
```

A scheduler and manual trigger must call the same application service. Enforce a unique execution key for user + pay cycle. Use a transactional outbox or equivalent reliable dispatch mechanism when queueing provider calls.

## 9. Suggested deployment

- React/Vite static frontend on Vercel.
- FastAPI service on Render.
- Managed PostgreSQL on Neon or Supabase.
- Environment secrets stored in hosting secret configuration, never committed.
- Run migrations as a controlled deployment step.
- Add `/health` endpoint and structured logs.
- Configure provider webhook URLs and verify signatures.

## 10. Delivery phases

1. Foundation: repository, environment, config, health check and CI.
2. Data: PostgreSQL schema, SQLAlchemy models and Alembic migrations.
3. Identity: registration, login, sessions and authorization.
4. KYC: provider adapter, callbacks and gating.
5. Core records: wallets, beneficiaries, income events and split rules.
6. Financial core: calculation engine, ledger and tests.
7. Execution: manual run, scheduler, provider sandbox transfers, idempotency.
8. Operations: webhooks, reconciliation, notifications and statements.
9. Frontend/mobile: onboarding, dashboard, rules, history and settings.
10. Hardening: security review, failure tests, accessibility and deployment.

## 11. Repository structure

```text
paysplit/
├── frontend/
├── mobile/
├── backend/
│   ├── app/
│   ├── migrations/
│   ├── tests/
│   └── requirements.txt
├── docs/
├── .env.example
├── .gitignore
├── README.md
└── docker-compose.yml
```
