# PaySplit — Database Design

## 1. Database principles

- PostgreSQL relational database.
- UUID primary keys (or another consistently generated opaque identifier).
- UTC timestamps stored with timezone.
- Monetary values stored as integer minor units with an explicit currency code.
- Foreign keys enforce relationships.
- Unique constraints enforce idempotency and provider-event uniqueness.
- Posted ledger records are immutable.
- Sensitive identity and payout data must be minimized and protected.

## 2. Core entities

| Table | Purpose |
|---|---|
| `users` | Account identity and login metadata |
| `sessions` | Active/revocable authentication sessions |
| `kyc_verifications` | Normalized KYC state and provider reference |
| `income_sources` | Linked or configured income source metadata |
| `income_events` | Recorded or sandbox-simulated income events |
| `wallets` | User savings wallets |
| `beneficiaries` | Payout recipients and protected destination details |
| `split_rules` | Fixed/percentage rules and priority |
| `split_executions` | One split run for an income event/pay cycle |
| `execution_allocations` | Per-rule planned/actual allocation outcome |
| `payment_attempts` | Individual provider pay-in/transfer attempts |
| `transactions` | User-facing financial activity records |
| `accounts` | Ledger account chart |
| `ledger_journals` | Accounting event grouping |
| `ledger_entries` | Immutable debit/credit journal lines |
| `webhook_events` | Provider callback inbox and deduplication |
| `notifications` | In-app notification records |
| `audit_logs` | Sensitive action history |
| `idempotency_records` | Request idempotency tracking |

## 3. Important columns (conceptual schema)

### users
- `id` PK
- `full_name`
- `email` UNIQUE
- `password_hash`
- `status`
- `created_at`, `updated_at`

### kyc_verifications
- `id` PK
- `user_id` FK
- `provider`
- `provider_reference` UNIQUE where available
- `status`
- `country_code`
- `submitted_at`, `verified_at`, `created_at`, `updated_at`

Do not store raw identity document images or full identity numbers unless required and approved. Prefer provider references and minimal masked metadata.

### income_events
- `id` PK
- `user_id` FK
- `income_source_id` FK nullable for simulated events
- `amount_minor` BIGINT
- `currency` CHAR(3)
- `status`
- `received_at`
- `is_simulated` BOOLEAN
- `external_reference` nullable

### wallets
- `id` PK
- `user_id` FK
- `name`
- `currency`
- `status`
- `created_at`

### beneficiaries
- `id` PK
- `user_id` FK
- `display_name`
- `beneficiary_type`
- `provider`
- `protected_destination_reference` or encrypted payout details
- `status`
- timestamps

### split_rules
- `id` PK
- `user_id` FK
- `destination_type`
- `destination_id`
- `allocation_type` (`fixed` or `percentage`)
- `fixed_amount_minor` nullable
- `percentage_basis_points` nullable
- `priority` INTEGER
- `is_active` BOOLEAN
- timestamps

Use a CHECK constraint so fixed rules have a fixed amount and percentage rules have basis points within the permitted range. Define priority ordering explicitly.

### split_executions
- `id` PK
- `user_id` FK
- `income_event_id` FK
- `pay_cycle_key`
- `idempotency_key`
- `status`
- `total_income_minor`
- `total_allocated_minor`
- `remaining_minor`
- `currency`
- timestamps

Add a uniqueness constraint that prevents duplicate execution for the same user and pay-cycle/income event according to the agreed execution policy.

### execution_allocations
- `id` PK
- `execution_id` FK
- `split_rule_id` FK nullable for preserved remainder
- `destination_type`
- `destination_id`
- `planned_amount_minor`
- `actual_amount_minor`
- `status`
- `failure_code` nullable

### payment_attempts
- `id` PK
- `execution_allocation_id` FK nullable
- `provider`
- `provider_reference`
- `idempotency_key`
- `amount_minor`
- `currency`
- `status`
- `attempt_number`
- `failure_code` nullable
- timestamps

### transactions
- `id` PK
- `user_id` FK
- `execution_id` FK nullable
- `payment_attempt_id` FK nullable
- `type`
- `amount_minor`
- `currency`
- `status`
- `description`
- timestamps

### accounts
- `id` PK
- `owner_user_id` FK nullable
- `account_code`
- `account_type`
- `currency`
- `status`

### ledger_journals
- `id` PK
- `execution_id` FK nullable
- `transaction_id` FK nullable
- `journal_type`
- `status` (`draft`, `posted`, `reversed`)
- `idempotency_key` UNIQUE where applicable
- `posted_at`
- `created_at`

### ledger_entries
- `id` PK
- `journal_id` FK
- `account_id` FK
- `entry_side` (`debit` or `credit`)
- `amount_minor` BIGINT CHECK > 0
- `currency` CHAR(3)
- `created_at`

A posted journal must balance: sum(debits) = sum(credits) per currency. Enforce this in the ledger posting service and database-safe transaction boundary. Do not update or delete posted entries.

### webhook_events
- `id` PK
- `provider`
- `provider_event_id`
- `event_type`
- `payload_reference` or carefully redacted payload
- `signature_verified` BOOLEAN
- `processing_status`
- `received_at`, `processed_at`
- UNIQUE (`provider`, `provider_event_id`)

### idempotency_records
- `id` PK
- `user_id` FK
- `idempotency_key`
- `request_hash`
- `response_reference`
- `created_at`
- UNIQUE (`user_id`, `idempotency_key`)

## 4. Relationships

- One user has many sessions, KYC records, wallets, beneficiaries, income events and split rules.
- One income event can have at most the intended execution(s) allowed by the pay-cycle policy.
- One split execution has many allocation rows.
- One allocation can have multiple payment attempts (for safe retry tracking).
- One transaction can be linked to an execution and payment attempt.
- One ledger journal has many ledger entries.
- Each ledger entry belongs to one account.
- One provider can send many webhook events; provider event IDs are deduplicated.

## 5. Indexes and constraints

- Unique user email (case-insensitive normalization recommended).
- Index all foreign keys used in joins.
- Index transaction history by `(user_id, created_at DESC)`.
- Index executions by `(user_id, created_at DESC)`.
- Unique provider webhook event `(provider, provider_event_id)`.
- Unique idempotency scope and execution cycle key.
- CHECK positive amounts and valid allocation-type fields.
- Restrict currency mixing within a journal.
- Enforce user ownership in application authorization checks.

## 6. Migration strategy

Use Alembic migrations. Create schema incrementally, review generated migrations, and test both upgrade and downgrade paths where feasible. Seed only non-sensitive sandbox/demo records.
