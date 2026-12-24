# Deployment, Docker and CI/CD

## Current state (verified 2026-12-24)

| Item | Status |
|---|---|
| Backend image | `backend/Dockerfile`: python 3.14-slim, uvicorn on port 8000, non-root user, tests excluded. Built and checked. |
| docker-compose | None |
| CI/CD | GitHub Actions `.github/workflows/ci.yml`: backend migrations + tests, frontend lint + typecheck + build. No deployment stage yet. |
| Production readiness | **Not ready**: see the blockers below and `.audit/BOOKSTORE_COMPLETE_QA_AUDIT_REPORT.md` §12 |

## Production blockers (must do before going live)

1. **Security settings:**
   - a new random `SECRET_KEY` of 50+ characters (the current one is too short; the JWT library warns about it)
   - `DEBUG=False`
   - `CORS_ALLOWED_ORIGINS` set to the real frontend origin
   - serve over HTTPS behind a proxy
2. **Razorpay:**
   - **Webhook (implemented):** in the Razorpay dashboard (Settings → Webhooks), add `https://<api-host>/api/orders/razorpay-webhook/` with the events `payment.captured` and `order.paid`, and a secret. Put that secret in `RAZORPAY_WEBHOOK_SECRET`. Without it the webhook answers 503, and orders whose customer closed the browser after paying stay pending.
   - **Refunds (implemented):** admins refund FAILED or CANCELLED paid orders from the admin orders page (full amount, via the Razorpay API). Live refunds need a funded Razorpay balance.
   - Swap in live keys.
3. **Email retries:** reset, order and status emails are sent once by background tasks. Move them to a queue with retries (for example Redis + a worker) if delivery must be guaranteed.
4. **Media:** book covers are written to `MEDIA_ROOT` and served by the backend. On a host without a persistent disk, mount a volume or use object storage.
5. **Several processes:** rate limits live in memory, per process. Move them to Redis before running more than one worker.

## What a deployment needs

| Part | How |
|---|---|
| Backend | `docker build -t bookly-api backend`, then run with env vars (`backend/.env.example`). Or on a host: `pip install -r requirements.txt` then `uvicorn app.main:app --host 0.0.0.0 --port 8000` |
| Release step | `python -m alembic upgrade head` (safe to re-run) |
| Frontend | `npm ci && npm run build` with `NEXT_PUBLIC_API_BASE_URL=https://<api-host>/api/` (read at build time), then `npm start` (Node 20.9+, port 5173 by default) or any Next.js host. Set the backend's `FRONTEND_BASE_URL` and `CORS_ALLOWED_ORIGINS` to the frontend's address. |
| Services | PostgreSQL. Redis only if you add queued emails or shared rate limits. |

```powershell
docker build -t bookly-api backend
docker run --rm -p 8000:8000 --env-file backend\.env bookly-api
```

The container needs a `DATABASE_URL` it can reach: `host.docker.internal` for a database on your PC.

## CI/CD

`.github/workflows/ci.yml` runs once on every push, to any branch. A pull request shows the results for its head commit, so its checks are already done when it's opened.

| Job (check name) | Steps |
|---|---|
| `Backend (FastAPI tests)` | Python 3.14 + PostgreSQL 16 → `pip install -r backend/requirements.txt` → `alembic upgrade head` on the empty database → `alembic check` (migrations match the models) → `pytest` |
| `Frontend (lint + build)` | Node 22 → `npm ci` → `npx eslint .` → `npm run typecheck` (TypeScript strict) → `npm run build` |

- **Secrets:** none required. CI uses throwaway values, in-memory email and a mocked Razorpay.
- **Branch protection** (Settings → Rules → Rulesets → main) must require **`Backend (FastAPI tests)`** and **`Frontend (lint + build)`**. The old `Backend (Django tests)` check no longer exists.
- **Not included yet:** deployment and production secrets.
