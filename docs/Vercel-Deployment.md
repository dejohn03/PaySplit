# Vercel deployment

PaySplit is a monorepo. Deploy the frontend and API as two Vercel projects from the same Git repository, with separate root directories. The database remains on Supabase.

## Backend project

1. Import the repository into Vercel and set **Root Directory** to `backend`.
2. Vercel detects the FastAPI app through `backend/index.py` and installs dependencies from `backend/requirements.txt`.
3. Add these environment variables in the Vercel project settings. Use production credentials and keep secrets out of source control.

| Variable | Value |
|---|---|
| `ENVIRONMENT` | `production` |
| `DATABASE_URL` | Supabase PostgreSQL **session pooler** URL, using the `postgresql+psycopg://` scheme and `sslmode=require` |
| `JWT_SECRET_KEY` | A newly generated, high-entropy secret |
| `PAYOUT_ENCRYPTION_KEY` | A newly generated Fernet key |
| `CORS_ORIGINS` | The exact production frontend origin, such as `https://your-app.vercel.app` |
| `FRONTEND_BASE_URL` | The exact production frontend origin |
| `ENABLE_SCHEDULER` | `false` |
| Provider/email variables | Add the sandbox credentials from `.env.example` only for providers configured for this deployment |

Run `alembic upgrade head` against Supabase before serving traffic if migrations have not already been applied.

## Frontend project

1. Import the same repository again as a second Vercel project and set **Root Directory** to `frontend`.
2. Use the Vite build command `npm run build` and output directory `dist`.
3. Set `VITE_API_BASE_URL` to the backend project's public origin, with no trailing slash. Do not put provider or database secrets in `VITE_` variables.

`frontend/vercel.json` sends client-side routes back to `index.html` so links such as `/rules` continue to work after refresh.

## Provider callbacks and scheduler

- Configure Dojah's KYC Widget webhook to `https://YOUR_BACKEND_HOST/api/v1/webhooks/kyc/dojah` and put that subscription's secret in `DOJAH_WEBHOOK_SECRET`.
- Configure the HePaid payment webhook to `https://YOUR_BACKEND_HOST/api/v1/webhooks/payments/hepaid` and store its secret in `HEPAID_WEBHOOK_SECRET`.
- Vercel Functions run on demand, so the in-process APScheduler should remain disabled. Configure an external scheduled request to the secret-guarded scheduler tick endpoint, or host the scheduler on a persistent service.

## Check the deployment

- `https://YOUR_BACKEND_HOST/health` returns `{"status":"ok","environment":"production"}`.
- `https://YOUR_BACKEND_HOST/docs` loads the FastAPI API docs.
- The frontend loads and can sign in, and API requests succeed from the deployed origin.
- Provider callbacks reach the backend over HTTPS and use their matching sandbox secrets.

Vercel environment-variable changes apply to new deployments, so redeploy after changing them.

