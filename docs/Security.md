# PaySplit — Security and Privacy Specification

## 1. Identity and access
- Hash passwords with Argon2; never store plaintext passwords.
- Use short-lived access credentials and a controlled refresh/revocation strategy.
- Enforce authorization on every user-owned resource; never trust a user ID supplied by the client.
- Rate-limit login, password reset, KYC start and other sensitive endpoints.
- Consider MFA as an enhancement.

## 2. Secrets and configuration
- Keep API keys, database credentials, JWT signing keys and webhook secrets in environment/host secret storage.
- Commit only `.env.example` with placeholder names.
- Never place secrets in frontend bundles, logs, screenshots or repository history.
- Rotate exposed credentials immediately.

## 3. PII and KYC
- Minimize collected identity data.
- Prefer provider references and normalized status over retaining raw identity documents.
- Encrypt sensitive payout details at rest where appropriate and mask them in UI responses.
- Never log full NIN/BVN, account numbers, access tokens or identity payloads.
- Define retention and deletion policies before handling real users.

## 4. Financial integrity
- Use integer minor units and explicit currency.
- Use database transactions around financial state transitions.
- Use idempotency keys and unique constraints to prevent duplicate operations.
- Keep ledger journals balanced and posted entries immutable.
- Verify provider webhooks and deduplicate provider event IDs.
- Reconcile internal records with provider status.
- No real-money movement in the assessment project.

## 5. API and application security
- Validate all request payloads with strict schemas.
- Apply least privilege to database and provider credentials.
- Use HTTPS in deployed environments.
- Configure CORS narrowly.
- Protect against injection through parameterized ORM/database operations.
- Avoid leaking internal exceptions or sensitive provider responses to clients.
- Audit sensitive actions: logins, KYC transitions, rule changes, executions and payout changes.

## 6. Operational controls
- Structured logs with correlation/request IDs.
- Health checks and error monitoring.
- Backups and migration discipline for persistent data.
- Document incident response for leaked keys, suspicious logins and provider compromise.
- Test failure paths, duplicate webhooks, concurrency and retry behaviour.
