# Architecture

```
Browser ← Next.js (next dev / next start, :5173; pages are client components)
   │  axios (src/services/) → NEXT_PUBLIC_API_BASE_URL (default http://127.0.0.1:8000/api/)
   │  Authorization: Bearer <access JWT>
   ▼
FastAPI (backend/, uvicorn :8000) ──── PostgreSQL "bookly" (SQLAlchemy 2; schema via Alembic)
   │
   ├── Gmail SMTP via the email_outbox table (sent at once; failures retried by a loop in the API)
   ├── Razorpay API (order.create / order.fetch / payment.fetch)
   ├── Google Gemini via LangChain (AI assistant)
   └── /media/ book covers (backend/media, served by FastAPI)

The payment page also loads https://checkout.razorpay.com/v1/checkout.js (about 1.5 MB, so only there)
```

## Frontend

- **Entry and routing.** Next.js App Router, folder-based routes in `src/app/`. The root `layout.tsx` wraps every page in `AppShell` (`AuthProvider`, `CartProvider`, toasts, footer and AI assistant rules) and loads Razorpay.
  - **Public, with header** (`(shop)/`): `/`, `/shop`, `/shop/[category]`, `/shop/[category]/[id]`, `/product/[id]`, `/contact`
  - **Auth pages, no header** (`(auth)/`): `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`
  - **Signed in (any role):** `/profile`
  - **Customer (`role: user`)** (`(shop)/(customer)/`, guarded layout): `/wishlist`, `/cart`, `/address`, `/payment`, `/my-orders`
  - **Admin (`role: admin`)** (`admin/`, guarded layout with the sidebar): `/admin`, `/admin/products`, `/admin/product-form`, `/admin/orders`, `/admin/categories`, `/admin/users`, `/admin/order-stats`
  - Folders in parentheses are route groups: they share a layout but don't appear in the URL.
- **Rendering.** Pages are client components (`"use client"`) that fetch from the API in the browser, like the old SPA. The saved session is read from `localStorage` after mount; `ProtectedRoute` waits for it (`useAuth().ready`) before deciding to redirect.
- **State.** Only two contexts:
  - `AuthContext`: user, login, logout, updateUser
  - `CartContext`: cart, wishlist and their actions
  - Everything else is local component state.
- **Types.** `src/types/` describes every API response (`Book`, `Cart`, `Order`, `AdminOrder`, `User`, ...). TypeScript runs in strict mode and in CI.
- **API access.** Pages call the typed functions in `src/services/*.service.ts`, which use the client in `src/services/api.ts`:
  - It adds the access token.
  - On a 401 it calls `auth/token/refresh/` once and stores **both** returned tokens.
  - Parallel requests queue while the refresh runs.
  - If the refresh fails it clears storage and fires `auth:logout`.
- **Route guards are UX only.** Every permission is enforced again by the backend.

## Backend (`backend/app/`)

Layered; each layer only calls the one below it:

| Layer | Folder | Holds |
|---|---|---|
| HTTP | `routers/` | `auth`, `books`, `ai`, `cart`, `wishlist`, `orders`, `payments`, `admin`: read the request, call a service, return a schema |
| Rules | `services/` | business rules, transactions and row locks, gateway calls, emails |
| Shapes | `schemas/` | request validation and the response JSON |
| Data | `models/` | SQLAlchemy models (`user`, `book`, `cart`, `order`) |
| Shared | `core/`, `database/`, `utils/` | settings, security (passwords, tokens, JWT), dependencies; engine and session; `ApiError` and formatting helpers |

- **Auth:** `core/dependencies.get_current_user` accepts a valid access JWT for an active, non-blocked user. Admin endpoints use `require_staff`.
- **JWT:**
  - HS256 signed with `SECRET_KEY`, with claims `token_type`, `exp`, `iat`, `jti`, `user_id`
  - access token 60 min, refresh token 7 days
  - every refresh rotates the token, and the old refresh token is blacklisted in `token_blacklist_*`
- **Passwords:** PBKDF2-SHA256 in Django's format (existing users kept their passwords), checked by the same four rules as before.
- **Errors:**
  - every error is an `ApiError` rendered as JSON: `{"error": ...}`, `{"detail": ...}` or field errors
  - invalid request bodies return 400 (not FastAPI's default 422), so the frontend's handling is unchanged
- **Consistency:**
  - stock and money changes run in one transaction with `SELECT … FOR UPDATE`
  - the cart row is locked at checkout, so a double submit places one order
  - products are soft-deleted
- **Rate limits:** per client IP, sliding one-minute window stored in PostgreSQL (shared by every process): login/register/reset 10/min, username check 30/min, AI 20/min.
- **Content-Security-Policy (pages):** set in `next.config.ts`; only the site, the API origin, Google Fonts and Razorpay may provide scripts, styles, images and connections.
- **Security headers:** every API response carries `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, a deny-all `Content-Security-Policy`, and HSTS when `SECURE_HSTS=True`. Optional `ALLOWED_HOSTS` check. `/docs` only when `API_DOCS` (defaults to `DEBUG`).
- **Tests:** `backend/app/tests/` (pytest). They build and drop `bookly_api_test`, mock Razorpay, and keep emails in memory.

## Main business flows

| Flow | Path |
|---|---|
| Register | `POST auth/register/` creates an inactive user and emails a verification link. The link opens `/verify-email`, which calls `GET auth/verify-email/` and activates the user. |
| Login | `POST auth/login/` returns access, refresh and user (with `role`). The tokens are stored in `localStorage`. |
| Buy (COD) | `cart/add` → `/address` (browser-saved address) → `POST orders/place-cod/` → stock deducted → confirmation email |
| Buy (online) | `POST orders/create-payment/` → Razorpay checkout → `POST orders/verify-payment/`: signature plus gateway check, then stock deducted and order PAID (`docs/MODULES.md`, M05) |
| Fulfil | Admin `PATCH admin/orders/{id}/update-status/` follows the transition table in `services/admin_service.py`. Each change emails the customer. |

## External integrations

| Service | Used for | Config |
|---|---|---|
| Razorpay | Online payments (test keys today) | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` |
| Gmail SMTP | All emails | `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` (smtp.gmail.com:587, TLS) |
| Google Gemini | AI assistant answers | `GEMINI_API_KEY`, `GEMINI_MODEL` |
