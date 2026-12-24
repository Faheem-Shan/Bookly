# Migration: Django → FastAPI, then React (Vite) → Next.js + TypeScript (both done)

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

## Frontend: Next.js + TypeScript (done, 2026-12-24)

The Vite + React Router SPA was ported **1:1** to the Next.js 16 App Router with TypeScript in strict mode. The pages look and behave the same: same URLs, markup, Tailwind classes, texts and API calls. Design improvements come in later, separate PRs.

| Before (Vite) | After (Next.js) |
|---|---|
| `index.html`, `src/main.jsx`, `src/App.jsx` routes | `src/app/layout.tsx` + folder routes; route groups `(shop)`, `(shop)/(customer)`, `(auth)`, `admin/` |
| `src/pages/*.jsx`, `src/Admin/*.jsx` | `page.tsx` files under `src/app/` (ProductDetails is a shared component used by two routes) |
| `src/api/axios.js`, API calls inside pages | `src/services/api.ts` + one typed file per area; pages call those functions |
| — | `src/types/` (shapes of every API response) |
| `ProtectedRoute` with `<Outlet>` | `components/common/ProtectedRoute.tsx` used by the customer and admin layouts; waits for `useAuth().ready` |
| `VITE_API_BASE_URL` | `NEXT_PUBLIC_API_BASE_URL` (read at build time) |
| Route state from the address page to payment | `sessionStorage` (`bookly-checkout-address`), which the payment page already used as a fallback |
| Razorpay `<script>` in `index.html` | `next/script` in the root layout |
| Videos imported from `src/assets/videos` | `public/videos/` |
| Vite dev server, port 5173 | `next dev -p 5173` (same port, so no backend CORS or email-link change) |

**Removed in the port:** the large commented-out old versions inside many components, the unused prototype files (`Navbar`, `Mainlayout`, `AdminLogin`, `ShopContext`) and the unused `dummyBooks` list.

**Evidence:**
- `eslint .`: 0 errors, 0 warnings.
- `tsc --noEmit` (strict): 0 errors.
- `next build`: all 25 routes built.
- Browser run of the real site against FastAPI on the throwaway `bookstore_e2e` database: **23/23 steps**, covering browse, search, category, product page, signup with email verification, password reset, cart, COD, a Razorpay test-mode order, my orders, wishlist, token refresh, the whole admin panel, blocking, the route guards and logout. The server log showed 0 errors.

**Known gaps, unchanged from the React app:**
- The home page's "Popular choice" panel only looks at the 8 newest books. It should ask the API for popular books.
- The admin order "View Details" box shows address line, state and phone fields that `/api/admin/orders/` doesn't return.
- Images use plain `<img>`, not `next/image`. Server-rendering the book pages, for search engines, is a later step.
