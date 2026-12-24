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
| Django → FastAPI history; Next.js plan | `docs/MIGRATION.md` |
| Coding and Git rules (for humans too) | `CONTRIBUTING.md` |
| How to review a PR (passes, severity, note format) | `CODEX.md` |
| Known bugs, open issues, test evidence | `.audit/BOOKSTORE_COMPLETE_QA_AUDIT_REPORT.md` |

## 1. Project overview

BookStore ("Bookly") is an online bookshop. Customers browse and search books, use a wishlist and cart, and check out with Cash on Delivery or Razorpay. Admins manage books, categories, orders and users from an in-app admin panel.

| Part | Technology |
|---|---|
| Frontend | **Next.js 16** (App Router) + **TypeScript** (strict), React 19, Tailwind CSS 4, axios, react-hot-toast, recharts. It replaced the Vite + React Router SPA on 2026-12-24. |
| Backend | **FastAPI** (Python 3.14), SQLAlchemy 2, Alembic, uvicorn. It replaced the original Django backend on 2026-12-24. |
| Database | PostgreSQL (`bookly` locally) via `DATABASE_URL` |
| Auth | JWT (HS256) with refresh rotation and a blacklist; email verification; blocked users rejected on every request; **two-factor login (authenticator app + recovery codes) required for admins**: staff endpoints need a 2FA-checked token (`mfa` claim) |
| Payments | Razorpay: server-side order creation, HMAC signature check plus a gateway cross-check. COD is also supported. |
| Emails | SMTP (Gmail) through a PostgreSQL outbox: each email is stored, sent at once, and retried on failure (1 min → 2 h, 5 attempts) by a loop inside the API. No Redis or Celery needed |
| External services | Razorpay, Gmail SMTP, Google Gemini (AI book assistant, via LangChain) |

The frontend is at the repository root (dev server on port 5173) and the backend is in `backend/` (port 8000). They communicate only through `/api/...` JSON endpoints. Pages are client components that fetch from the API in the browser, as the old SPA did.

## 2. Project structure

```
Bookstore/
├── CLAUDE.md, CODEX.md, README.md, CONTRIBUTING.md
├── .github/workflows/  ci.yml: Backend (FastAPI tests) + Frontend (lint + build)
├── backend/            FastAPI backend
│   ├── app/            main.py + layers: routers/ → services/ → models/; schemas/, core/, database/, utils/; tests/
│   ├── alembic/        migrations (0001 baseline, 0002 ON DELETE rules, 0003 refund fields, 0004 rate-limit table, 0005 email outbox, 0006 book language, 0007 price checks, 0008 admin 2FA)
│   ├── media/          uploaded book covers (gitignored)
│   └── Dockerfile, requirements.txt, .env.example, README.md
├── docs/               Project documentation (see table above)
├── .audit/             QA audit report + tracker (evidence, issue IDs BUG-xxx)
├── src/                Next.js frontend (TypeScript)
│   ├── app/            Routes: layout.tsx (root, loads Razorpay), (shop)/ store pages with the header,
│   │                   (shop)/(customer)/ signed-in pages (cart, address, payment, my-orders, wishlist),
│   │                   (auth)/ login, signup, password, verify; admin/ panel (guarded layout + sidebar)
│   ├── components/     layout/ (AppShell, Header, Footer), books/, cart/, admin/, common/ (ProtectedRoute, Title, BookAssistant)
│   ├── services/       api.ts (axios client: base URL, JWT header, token refresh) + one typed file per area
│   ├── context/        AuthContext (user/session), CartContext (cart + wishlist)
│   ├── types/          TypeScript shapes of the API responses
│   ├── utils/          slug.ts (book URLs), media.ts (image URLs)
│   └── assets/         Images imported by components (hero background, logo, avatar), home categories (data.ts)
├── public/             Static files served as-is: images/ (login picture, categories/ WebP tiles), videos/ (hero), favicon
└── .next/              Build output (generated; do not edit)
```

## 3. Coding standards (the owner's preferences: follow them strictly)

- Write **simple, readable code**. Prefer the straightforward solution over a clever one.
- **No overengineering:** no new layers, base classes or abstractions unless they remove real duplication.
- Keep functions small and focused, and use meaningful names.
- **Backend layers** (`backend/app/`):
  - endpoints only in `routers/`
  - business rules and database work in `services/`
  - request validation and response JSON in `schemas/`
  - tables in `models/`
  - routers never query the database for business rules; services never build HTTP responses
  - add a file to a layer only when a module needs it (no empty placeholders)
- **Reuse before you write:**
  - Backend:
    - `ApiError` (`utils/exceptions.py`) for every error response
    - `get_current_user` / `get_optional_user` / `require_staff` / `throttle` (`core/dependencies.py`)
    - `money` / `iso` / `media_url` (`utils/helpers.py`)
    - the checkout helpers in `services/order_service.py`
    - the fixtures in `app/tests/conftest.py`
  - Frontend:
    - the functions in `src/services/*.service.ts` for every API call (pages never call axios directly)
    - the types in `src/types/` for API data (no `any`)
    - `errorMessage()` / `errorData()` (`services/api.ts`) to show backend errors
    - `getMediaUrl()` for every image URL
    - `createBookSlug()` for book links
- **Keep the API contract:** responses keep the shapes in `docs/API.md` (DRF-style errors such as `{"error": ...}` and `{"field": ["msg"]}`), because the frontend relies on them.
- Put business rules (prices, totals, stock, permissions) on the server. The frontend only displays them.
- **Money and stock:** do it in one transaction, and lock rows with `with_for_update()`. On a rejected request, roll back before returning; never leave a partial write.
- **Other backend rules:**
  - products are soft-deleted (`is_deleted`)
  - use `logging`, never `print`
  - escape user input in HTML emails
- Never hardcode backend URLs. Use `NEXT_PUBLIC_API_BASE_URL`.
- **Colours and dark theme:** use the Tailwind colour classes (`bg-white`, `text-slate-900`, `bg-blue-600` …), never hex codes. `globals.css` maps them to the brand (blue = forest green) and swaps them for the dark theme (`class="dark"` on `<html>`, set by `ThemeToggle`). Text or buttons over a photo or video go inside `keep-light`.
- Follow React and Next.js conventions: function components and hooks, `"use client"` for anything with state or browser APIs, shared state only in the two contexts, `localStorage` only in effects or handlers, show backend error messages.
- Don't create unnecessary files, modules, dependencies or technologies. If one seems needed, explain why first.
- **Keep media small:** compress before adding images or videos (photos ≤ 1920 px, WebP or JPEG about 80%, small favicon, videos without an audio track), and don't keep files the code doesn't reference. Page-specific third-party scripts (Razorpay) load only on their page. Uploaded covers are shrunk on the server (`book_service._shrink_cover`).
- Match the existing structure. Don't move or split folders without approval.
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
   - Open a new PR only for a separate main piece of work (for example a new module) or when the owner asks.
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
   - `cd backend; .venv\Scripts\python -m pytest` (builds and drops its own `bookly_api_test` database)
   - `cd backend; .venv\Scripts\python -m alembic check` (models and migrations agree)
   - `npx eslint .`
   - `npm run typecheck`
   - `npm run build`
   - Add or extend tests in `backend/app/tests/` for every bug fixed or feature added.
6. Check for regressions in neighbouring workflows (cart → checkout → orders → admin).
7. Update the `docs/` file affected (API, database, modules).
8. Give the summary from §4.
9. **Reviewing a PR:** follow `CODEX.md` and post the review note on the PR, ending with the `Critical / Major / Minor / Info` counts. When the reviewer also wrote the change, mark it as a self-review.

Never report a test as passing unless it was actually run.
GitHub Actions (`.github/workflows/ci.yml`) runs the same backend and frontend checks on every push, so keep them passing.

## 6. Database safety

- **Never delete or overwrite existing data without approval.**
  - For experiments, use a separate database.
  - The test suite builds and drops its own `bookly_api_test`.
  - Checks that register users must use `EMAIL_BACKEND=memory`, so no real email is sent.
- **Every schema change is an Alembic migration:**
  1. Edit `app/models`.
  2. Run `alembic revision --autogenerate -m "..."`.
  3. Read and correct the generated file.
  4. Run `alembic upgrade head` and `alembic check`.
  5. Explain what it changes, whether it is reversible, and the data impact.
- Never run destructive migrations (dropping columns or tables, data rewrites) without approval.
- **Know the delete rules** (`docs/DATABASE.md`):
  - `products_product.category_id` is `RESTRICT`
  - `orders_orderitem.product_id` is `SET NULL`
  - user-owned rows `CASCADE`
- Products are soft-deleted. Never hard-delete products or categories that have books.

## 7. Docker

- **Current state:** `backend/Dockerfile` exists (python 3.14-slim, uvicorn on 8000, non-root, tests excluded). There is no Compose file. PostgreSQL runs natively.
- Docker is allowed when it helps: local services, reproducible tests, CI, deployment.
- Check for existing Docker config first and reuse it. Don't add unnecessary containers or replace the working local setup without a good reason.
- Explain any Docker command before asking the owner to run it.

## 8. Things to know before changing code

- **Settings** come from `backend/.env` (template: `backend/.env.example`). `EMAIL_BACKEND` can be `smtp`, `console`, `file` or `memory`.
- **Shipping rule:** free when the subtotal is ₹499 or more, otherwise ₹40. It lives in `backend/app/services/order_service.py` and is mirrored in the `cart`, `address` and `payment` pages (`src/app/(shop)/(customer)/`) and in the home page's "Free delivery" strip (`src/app/(shop)/page.tsx`). Change all five together.
- **Abandoned Razorpay checkout:** it leaves a PENDING order with `razorpay_order_id` set and no `razorpay_payment_id`. Lists and revenue exclude these.
- **Rate limiting** is stored in PostgreSQL (`api_rate_limit_hit`), so it holds across several backend processes.
- **Production settings:** with `DEBUG=False` the API refuses a `SECRET_KEY` under 50 characters, hides `/docs`, and needs `CORS_ALLOWED_ORIGINS` (`docs/DEPLOYMENT.md`). Tests run with `DEBUG=False`.
- **Production blockers:** none open in code. Production must set the security variables and the Razorpay webhook listed in `docs/DEPLOYMENT.md`.
- **Emails** go through `email_service` (`queue` / `_send`), never straight to SMTP, so failures are retried. A permanent failure is logged as `EMAIL FAILED`.
