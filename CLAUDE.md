# CLAUDE.md — BookStore (Bookly)

Instructions for Claude when working on this project. Detailed references live in `docs/`. Read the relevant one before changing a module.

| Need | Read |
|---|---|
| How the pieces fit together | `docs/ARCHITECTURE.md` |
| Which module owns what | `docs/MODULES.md` |
| Models, relationships, migrations | `docs/DATABASE.md` |
| Endpoints and payloads | `docs/API.md` |
| Running locally, env vars | `docs/SETUP.md` |
| Production, Docker, CI/CD | `docs/DEPLOYMENT.md` |
| Django → FastAPI → Next.js migration plan and status | `docs/MIGRATION.md` |
| Coding and Git rules (for humans too) | `CONTRIBUTING.md` |
| How to review a PR (passes, severity, note format) | `CODEX.md` |
| Known bugs, open issues, test evidence | `.audit/BOOKSTORE_COMPLETE_QA_AUDIT_REPORT.md` |

## 1. Project overview

BookStore ("Bookly") is an online bookshop. Customers browse and search books, use a wishlist and cart, and check out with Cash on Delivery or Razorpay. Admins manage books, categories, orders and users from an in-app admin panel.

| Part | Technology |
|---|---|
| Frontend | React 19 SPA, Vite 7, React Router 7, Tailwind CSS 4, axios, react-hot-toast, recharts |
| Backend | **Django 6 + Django REST Framework** (not FastAPI) |
| Database | PostgreSQL via `DATABASE_URL` |
| Auth | JWT (djangorestframework-simplejwt) with refresh rotation and blacklist; email verification |
| Payments | Razorpay: server-side order creation and HMAC signature verification. COD is also supported. |
| Background jobs | Celery with a Redis broker (all emails) |
| External services | Razorpay, Gmail SMTP, Google Gemini (AI book assistant, via LangChain) |

The frontend is at the repository root; the Django project is in `Backend/`. They communicate only through `/api/...` JSON endpoints.

## 2. Project structure

```
Bookstore/
├── CLAUDE.md, README.md, CONTRIBUTING.md
├── .github/workflows/  ci.yml: GitHub Actions (backend tests, frontend lint + build)
├── api/                FastAPI backend (migration from Django in progress; all modules M01–M06 done; switch-over next) — see docs/MIGRATION.md
│   ├── app/            main.py + layers: routers/ → services/ → models/; schemas/, core/, database/, utils/; tests/ (pytest)
│   ├── alembic/        migrations (baseline only until Django is removed: never upgrade a real DB yet)
│   └── Dockerfile, .env.example, README.md
├── docs/                 Project documentation (see table above)
├── .audit/               QA audit report + tracker (evidence, issue IDs BUG-xxx)
├── index.html            Vite entry; loads Razorpay checkout.js
├── src/                  React frontend
│   ├── api/axios.js      Single API client: base URL, JWT header, auto token refresh
│   ├── context/          AuthContext (user/session), CartContext (cart + wishlist)
│   ├── pages/            Customer pages (Shop, ProductDetails, Cart, AddressForm, Payment, MyOrders, ...)
│   ├── Admin/            Admin panel pages (dashboard, products, categories, orders, users, stats)
│   ├── components/       Shared UI (Header, Footer, Item card, ProtectedRoute, BookAssistant, ...)
│   ├── utils/            slug.js (book URLs), media.js (image URLs)
│   └── assets/           Images, videos, static home-page categories (data.jsx)
├── public/               Static files served as-is
├── dist/                 Build output (generated; do not edit)
└── Backend/
    ├── bookstore_backend/  settings.py, urls.py, celery.py, test_utils.py
    ├── accounts/           Users, profiles, auth, email verification, password reset
    ├── products/           Categories, books, catalogue API (search/filter/sort)
    ├── cart/               Cart API
    ├── wishlist/           Wishlist API
    ├── orders/             Checkout (COD + Razorpay), order history, order emails
    ├── admin_panel/        Admin-only APIs (dashboard, users, orders, products, categories)
    ├── ai_assistant/       /api/ai/chat/ book assistant
    ├── media/              Uploaded book covers (gitignored)
    └── requirements.txt
```

## 3. Coding standards (the owner's preferences: follow them strictly)

- Write **simple, readable code**. Prefer the straightforward solution over a clever one.
- **No overengineering:** no new layers, base classes, services or abstractions unless they remove real duplication.
- Keep functions small and focused, and use meaningful names.
- **Reuse before you write.** Use the existing helpers:
  - `src/api/axios.js` for every API call
  - `getMediaUrl()` from `src/utils/media.js` for every image URL
  - `createBookSlug()` from `src/utils/slug.js` for book links
  - `parse_product_id()` from `cart/views.py`
  - checkout helpers in `orders/views.py`
  - `bookstore_backend/test_utils.py` in tests
- Never hardcode backend URLs. Use `VITE_API_BASE_URL`.
- **FastAPI (`api/`) layers:** endpoints only in `routers/`, business rules and database work in `services/`, request validation and response JSON in `schemas/`, tables in `models/`. Routers never query the database directly for business rules; services never build HTTP responses. Add a file to a layer only when a module needs it (no empty placeholders).
- Put backend business rules (prices, totals, stock, permissions) on the server. The frontend only displays them.
- Follow Django/DRF conventions:
  - serializers for validation
  - `transaction.atomic()` plus `select_for_update()` for stock or money
  - soft delete (`is_deleted`) for products
  - `logging`, never `print`
- Follow React conventions: function components and hooks, shared state only in the two contexts, show backend error messages (`err.response?.data?.error`).
- Don't create unnecessary files, modules, dependencies or technologies. If one seems needed, explain why first.
- Match the existing structure. Don't move or split apps or folders without approval.
- Don't touch unrelated files. Don't reformat whole files.

## 4. Git / GitHub workflow (very important)

Repository: https://github.com/Faheem-Shan/Bookly (public, branch `main`). The older `BOOKSTORE-1` repo is superseded. Pull requests (PRs) on GitHub are the equivalent of GitLab merge requests (MRs).

**Rules**
1. **Never push to `main`** and **never merge.** The owner reviews and merges every PR.
2. Work on a branch, commit, run the checks, then push **that branch only** to `origin`.
3. **Never log in, authenticate or change Git credentials.** Use only what is already configured on the machine.
4. **Opening the PR:**
   - If the GitHub CLI is installed and logged in (`gh auth status`), create the PR with `gh pr create` using the title and description below.
   - Otherwise give the owner the link `https://github.com/Faheem-Shan/Bookly/compare/main...<branch>?expand=1` plus the exact title and description to paste.
5. **PR numbers** (`#1`, `#2`, ...) are assigned by GitHub. Never invent or promise a number; report the real one after the PR exists.
6. **One PR per development task. Don't open extra PRs for small changes.**
   - Docs updates, CI changes the task needs, small fixes and review fixes go into the **same** branch/PR as the task, as separate commits.
   - Open a new PR only for a separate main piece of work (for example the next module, M02, M03, …) or when the owner asks.
7. Never claim something was pushed, opened or merged unless it actually was.

**Naming** (module codes from `docs/MODULES.md`):

| Code | Module |
|---|---|
| M01 | Accounts & authentication |
| M02 | Catalogue & discovery (incl. AI assistant) |
| M03 | Cart & wishlist |
| M04 | Checkout & orders |
| M05 | Payments (Razorpay) |
| M06 | Administration |

| Thing | Format | Example |
|---|---|---|
| PR title / commit subject | `type(scope): summary` | `feat(M05): Razorpay webhook and refunds` |
| Branch | `type/scope-short-name` | `feat/M05-razorpay-webhook` |

- **Types:** `feat`, `fix`, `docs`, `chore`, `ci`, `refactor`, `test`.
- **Scopes:** `M01`–`M06`, or `repo` (project-wide), `deps`, `ci`.

**PR description template:** Summary · Module(s) · Files changed · Issues (`BUG-xxx` from `.audit/`) · Tests run and results · Migration / deployment notes.

**End every development task with:**
- Files modified (paths)
- Features or bugs changed (use `BUG-xxx` IDs when relevant)
- Tests executed, and whether they passed (real results only)
- Branch name and commit(s) pushed
- The PR: its real number if created, or the compare link with title and description
- Anything the owner must do (review, merge, settings)

## 5. Development workflow

1. Read the existing implementation and the relevant `docs/` file.
2. Identify the affected module (`docs/MODULES.md`) and files.
3. For substantial changes, explain the approach before implementing.
4. Implement with the existing architecture and simple code.
5. Test:
   - `cd Backend; venv\Scripts\python manage.py test`
   - `npx eslint .`
   - `npx vite build`
   - Add or extend tests in the app's `tests.py` for every bug fixed or feature added.
6. Check for regressions in neighbouring workflows (cart → checkout → orders → admin).
7. Update the `docs/` file affected (API, database, modules).
8. Give the summary from §4.
9. **Reviewing a PR:** follow `CODEX.md` and post the review note on the PR, ending with the `Critical / Major / Minor / Info` counts. When the reviewer also wrote the change, mark it as a self-review.

Never report a test as passing unless it was actually run.
GitHub Actions (`.github/workflows/ci.yml`) runs the same backend and frontend checks on every push, so keep them passing.

## 6. Database safety

- Never delete or overwrite existing data without approval. Use a separate database for experiments; `manage.py test` already creates its own `test_bookly` database (FastAPI tests: `bookly_api_test`).
- Never run destructive migrations (dropping columns or tables, data rewrites) without approval.
- Before a schema change, check relationships in `docs/DATABASE.md`. Watch out for `Product.category` being `CASCADE`, and `OrderItem.product` being `SET_NULL`.
- Explain every new migration: what it changes, whether it is reversible, and the data impact. Run `makemigrations --check` afterwards.
- Products are soft-deleted. Never hard-delete products or categories that have books.

## 7. Docker

- **Current state:** there is no Dockerfile and no Compose file. Redis runs as a single container started by hand (`docker start bookstore-redis`; see `docs/SETUP.md`). PostgreSQL runs natively.
- Docker is allowed when it helps: local services (Redis, Postgres), reproducible tests, CI.
- Check for existing Docker config first and reuse it. Don't add unnecessary containers or replace the working local setup without a good reason.
- Explain any Docker command before asking the owner to run it.

## 8. Things to know before changing code

- Registration and all emails need **Redis and a Celery worker** running (`celery -A bookstore_backend worker -l info -P solo`). Tests don't: they run tasks inline and use an in-memory email backend.
- Shipping rule: free when the subtotal is ₹499 or more, otherwise ₹40. It lives in `orders/views.py` and is mirrored in `Cart.jsx`, `AddressForm.jsx` and `Payment.jsx`. Change all four together.
- An abandoned Razorpay checkout leaves a PENDING order with `razorpay_order_id` set and no `razorpay_payment_id`. Lists and revenue exclude these.
- Open production blockers (webhook, refunds, security settings, CI) are tracked in `.audit/`.
