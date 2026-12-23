# Deployment, Docker and CI/CD

## Current state (verified 2026-12-23)

| Item | Status |
|---|---|
| Dockerfile / docker-compose | **None** in the local project or on GitHub (`Faheem-Shan/Bookly`) |
| CI/CD pipeline | **GitHub Actions: `.github/workflows/ci.yml`** (tests + lint + build; no deployment stage yet). Both jobs were run in Linux containers before commit and passed. |
| Hosting hints in code | `ALLOWED_HOSTS` always adds `.onrender.com`; `gunicorn` and `whitenoise` are in `requirements.txt`. This suggests Render was planned. No deployment config exists. |
| Production readiness | **Not ready.** See the blockers below and `.audit/BOOKSTORE_COMPLETE_QA_AUDIT_REPORT.md` §12. |

## Production blockers (must do before going live)

1. **Security settings:**
   - `DEBUG=False`
   - a new 50+ character `SECRET_KEY`
   - `ALLOWED_HOSTS` and `CORS_ALLOWED_ORIGINS` set
   - behind HTTPS: `SECURE_SSL_REDIRECT`, `SECURE_HSTS_SECONDS`, `SESSION_COOKIE_SECURE`, `CSRF_COOKIE_SECURE` and `SECURE_PROXY_SSL_HEADER`
   - `manage.py check --deploy` currently shows 6 warnings
2. **Razorpay:** add a signed webhook (`payment.captured`) and a refund action. Swap in live keys.
3. **A Redis instance and a running Celery worker.**
4. **Static and media:** run `collectstatic` at build time (WhiteNoise serves `/static/`). Serve `/media/` from object storage or the web server. Django serves it today, which is only suitable for development.
5. **Version control and CI** (below).

## What a deployment needs

| Process | Command |
|---|---|
| Web | `gunicorn bookstore_backend.wsgi:application` (run in `Backend/`) |
| Worker | `celery -A bookstore_backend worker -l info` |
| Release step | `python manage.py migrate --noinput && python manage.py collectstatic --noinput` |
| Frontend | `npm ci && npm run build` with `VITE_API_BASE_URL=https://<api-host>/api/`, then serve `dist/` as a static site with an SPA fallback to `index.html` |
| Services | PostgreSQL, Redis |

## Docker: recommendation

Docker isn't required by any existing pipeline, because none exists. The local setup works (native Postgres plus one Redis container).

Add Docker only when it pays off:
- **Now (optional):** nothing. The single `docker run` for Redis in `docs/SETUP.md` is enough.
- **FastAPI image:** `api/Dockerfile` exists (python 3.14-slim, uvicorn on 8001, non-root user, tests excluded). It was built and checked on 2026-12-23. Build with `docker build -t bookly-api api`.
- **At deployment:** add a small `docker-compose.yml` with `db` (postgres), `redis` and `api`. Don't containerise the frontend unless the host needs it; it is a static build.

## CI/CD

`.github/workflows/ci.yml` runs once on every push, to any branch. A pull request shows the results for its head commit, so its checks are already done when it is opened:

| Job | Steps |
|---|---|
| `backend` | Python 3.14 + a PostgreSQL 16 service → `pip install` → `manage.py check` → `makemigrations --check` → `manage.py test` |
| `api` | Python 3.14 + a PostgreSQL 16 service → `pip install -r api/requirements.txt` → `python -m pytest` |
| `frontend` | Node 22 → `npm ci` → `npx eslint .` → `npm run build` |

- **Docker:** only used as GitHub's PostgreSQL service container. No Dockerfile is needed.
- **Secrets:** none required. The workflow uses throwaway CI-only values; tests switch off Redis, SMTP and Razorpay automatically.
- **Not included yet:** deployment, Docker images, production secrets. Add these in the final deployment phase.
- **After the first green run:** in GitHub go to Settings → Branches and add a rule requiring both CI jobs to pass before merging into `main`.
