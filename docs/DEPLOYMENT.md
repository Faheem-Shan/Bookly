# Deployment, Docker and CI/CD

## Current state (verified 2026-12-23)

| Item | Status |
|---|---|
| Dockerfile / docker-compose | **None** in the local project or on GitHub (`Faheem-Shan/BOOKSTORE-1`) |
| CI/CD pipeline | **None.** There is no `.gitlab-ci.yml` and no `.github/workflows/`, locally or on GitHub. |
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
- **At deployment / CI stage:** one `Backend/Dockerfile` (python-slim, `pip install -r requirements.txt`, gunicorn), plus a small `docker-compose.yml` with `db` (postgres), `redis`, `web` and `worker`. Don't containerise the frontend unless the host needs it; it is a static build.

## CI/CD: recommended pipeline (not yet created)

Keep it small: test, lint and build on every push. Add deployment later. Tests need PostgreSQL but **not** Redis, SMTP or Razorpay: `settings.py` switches automatically when running `manage.py test`.

Example for GitLab (`.gitlab-ci.yml`). Adapt it to GitHub Actions if the project stays on GitHub:

```yaml
stages: [test]

backend-tests:
  stage: test
  image: python:3.12
  services: [postgres:16]
  variables:
    POSTGRES_DB: bookstore
    POSTGRES_USER: bookstore
    POSTGRES_PASSWORD: bookstore
    DATABASE_URL: postgres://bookstore:bookstore@postgres:5432/bookstore
    SECRET_KEY: ci-only-not-secret-key-0123456789abcdefghijklmnopqrstuvwxyz
    DEBUG: "False"
  script:
    - cd Backend
    - pip install -r requirements.txt
    - python manage.py check
    - python manage.py makemigrations --check --dry-run
    - python manage.py test

frontend:
  stage: test
  image: node:22
  script:
    - npm ci
    - npx eslint .
    - npm run build
```

When should you add it? Add this test-only pipeline as soon as the project is under git: it is cheap and protects the audited fixes. Add the deploy stage, Docker images and environment secrets in the final deployment phase.
