# Deployment, Docker and CI/CD

## Current state (verified 2026-12-24)

| Item | Status |
|---|---|
| Backend image | `backend/Dockerfile`: python 3.14-slim, uvicorn on port 8000, non-root user, tests excluded. Built and checked. |
| docker-compose | None |
| CI/CD | GitHub Actions `.github/workflows/ci.yml`: backend migrations + tests, frontend lint + typecheck + build. No deployment stage yet. |
| Production readiness | **Not ready**: see the blockers below and `.audit/BOOKSTORE_COMPLETE_QA_AUDIT_REPORT.md` §12 |

## Production blockers (must do before going live)

1. **Security settings (built in; set these in the production environment):**
   - `DEBUG=False`. The API then **refuses to start** with a `SECRET_KEY` shorter than 50 characters. Generate one with `python -c "import secrets; print(secrets.token_urlsafe(64))"`. Changing the key logs everyone out.
   - `CORS_ALLOWED_ORIGINS=https://<frontend-host>`: only these origins may call the API from a browser (methods GET/POST/PUT/PATCH/DELETE; headers Authorization, Content-Type). If it's empty in production, a warning is logged and browsers are blocked.
   - `ALLOWED_HOSTS=<api-host>`: any other `Host` header gets 400.
   - Serve over HTTPS behind a proxy, then set `SECURE_HSTS=True` (browsers will insist on HTTPS for a year). Run uvicorn with `--proxy-headers` (the Dockerfile does) and `FORWARDED_ALLOW_IPS=<proxy address>`, so rate limits see each visitor's IP and not the proxy's.
   - Already on by default: security headers on every API response (`nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Content-Security-Policy: default-src 'none'`); `/docs`, `/redoc` and `/openapi.json` off unless `API_DOCS=True`; cover uploads limited to 5 MB on the server; rate limits stored in PostgreSQL, so they hold across several processes. The Next.js pages send `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` and `Permissions-Policy`, without `X-Powered-By`.
   - The Next.js pages send a Content-Security-Policy (`next.config.ts`): scripts, styles, images and connections only from the site, the API origin (from `NEXT_PUBLIC_API_BASE_URL`), Google Fonts and `*.razorpay.com`; `upgrade-insecure-requests` is added automatically when the API is on HTTPS. If you add a third-party service, add its domain there.
   - Still to do at deployment: move the refresh token from `localStorage` to an httpOnly cookie (BUG-042). It needs the site and API under one domain (e.g. `shop.example.com` + `api.example.com`), which only exists once deployed.
2. **Razorpay:**
   - **Webhook (implemented):** in the Razorpay dashboard (Settings → Webhooks), add `https://<api-host>/api/orders/razorpay-webhook/` with the events `payment.captured` and `order.paid`, and a secret. Put that secret in `RAZORPAY_WEBHOOK_SECRET`. Without it the webhook answers 503, and orders whose customer closed the browser after paying stay pending.
   - **Refunds (implemented):** admins refund FAILED or CANCELLED paid orders from the admin orders page (full amount, via the Razorpay API). Live refunds need a funded Razorpay balance.
   - Swap in live keys.
3. **Email retries (implemented):** every email is stored in `email_outbox`, sent at once, and if Gmail fails retried after 1 min, 5 min, 30 min and 2 h by a loop inside each API process (claimed with `SKIP LOCKED`, so never sent twice at the same time). After 5 attempts it's marked `failed` and logged as `EMAIL FAILED`. Watch the logs for that line. Bodies are erased once sent or failed; finished rows are deleted after 30 days.
4. **Media:** book covers are written to `MEDIA_ROOT` and served by the backend. On a host without a persistent disk, mount a volume or use object storage.
5. **Several processes:** supported. Rate limits are shared through the database (table `api_rate_limit_hit`), so `uvicorn --workers N` or several containers are fine.

## What a deployment needs

| Part | How |
|---|---|
| Backend | `docker build -t bookly-api backend`, then run with env vars (`backend/.env.example`). Or on a host: `pip install -r requirements.txt` then `uvicorn app.main:app --host 0.0.0.0 --port 8000` |
| Release step | `python -m alembic upgrade head` (safe to re-run) |
| Frontend | `npm ci && npm run build` with `NEXT_PUBLIC_API_BASE_URL=https://<api-host>/api/` (read at build time), then `npm start` (Node 20.9+, port 5173 by default) or any Next.js host. Set the backend's `FRONTEND_BASE_URL` and `CORS_ALLOWED_ORIGINS` to the frontend's address. |
| Services | PostgreSQL only (it also holds the email queue and the rate limits). |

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
