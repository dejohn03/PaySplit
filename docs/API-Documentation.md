# PaySplit — Proposed API Documentation

**Base path:** `/api/v1`  
**Format:** JSON over HTTPS  
**Contract note:** This is a proposed contract for the candidate-built backend. If Talent Nation supplies a canonical OpenAPI contract/reference sandbox, reconcile routes, schemas and status codes with that source before implementing client integration.

## 1. Conventions

- Use JSON request/response bodies.
- Use ISO 8601 timestamps with timezone offsets.
- Use integer minor units for money and include `currency` (e.g. `amount_minor: 60000000`, `currency: "NGN"`).
- Paginate list endpoints.
- Require authentication except for registration, login and provider callbacks.
- Use an `Idempotency-Key` header for operations that create financial executions or transfers.
- Never return secrets or unmasked sensitive payout/identity data.

## 2. Authentication

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/register` | Create user account |
| POST | `/auth/login` | Authenticate |
| POST | `/auth/logout` | End current session |
| POST | `/auth/refresh` | Refresh access credentials |
| POST | `/auth/password/forgot` | Start password reset |
| POST | `/auth/password/reset` | Complete password reset |
| GET | `/users/me` | Get current profile |
| PATCH | `/users/me` | Update permitted profile fields |

## 3. KYC

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/kyc/sessions` | Start provider verification |
| GET | `/kyc/status` | Get normalized verification status |
| POST | `/webhooks/kyc/{provider}` | Receive verified provider callback |

Normalized KYC statuses: `not_started`, `pending`, `in_review`, `approved`, `rejected`, `requires_action`.

## 4. Wallets and beneficiaries

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/wallets` | List user wallets |
| POST | `/wallets` | Create savings wallet |
| GET | `/wallets/{wallet_id}` | Wallet details |
| GET | `/beneficiaries` | List beneficiaries |
| POST | `/beneficiaries` | Add beneficiary |
| GET | `/beneficiaries/{beneficiary_id}` | Beneficiary details |
| PATCH | `/beneficiaries/{beneficiary_id}` | Update beneficiary |
| DELETE | `/beneficiaries/{beneficiary_id}` | Deactivate beneficiary |

## 5. Income and split rules

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/income-sources` | List configured income sources |
| POST | `/income-sources` | Create/link supported source |
| POST | `/income-events/simulate` | Create clearly labeled sandbox income event |
| GET | `/split-rules` | List split rules |
| POST | `/split-rules` | Create rule |
| GET | `/split-rules/{rule_id}` | Get rule |
| PATCH | `/split-rules/{rule_id}` | Update rule |
| DELETE | `/split-rules/{rule_id}` | Deactivate rule |
| POST | `/split-rules/preview` | Preview allocation for an income amount |

## 6. Executions and transactions

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/executions` | Create/run a manual split |
| GET | `/executions` | List executions |
| GET | `/executions/{execution_id}` | Execution detail |
| POST | `/executions/{execution_id}/retry` | Retry eligible failed operation |
| GET | `/transactions` | Paginated transaction history |
| GET | `/transactions/{transaction_id}` | Transaction detail |
| GET | `/transactions/{transaction_id}/receipt` | Download receipt |
| GET | `/statements` | List/download statements |

## 7. Dashboard and notifications

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/dashboard/summary` | Balances, next split and recent activity |
| GET | `/notifications` | List notifications |
| PATCH | `/notifications/{notification_id}` | Mark notification read |
| GET | `/health` | Service health check |

## 8. Payment webhook

`POST /webhooks/payments/{provider}`

The endpoint must:
1. Verify provider signature/authenticity.
2. Persist the event with a unique provider event identifier.
3. Be safe when the same event is delivered more than once.
4. Update the associated payment/transfer state.
5. Trigger reconciliation when required.
6. Avoid trusting client-supplied status changes.

## 9. Example payloads

### Preview request
```json
{
  "income_amount_minor": 60000000,
  "currency": "NGN"
}
```

### Preview response
```json
{
  "currency": "NGN",
  "income_amount_minor": 60000000,
  "allocations": [
    {"rule_id": "rule_1", "label": "Tithe", "amount_minor": 6000000},
    {"rule_id": "rule_2", "label": "Mother", "amount_minor": 10000000},
    {"rule_id": "rule_3", "label": "Brother", "amount_minor": 5000000},
    {"rule_id": "rule_4", "label": "Savings", "amount_minor": 20000000}
  ],
  "total_allocated_minor": 41000000,
  "remaining_minor": 19000000,
  "currency": "NGN"
}
```

### Execution request
```json
{
  "income_event_id": "income_123",
  "pay_cycle_key": "user_123:2027-01"
}
```

## 10. Error response shape

```json
{
  "error": {
    "code": "KYC_REQUIRED",
    "message": "Complete identity verification before disbursement.",
    "request_id": "req_123"
  }
}
```

Suggested codes include `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `KYC_REQUIRED`, `INSUFFICIENT_FUNDS`, `OVER_ALLOCATION`, `DUPLICATE_EXECUTION`, `PROVIDER_ERROR` and `NOT_FOUND`.
