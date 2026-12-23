# Bookly API (FastAPI)

The FastAPI backend that is replacing the Django one in `../Backend/`. It runs beside Django on the
same PostgreSQL database and serves identical `/api/...` endpoints. Plan and status: `../docs/MIGRATION.md`.

## Run

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8001     # docs at http://127.0.0.1:8001/docs
```

Settings come from `api/.env`, falling back to `../Backend/.env` (see `.env.example`).

## Test

```powershell
python -m pytest        # creates and drops <db>_api_test; your data is never touched
```

## Structure

| Folder | Responsibility |
|---|---|
| `app/main.py` | App setup: routers, error handlers, CORS, `/media` |
| `app/core/` | Configuration, security (passwords, tokens, JWT), dependencies |
| `app/database/` | Database connection and SQLAlchemy base |
| `app/models/` | SQLAlchemy models (Django's existing tables) |
| `app/schemas/` | Request validation and response JSON |
| `app/routers/` | API endpoints |
| `app/services/` | Business logic |
| `app/utils/` | Shared helpers and exceptions |
| `app/tests/` | Automated tests |
| `alembic/` | Database migrations (baseline only until Django is removed) |

## Docker

```powershell
docker build -t bookly-api .
docker run --rm -p 8001:8001 --env-file ..\Backend\.env bookly-api
```

The container needs `DATABASE_URL` pointing at a database it can reach (`host.docker.internal` for a database on your PC).
