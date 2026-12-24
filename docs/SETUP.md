# Local development setup (Windows / PowerShell)

Verified on Windows 11 with Python 3.14, Node 22, PostgreSQL 5432 and Docker Desktop (for Redis only).

## 1. Prerequisites

| Tool | Why |
|---|---|
| Python 3.12+ (project venv uses 3.14) | Django backend |
| Node.js 20+ / npm | React frontend |
| PostgreSQL | Database |
| Docker Desktop | Runs Redis for Celery (optional; only needed for registration and emails) |

## 2. Backend

```powershell
cd Backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env        # then fill in real values (see table below)
python manage.py migrate
python manage.py createsuperuser   # this account becomes an admin in the app
python manage.py runserver         # http://127.0.0.1:8000
```

Create the PostgreSQL database named in `DATABASE_URL` first: `CREATE DATABASE bookly;`. A copy of existing data can be loaded with `pg_dump -Fc -d <old_db> -f data.dump` then `pg_restore --no-owner -d bookly data.dump`.

**There is no working seed script:** `Backend/seed_data.py` is fully commented out. Add categories and books through the in-app admin panel (`/admin` in the frontend) or Django admin (`http://127.0.0.1:8000/admin/`).

### Backend environment variables (`Backend/.env`; template in `Backend/.env.example`)

| Variable | Required | Purpose |
|---|---|---|
| `SECRET_KEY` | yes | Django secret. Use 50+ random characters. |
| `DEBUG` | yes | `True` locally, `False` in production |
| `DATABASE_URL` | yes | `postgres://USER:PASSWORD@localhost:5432/bookly` |
| `FRONTEND_BASE_URL` | yes | Used in email links (`http://localhost:5173`) |
| `ALLOWED_HOSTS` | prod | Comma-separated (default `localhost,127.0.0.1`) |
| `CORS_ALLOWED_ORIGINS` | prod | Comma-separated frontend origins. If unset, all origins are allowed only when `DEBUG=True`. |
| `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` | for email | Gmail address and app password |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | for online payment | Use `rzp_test_...` keys locally |
| `CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND` | optional | Default `redis://127.0.0.1:6379/0` |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | for AI chat | Without the key the assistant returns 503 for non-catalogue questions |

## 3. Redis and Celery (needed for registration and all emails)

Without them, registration returns 503 after about 4 seconds, and order or reset emails aren't sent. Orders themselves still work.

```powershell
# First time only: create the Redis container
docker run -d --name bookstore-redis -p 6379:6379 redis:latest

# Every day
docker start bookstore-redis
docker exec -it bookstore-redis redis-cli ping     # expect PONG

# Celery worker (new terminal, inside Backend with venv active)
celery -A bookstore_backend worker -l info -P solo # -P solo is needed on Windows
```

## 4. Frontend

```powershell
cd C:\Projects\Bookstore
npm install
copy .env.example .env.local      # optional; the defaults work for local development
npm run dev                       # http://localhost:5173
```

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | Backend API root. Default `http://127.0.0.1:8000/api/`. Also used to build image URLs. |
| `VITE_CURRENCY` | Present in the old `.env` but **not used** by current code (prices are shown in ₹) |

## 5. Daily start (4 terminals)

1. `docker start bookstore-redis`
2. `cd Backend; venv\Scripts\activate; celery -A bookstore_backend worker -l info -P solo`
3. `cd Backend; venv\Scripts\activate; python manage.py runserver`
4. `npm run dev`

## 6. Checks before committing

```powershell
cd Backend
venv\Scripts\python manage.py check
venv\Scripts\python manage.py makemigrations --check --dry-run
venv\Scripts\python manage.py test        # 105 tests; no Redis, SMTP or Razorpay needed
cd ..
npx eslint .                              # expect 0 errors
npx vite build
```

`manage.py test` creates and destroys its own `test_bookly` database, and `python -m pytest` in `api/` uses `bookly_api_test`. Your data is never touched.

## 7. FastAPI backend (`api/`, migration in progress)

The new backend runs **next to** Django on the same database. It reads `api/.env` first, then falls back to `Backend/.env`, so `SECRET_KEY` and `DATABASE_URL` are shared and tokens work on both backends.

```powershell
cd api
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8001    # http://127.0.0.1:8001/docs
python -m pytest                             # tests in app/tests; creates and drops <db>_api_test
```

Optional `api/.env` overrides: `EMAIL_BACKEND` (`smtp`, `console` or `memory`), `PASSWORD_ITERATIONS`, `CORS_ALLOWED_ORIGINS`, `THROTTLE_ENABLED`. The React app still uses Django until the switch-over (`docs/MIGRATION.md`).

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `ValueError: SECRET_KEY is not set` / `DATABASE_URL is not set` | `Backend/.env` is missing or incomplete |
| Registration returns 503 | Redis or the Celery worker isn't running |
| Images missing | Wrong `VITE_API_BASE_URL`, or files not present in `Backend/media/products/` |
| Login says "Please verify your email" | Open the link from the verification email. If no email arrives, check the Celery worker log for SMTP errors. |
