# Migration: Django → FastAPI, then React → Next.js

The owner decided on 2026-12-23 to move the backend to FastAPI, then the frontend to Next.js. The rules:
- **Move one module at a time.**
- **Keep both backends running on the same database until the switch-over.**
- **Keep the API identical**, so the React app works with either backend.

## Status

| Phase | Module | FastAPI code | Status |
|---|---|---|---|
| 1 | M01 Accounts & authentication | `routers/auth.py`, `services/auth_service.py`, `core/security.py` | **Done** (35 pytest tests) |
| 2 | M02 Catalogue & discovery (incl. AI assistant) | `routers/books.py`, `routers/ai.py`, `services/book_service.py`, `services/ai_service.py` | **Done** (25 pytest tests; 16/16 responses identical to Django on the same data) |
| 2 | M03 Cart & wishlist | `routers/cart.py`, `routers/wishlist.py`, `services/cart_service.py` | **Done** (16 pytest tests; an 18-step cart/wishlist sequence identical to Django) |
| 2 | M04 Checkout & orders | `routers/orders.py`, `services/order_service.py`, `services/email_service.py` | **Done** (16 pytest tests; an 8-step COD/history sequence identical to Django) |
| 2 | M05 Payments (Razorpay) | `routers/payments.py`, `services/payment_service.py`, `schemas/payment.py` | **Done** (17 pytest tests; an 8-step create/verify sequence identical to Django with a mocked gateway; one real Razorpay test-mode order) |
| 2 | M06 Administration | `routers/admin.py`, `services/admin_service.py`, `schemas/admin.py` | **Done** (17 pytest tests; a 27-step admin sequence identical to Django) |
| 2 | Switch-over: React → FastAPI; delete `Backend/`; `alembic stamp 0001_baseline` (done for local `bookly`; repeat on any other database); first migration replaces Django's 13 foreign keys with the `ON DELETE` rules in `app/models` (Django enforced them in Python) | — | Not started |
| 3 | Next.js frontend replaces `src/` | — | Not started |

All paths above are under `api/app/`.

## FastAPI folder structure (`api/`)

Layered: each layer only calls the one below it.

| Folder | Responsibility | Files |
|---|---|---|
| `app/main.py` | Creates the app; registers routers, error handlers, CORS, `/media` | — |
| `app/routers/` | HTTP endpoints only: read the request, call a service, return a schema | `auth`, `books`, `ai`, `cart`, `wishlist`, `orders`, `payments`, `admin` |
| `app/services/` | Business rules and database work | `auth_service`, `book_service`, `ai_service`, `cart_service`, `order_service`, `payment_service`, `admin_service`, `email_service` |
| `app/schemas/` | Input validation and the JSON shape of responses (DRF-compatible) | `user`, `book`, `cart`, `order`, `payment`, `admin` |
| `app/models/` | SQLAlchemy models mapped onto Django's existing tables | `user`, `book`, `cart`, `order` |
| `app/core/` | Settings, security (passwords, tokens, JWT), shared dependencies | `config`, `security`, `dependencies` |
| `app/database/` | Engine, session, declarative base | `connection`, `base` |
| `app/utils/` | `ApiError` and formatting helpers | `exceptions`, `helpers` |
| `app/tests/` | pytest suite (isolated `<db>_api_test` database) | one file per module + `test_compat.py` |
| `alembic/`, `alembic.ini` | Migrations: only the `0001_baseline` (no-op) until the switch-over | `env.py`, `versions/0001_baseline.py` |
| `Dockerfile`, `.dockerignore` | Container image (non-root, tests excluded) | — |
| `.env.example`, `README.md` | Settings template; how to run, test and build | — |

There is no `models/payment.py`: Razorpay fields live on `Order`.

**Alembic and the schema:** the models match Django's tables column for column. This was checked read-only with Alembic's comparison on the e2e database. Until the switch-over, Django's migrations own the schema: never run `alembic upgrade` or `--autogenerate` against a real database. The local `bookly` database is already **stamped at `0001_baseline`** (`alembic current` shows `0001_baseline (head)`), so Alembic is ready to take over. `alembic/env.py` never proposes dropping tables, indexes or unique constraints that exist only in the database (Django's). At the switch-over `Backend/` (Django) is deleted and `api/` can be renamed to `backend/`.

**Request bodies** are read as plain dicts and validated in `schemas/`, not as Pydantic models. This is deliberate: the API must return Django REST framework's exact 400 error shapes, which the React (later Next.js) app relies on. Pydantic request models can be adopted after the switch-over if the frontend is updated at the same time.

## Planned Next.js structure (phase 3)

Phase 3 ports the existing pages 1:1 first (same look, same URLs such as `/shop`, `/product/<slug>`, `/my-orders`), then improves the design in follow-up PRs. Planned layout, with only folders the app needs:

| Folder | Holds | From today's `src/` |
|---|---|---|
| `app/` | Routes and layouts: `/`, `shop`, `shop/[category]`, `product/[slug]`, `cart`, `address`, `payment`, `my-orders`, `wishlist`, `profile`, `contact`, auth pages (`login`, `signup`, `forgot-password`, `reset-password`, `verify-email`), `admin/*` | `pages/`, `Admin/`, `App.jsx` routes |
| `components/` | `layout/` (Header, Footer, Navbar), `books/` (Item, Categories, Hero), `cart/` (CartTotal), `admin/` (Sidebar, Layout), `common/` (Title, ProtectedRoute, BookAssistant) | `components/`, `Admin/AdminSidebar.jsx` |
| `services/` | `api.ts` (the axios client with token refresh) + one file per area (`auth`, `book`, `cart`, `order`, `payment`, `admin`) | `api/axios.js` + calls now inline in pages |
| `context/` | `AuthContext`, `CartContext` | `context/` |
| `lib/`, `utils/` | `media.ts` (image URLs), `slug.ts` (book links) | `utils/` |
| `types/` | Only if TypeScript is adopted (decision for phase 3) | — |
| `hooks/` | Only when a hook is shared by several pages | — |

## How the two backends coexist

| | Django (`Backend/`, port 8000) | FastAPI (`api/`, port 8001) |
|---|---|---|
| Database | same PostgreSQL | same PostgreSQL (SQLAlchemy models map Django's tables) |
| Schema owner | **Django migrations**, until the switch-over | none: never adds columns or tables |
| `SECRET_KEY` | `Backend/.env` | the same value (falls back to `Backend/.env`) |
| Passwords | `pbkdf2_sha256` | the same format: verifies Django hashes, writes hashes Django accepts |
| JWT | simplejwt: HS256, claims `token_type`, `exp`, `iat`, `jti`, `user_id` (string) | the same. Tokens from either backend work on the other. |
| Refresh blacklist | `token_blacklist_*` tables | the same tables, so logging out on one backend revokes on both |
| Reset / verification links | `PasswordResetTokenGenerator` (+ verification salt) | the same algorithm, so a link emailed by either backend works on either |
| Emails | Celery + Redis | sent over SMTP: verification during the request; reset and order confirmation after the response (FastAPI background task). No Redis needed |
| Book covers | `Backend/media/` served at `/media/` | the same folder (`MEDIA_ROOT`), served at `/media/`; uploads use Django's naming rule |

Compatibility is pinned by `api/app/tests/test_compat.py`, using values generated by Django, and was checked live on 2026-12-23: FastAPI logged in a Django-created user, and each backend accepted the other's access token.

## Rules for every migration PR

- One module per PR: `feat(M0x): <module> on FastAPI`.
- The module's Django tests are ported to pytest first; they are the checklist.
- Same URLs, request bodies, status codes and JSON as `docs/API.md`. Differences are bugs.
- No schema changes until the switch-over. If one is unavoidable, it goes in as a Django migration.

## Required CI checks (Settings → Rules → Rulesets → main)

| When | Required checks |
|---|---|
| Now | `Backend (Django tests)`, `Frontend (lint + build)` |
| After the `API (FastAPI tests)` job has run on `main` | add `API (FastAPI tests)` |
| After the switch-over (Django deleted) | remove `Backend (Django tests)` |
| Phase 3 | the frontend job builds Next.js; same check name |

## Known differences (intentional)

- **Cart item order:** Django returns cart lines in no guaranteed order (its query has no ORDER BY, so the order can change after an update). FastAPI always returns them in the order they were added.

- **Throttling** is in memory per process (login/register/reset: 10 per minute per IP). Move it to Redis before running several API processes.
- **Category delete:** the database has no `ON DELETE` rules (Django enforces them in Python), so `admin_service.delete_category` does Django's cleanup explicitly: order items keep their history (`product` → NULL), and the deleted books' cart and wishlist rows are removed.
- **Registration email failure** returns 503 and saves nothing. Django created the user, then deleted it; the result is the same.
