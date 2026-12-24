# Bookly backend (FastAPI)

Serves every `/api/...` endpoint of the bookshop: accounts, catalogue, AI assistant, cart, wishlist, orders, Razorpay payments and admin. Endpoint reference: `../docs/API.md`.

## Run

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env            # fill in real values
python -m alembic upgrade head    # create/update the tables
uvicorn app.main:app --reload     # http://127.0.0.1:8000 ; docs at /docs
```

## Test

```powershell
python -m pytest            # builds and drops bookly_api_test; your data is never touched
python -m alembic check     # models and migrations agree
```

## Structure

| Folder | Responsibility |
|---|---|
| `app/main.py` | App setup: routers, error handlers, CORS, `/media` |
| `app/core/` | Configuration, security (passwords, tokens, JWT), dependencies |
| `app/database/` | Database connection and SQLAlchemy base |
| `app/models/` | SQLAlchemy models |
| `app/schemas/` | Request validation and response JSON |
| `app/routers/` | API endpoints |
| `app/services/` | Business logic |
| `app/utils/` | Shared helpers and exceptions |
| `app/tests/` | Automated tests |
| `alembic/` | Database migrations (`docs/DATABASE.md`) |

## Docker

```powershell
docker build -t bookly-api .
docker run --rm -p 8000:8000 --env-file .env bookly-api
```

The container needs a `DATABASE_URL` it can reach (`host.docker.internal` for a database on your PC).
