# PaySplit — Tool Choices and Rationale

This is the selected project stack. The Talent Nation brief allows candidates to choose and justify free tools/sandboxes; these choices are not claimed to be mandatory provider choices.

| Area | Selected tool | Reason |
|---|---|---|
| Frontend | React + Vite | Component-based UI and fast development workflow |
| Styling | Tailwind CSS | Consistent responsive styling |
| Backend | Python + FastAPI | Typed request/response models and automatic OpenAPI documentation |
| Database | PostgreSQL | Relational integrity and transactional guarantees |
| ORM | SQLAlchemy | Structured database access |
| Migrations | Alembic | Versioned schema changes |
| Authentication | JWT-based access approach | API-friendly authentication; secure storage/rotation still required |
| Password hashing | Argon2 | Purpose-built password hashing |
| KYC sandbox | Dojah | Candidate-selected Nigeria identity/liveness integration option |
| Payments sandbox | Paystack | Candidate-selected payment sandbox option; verify the exact pay-in/transfer products and test-mode capabilities |
| Email | Resend | Transactional email integration option |
| Testing | Pytest | Unit and integration testing |
| Frontend hosting | Vercel | Static frontend deployment option |
| Backend hosting | Render | Python API hosting option |
| Database hosting | Neon or Supabase | Managed PostgreSQL options |
| Error monitoring | Sentry | Error visibility and diagnosis |

## Provider validation checklist

Before implementation:
- Confirm account eligibility and country support.
- Confirm sandbox/test-mode availability.
- Confirm the exact KYC steps and webhook verification mechanism.
- Confirm the exact pay-in and transfer capabilities needed.
- Confirm test credentials and callback URL requirements.
- Never put provider secrets in frontend code or Git.
- Ensure tests use sandbox credentials only.

## Trade-offs

- FastAPI provides an OpenAPI schema quickly, but the generated contract must still be reviewed and aligned with any official Talent Nation contract.
- JWTs are convenient for API clients, but token storage, expiry, refresh, revocation and CSRF/XSS risks must be handled deliberately.
- A managed PostgreSQL service reduces operational setup but free-tier limits and sleep/availability policies may affect demos.
- Provider adapters add initial structure but prevent vendor SDKs from contaminating the financial core.
