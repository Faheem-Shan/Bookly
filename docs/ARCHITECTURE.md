# Architecture

```
Browser (React SPA, Vite)
   │  axios → VITE_API_BASE_URL (default http://127.0.0.1:8000/api/)
   │  Authorization: Bearer <access JWT>
   ▼
Django 6 + DRF (Backend/)  ──── PostgreSQL (DATABASE_URL)
   │        │
   │        ├── Celery tasks ──► Redis broker ──► Celery worker ──► Gmail SMTP
   │        ├── Razorpay API (orders.create / order.fetch / payment.fetch)
   │        └── Google Gemini via LangChain (AI assistant)
   └── /media/ book covers (served by Django)

Browser also loads https://checkout.razorpay.com/v1/checkout.js (index.html)
```

## Frontend

- **Entry and routing.** `src/main.jsx` wraps `<App/>` in `BrowserRouter`, `AuthProvider` and `CartProvider`. `src/App.jsx` declares every route:
  - **Public:** `/`, `/shop`, `/shop/:category`, `/product/:id`, `/contact`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`
  - **Signed in (any role):** `/profile`
  - **Customer (`role: user`):** `/wishlist`, `/cart`, `/address`, `/payment`, `/my-orders`
  - **Admin (`role: admin`):** `/admin`, `/admin/products`, `/admin/product-form`, `/admin/orders`, `/admin/categories`, `/admin/users`, `/admin/order-stats`
- **State.** Only two contexts:
  - `AuthContext`: user, login, logout, updateUser
  - `CartContext`: cart, wishlist and their actions
  - Everything else is local component state.
- **API access.** All calls go through `src/api/axios.js`:
  - It adds the access token.
  - On a 401 it calls `auth/token/refresh/` once and stores **both** returned tokens.
  - Parallel requests queue while the refresh runs.
  - If the refresh fails it clears storage and fires `auth:logout`.
- **Route guards are UX only.** Every permission is enforced again by the backend.
- **Styling:** Tailwind CSS 4 utility classes. Fonts come from Google Fonts links inside the auth pages.

## Backend

- **Project:** `Backend/bookstore_backend/`. `urls.py` mounts `api/auth/`, `api/products/`, `api/cart/`, `api/wishlist/`, `api/orders/`, `api/admin/`, `api/ai/`, plus `admin/` (Django admin), `swagger/`, `redoc/` and `/media/`.
- **DRF defaults** (`settings.py`):
  - Auth: `accounts.authentication.ActiveUserJWTAuthentication`. This is JWT authentication plus a check for blocked users.
  - Permission: `IsAuthenticated` unless a view overrides it.
  - Pagination: `PageNumberPagination`, `PAGE_SIZE = 8`.
  - Throttling: anon 60/min, user 300/min, `auth` 10/min, `ai` 20/min, `username_check` 30/min.
- **JWT:** access token 60 min, refresh token 7 days, rotation plus blacklist (`rest_framework_simplejwt.token_blacklist`).
- **Consistency rules:**
  - Every stock or money change runs in `transaction.atomic()` with `select_for_update()`.
  - Totals are always computed on the server.
  - Products are soft-deleted.
- **Background work:** `bookstore_backend/celery.py` autodiscovers `accounts/tasks.py` (verification and reset emails) and `orders/tasks.py` (confirmation and status emails). Results are ignored. Publishing fails fast (about 4 s) if Redis is down.
- **Tests:** `manage.py test` switches automatically to inline Celery, an in-memory email backend, dummy Razorpay keys and no throttling (the `TESTING` block in `settings.py`).

## Main business flows

| Flow | Path |
|---|---|
| Register | `POST auth/register/` creates an inactive user and queues a verification email. The link opens `/verify-email`, which calls `GET auth/verify-email/` and activates the user. |
| Login | `POST auth/login/` returns access, refresh and user (with `role`). The tokens are stored in `localStorage`. |
| Buy (COD) | `cart/add` → `/address` (browser-saved address) → `POST orders/place-cod/` → stock deducted → email |
| Buy (online) | `POST orders/create-payment/` → Razorpay checkout → `POST orders/verify-payment/` → PAID (see `docs/MODULES.md`, M05) |
| Fulfil | Admin `PATCH admin/orders/{id}/update-status/` follows the transition table in `admin_panel/views.py`. Each change queues a status email. |

## External integrations

| Service | Used for | Config |
|---|---|---|
| Razorpay | Online payments (test keys today) | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` |
| Gmail SMTP | All emails | `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` (smtp.gmail.com:587, TLS) |
| Redis | Celery broker | `CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND` |
| Google Gemini | AI assistant answers | `GEMINI_API_KEY`, `GEMINI_MODEL` |
