# Local development setup (Windows / PowerShell)

Verified on Windows 11 with Python 3.14, Node 22 and PostgreSQL 18 (port 5432).

## 1. Prerequisites

| Tool | Why |
|---|---|
| Python 3.14 | FastAPI backend |
| Node.js 20.9+ / npm | Next.js frontend |
| PostgreSQL | Database |

Redis, Celery and Docker are **not** needed to run the app. Docker is optional, for building the backend image (`docs/DEPLOYMENT.md`).

## 2. Backend (`backend/`)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env            # then fill in real values (table below)
python -m alembic upgrade head    # creates or updates the tables
uvicorn app.main:app --reload     # http://127.0.0.1:8000 ; API docs at /docs
```

**Database:** create it first: `CREATE DATABASE bookly;`. Then:
- **Empty database:** `alembic upgrade head` creates every table.
- **Database made by the former Django backend:** run `python -m alembic stamp 0001_baseline` once, then `alembic upgrade head`.
- **Copying existing data:** `pg_dump -Fc -d <old_db> -f data.dump` then `pg_restore --no-owner -d bookly data.dump`.

**First admin user:** register through the app, verify the email, then mark the account as staff in the database: `UPDATE auth_user SET is_staff = true, is_superuser = true WHERE username = '<you>';`. There is no seed script.

### Backend environment variables (`backend/.env`; template in `backend/.env.example`)

| Variable | Required | Purpose |
|---|---|---|
| `SECRET_KEY` | yes | Signs JWTs and email links. Use 50+ random characters; required when `DEBUG=False` (the API won't start otherwise). |
| `DATABASE_URL` | yes | `postgres://USER:PASSWORD@localhost:5432/bookly` |
| `DEBUG` | no | `True` locally: allows all CORS origins when `CORS_ALLOWED_ORIGINS` is unset, accepts a short key, turns on `/docs` |
| `FRONTEND_BASE_URL` | yes | Used in email links (`http://localhost:5173`) |
| `CORS_ALLOWED_ORIGINS` | prod | Comma-separated frontend origins |
| `ALLOWED_HOSTS` | prod | Comma-separated host names the API answers to (e.g. `api.example.com`); empty = any |
| `SECURE_HSTS` | prod | `True` only when served over HTTPS (adds Strict-Transport-Security) |
| `API_DOCS` | no | `True` to serve `/docs` and `/redoc` when `DEBUG=False` (default: same as `DEBUG`) |
| `EMAIL_BACKEND` | no | `smtp` (default), `console`, `file` (writes to `EMAIL_FILE_PATH`) or `memory` |
| `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` | for smtp | Gmail address and app password |
| `EMAIL_RETRY_WORKER`, `EMAIL_RETRY_INTERVAL_SECONDS` | no | Retry loop for failed emails on/off (default on) and how often it checks (default 60) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | for online payment | Use `rzp_test_...` keys locally |
| `RAZORPAY_WEBHOOK_SECRET` | prod | Secret of the webhook set in the Razorpay dashboard (`docs/DEPLOYMENT.md`). Not needed for local checkout. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | for AI chat | Without the key the assistant answers catalogue questions only (others return 503) |
| `MEDIA_ROOT` | no | Book covers folder (default `backend/media`) |
| `THROTTLE_ENABLED`, `PASSWORD_ITERATIONS` | no | Rate limits on/off (stored in the database, shared by all processes); password hash cost (default 1,200,000) |

## 3. Frontend

```powershell
cd C:\Projects\Bookstore
npm install
npm run dev                       # Next.js dev server, http://localhost:5173
```

Port 5173 is kept from the old Vite setup, so the backend's CORS and email links (`FRONTEND_BASE_URL`) need no change.

| Variable (optional `.env.local`) | Purpose |
|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | Backend API root. Default `http://127.0.0.1:8000/api/`. Also used to build image URLs. Read at build time. |

## 4. Daily start (2 terminals)

1. `cd backend; .venv\Scripts\activate; uvicorn app.main:app --reload`
2. `npm run dev`

## 5. Checks before committing

```powershell
cd backend
.venv\Scripts\python -m pytest            # 128 tests; builds and drops its own bookly_api_test database
.venv\Scripts\python -m alembic check     # models and migrations agree
cd ..
npx eslint .                              # expect 0 errors
npm run typecheck                         # TypeScript strict
npm run build
```

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `SECRET_KEY and DATABASE_URL must be set` | `backend/.env` is missing or incomplete |
| `relation "auth_user" does not exist` | Run `python -m alembic upgrade head` |
| `alembic upgrade` fails on a Django-made database | Stamp it first: `python -m alembic stamp 0001_baseline` |
| Images missing | Wrong `NEXT_PUBLIC_API_BASE_URL`, or files missing from `backend/media/products/` |
| Login says "Please verify your email" | Open the link from the verification email. With `EMAIL_BACKEND=console` or `file` the link is printed or saved locally. |
| `uvicorn` not found after moving the project | Recreate `.venv`, or run `python -m uvicorn app.main:app` |
