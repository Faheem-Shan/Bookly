# Migration: Django → FastAPI (done), then React → Next.js (planned)

The owner decided on 2026-12-23 to move the backend to FastAPI, then the frontend to Next.js.

## Backend: complete

| Phase | Work | PR | Evidence |
|---|---|---|---|
| 1 | M01 Accounts & authentication | #3 | 35 pytest tests; Django-generated hashes and tokens verified; tokens accepted across both backends |
| 2 | M02 Catalogue & AI assistant | #4 | 16/16 responses identical to Django on the same data |
| 2 | M03 Cart & wishlist | #5 | 18-step sequence identical to Django |
| 2 | M04 Checkout & orders (+ CI runs once per push) | #6 | 8-step sequence identical to Django; double-submit race fixed |
| — | Layered folder structure, Alembic baseline, Dockerfile | #6, #7 | No behaviour change; comparisons re-run |
| 2 | M05 Payments (Razorpay) | #8 | 8-step sequence identical to Django (mocked gateway); one real test-mode order |
| 2 | M06 Administration | #9 | 27-step sequence identical to Django |
| 2 | **Switch-over** | this PR | See below |

**Switch-over (2026-12-24):**
1. **FastAPI made self-contained:** its own `.env` and `media/`, port 8000, so the React app needed no URL change.
2. **Browser test:** the real React app against FastAPI passed **23/23 steps**: accounts, shop, cart, COD, a Razorpay test-mode order, my orders, the whole admin panel, and blocking. The server log showed **0 errors** in 176 requests.
3. **Alembic took over the schema:**
   - `0001_baseline` creates all tables on an empty database; Django-made databases are stamped at it instead
   - `0002_database_delete_rules` adds the `ON DELETE` rules that Django had enforced only in Python
   - the local `bookly` database was upgraded to head with no data change
4. **Django removed:** `Backend/` was deleted (it's still in git history) and `api/` was renamed to `backend/`.
5. **CI updated:**
   - one `Backend (FastAPI tests)` job: migrations build an empty database, `alembic check` confirms they match the models, then pytest runs
   - the Django job was removed

## What stayed the same for users

- The same URLs, request bodies, status codes and JSON for every endpoint, including DRF-style errors.
- Existing users kept their passwords (same PBKDF2 hash format). Tokens issued before the switch remain valid until they expire.
- Existing data needed no conversion: the table names were kept.

## Intentional differences from Django

- **Cart item order:** FastAPI returns cart lines in the order they were added. Django's order was undefined.
- **Checkout double submit:** two simultaneous COD checkouts place one order. Django could create two.
- **Category delete:** the database has `RESTRICT` on books → category (Django: CASCADE), so a category with books can never be deleted by accident.
- **Emails:** sent with SMTP in the request (verification) or as background tasks after the response (reset, order, status). There's no Celery/Redis, and **no automatic retry** (see `docs/DEPLOYMENT.md`).
- **Rate limits:** in memory, per process.

## Frontend: Next.js (phase 3, planned)

Phase 3 first ports the existing pages 1:1 (same look, same URLs such as `/shop`, `/product/<slug>`, `/my-orders`), then improves the design in follow-up PRs. Planned layout, with only the folders the app needs:

| Folder | Holds | From today's `src/` |
|---|---|---|
| `app/` | Routes and layouts: `/`, `shop`, `shop/[category]`, `product/[slug]`, `cart`, `address`, `payment`, `my-orders`, `wishlist`, `profile`, `contact`, auth pages (`login`, `signup`, `forgot-password`, `reset-password`, `verify-email`), `admin/*` | `pages/`, `Admin/`, `App.jsx` routes |
| `components/` | `layout/` (Header, Footer, Navbar), `books/` (Item, Categories, Hero), `cart/` (CartTotal), `admin/` (Sidebar, Layout), `common/` (Title, ProtectedRoute, BookAssistant) | `components/`, `Admin/AdminSidebar.jsx` |
| `services/` | `api.ts` (the axios client with token refresh) + one file per area (`auth`, `book`, `cart`, `order`, `payment`, `admin`) | `api/axios.js` + calls now inline in pages |
| `context/` | `AuthContext`, `CartContext` | `context/` |
| `lib/`, `utils/` | `media.ts` (image URLs), `slug.ts` (book links) | `utils/` |
| `types/` | Only if TypeScript is adopted (decision for phase 3) | — |
| `hooks/` | Only when a hook is shared by several pages | — |

The frontend CI job will build Next.js under the same check name, `Frontend (lint + build)`.
