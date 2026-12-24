# Modules

BookStore has **6 logical modules** (codes M01–M06, used in branch names and PR titles) plus shared code. Backend paths are under `backend/app/`, frontend paths under `src/` (route folders in parentheses are Next.js route groups).

| Code | Module | Backend (router · service · schema) | Main frontend files |
|---|---|---|---|
| M01 | Accounts & Authentication | `routers/auth.py` · `services/auth_service.py` · `schemas/user.py`; `core/security.py` | `context/AuthContext.tsx`, `services/auth.service.ts`, `app/(auth)/` (login, signup, forgot-password, reset-password, verify-email), `app/(shop)/profile/`, `components/common/ProtectedRoute.tsx` |
| M02 | Catalogue & Discovery | `routers/books.py`, `routers/ai.py` · `services/book_service.py`, `services/ai_service.py` · `schemas/book.py` | `services/book.service.ts`, `app/(shop)/page.tsx` (home), `app/(shop)/shop/`, `app/(shop)/product/[id]/`, `components/books/` (ProductDetails, Item, Hero, Categories), `components/common/BookAssistant.tsx` |
| M03 | Cart & Wishlist | `routers/cart.py`, `routers/wishlist.py` · `services/cart_service.py` · `schemas/cart.py` | `context/CartContext.tsx`, `services/cart.service.ts`, `app/(shop)/(customer)/cart/`, `wishlist/`, `components/cart/CartTotal.tsx` |
| M04 | Checkout & Orders | `routers/orders.py` · `services/order_service.py`, `services/email_service.py` · `schemas/order.py` | `services/order.service.ts`, `app/(shop)/(customer)/address/`, `payment/` (COD part), `my-orders/` |
| M05 | Payments (Razorpay) | `routers/payments.py` · `services/payment_service.py` · `schemas/payment.py` | `services/payment.service.ts`, `app/(shop)/(customer)/payment/` (online part; loads checkout.js) |
| M06 | Administration | `routers/admin.py` · `services/admin_service.py` · `schemas/admin.py` | `services/admin.service.ts`, `app/admin/` (guarded layout, pages), `components/admin/AdminSidebar.tsx` |
| — | Shared | `main.py`, `core/`, `database/`, `models/`, `utils/` | `services/api.ts`, `types/`, `utils/`, `app/layout.tsx`, `components/layout/` (AppShell, Header, Footer), `components/common/Title.tsx`, `app/not-found.tsx`, `app/(shop)/contact/` |

Tests: one file per module in `backend/app/tests/` (`test_auth`, `test_books`, `test_cart`, `test_orders`, `test_payments`, `test_admin`), plus `test_compat` (password and token formats compatible with the former Django backend).

## Why this separation

- These are the real responsibilities in the code. Fewer modules would mix unrelated rules (for example orders with catalogue); more would split pieces that change together.
- **Cart and Wishlist** are grouped: both are per-user lists of products with the same patterns, and the frontend shares one context.
- **The AI assistant** belongs to Catalogue: it only reads books and categories.
- **Payments** is its own module because it has its own rules and risks (signatures, gateway checks, refunds). It reuses the checkout helpers in `order_service.py`, and its endpoints stay under `/api/orders/` as before.
- **Administration** is one module: every endpoint requires a staff user and serves the same admin UI.

---

## M01 — Accounts & Authentication

**Does:**
- registration with email verification, and "resend verification link" from the login page
- JWT login, refresh with rotation, and logout (blacklist)
- forgot and reset password, change password
- profile and a username check; a new email is applied only after the link sent to it is opened (`/confirm-email`)
- blocked users rejected on every request

**APIs:** `/api/auth/*` (`docs/API.md`)

**Frontend:**
- `AuthContext` stores `user` and tokens in `localStorage` (read after mount; `ready` tells guards when it's known).
- `services/api.ts` adds the `Authorization` header. On a 401 it refreshes once, stores the rotated refresh token, and fires an `auth:logout` event if the refresh fails.
- `ProtectedRoute` gates routes by `user.role` (`user` or `admin`).

**Depends on:** SMTP for the verification and reset emails.

## M02 — Catalogue & Discovery

**Does:**
- categories and books
- the public list: search; category, author, price, stock and popular filters; effective-price sorting; 8 per page
- book details
- staff-only create, update, soft delete and the stock actions, with Pillow-checked cover upload (max 5 MB; covers over 1200 px or 500 KB are shrunk to a 1200 px JPEG; smaller ones are kept as uploaded)
- the AI chat assistant

**APIs:** `/api/products/*`, `/api/ai/chat/`

**Frontend:**
- `app/(shop)/shop/`: filters and paging
- `app/(shop)/shop/[category]/`: one category
- `components/books/ProductDetails.tsx`: `/product/<slug>-<id>` and `/shop/<category>/<id>`
- `components/books/Item.tsx`: book card

**Home page:** the category tiles (`components/books/Categories.tsx`) come from `GET /api/products/categories/` (categories with books, the same count the shop shows, and a cover); the four tiles in `assets/data.ts` are only shown until the API answers or if it fails. Featured Books lists in-stock books only (`?in_stock=true`).

## M03 — Cart & Wishlist

**Does:** a per-user cart (max 20 per line, never above stock; the product and cart line are locked while adding; a rejected add saves nothing) and a wishlist. Soft-deleted books are refused and hidden.

**APIs:** `/api/cart/`, `/add/`, `/remove/`; `/api/wishlist/`, `/add/`, `/remove/`

**Frontend:** `CartContext` loads both lists when the user changes and exposes `addToCart`, `updateQuantity`, `removeFromCart`, `addToWishlist`, `removeFromWishlist` and `getCartTotal`.

**Depends on:** Catalogue.

## M04 — Checkout & Orders

**Does:**
- delivery address (saved in the browser per user, validated on the server)
- COD order placement: the cart row is locked (a double submit places one order), stock is locked and deducted, the total is computed on the server, and the cart is cleared
- order history (abandoned online checkouts hidden)
- the confirmation email after the response

**APIs:** `/api/orders/`, `/api/orders/place-cod/`

**Frontend flow:** `/cart` → `/address` → `/payment` → `/my-orders`

**Incomplete:**
- Saved addresses live only in `localStorage`.
- Customers can't cancel orders.

**Depends on:** Cart, Catalogue (stock), Accounts.

## M05 — Payments (Razorpay)

**Flow:**
1. `POST /api/orders/create-payment/` validates the address and stock, computes the total, creates a Razorpay order, and saves a PENDING order with `razorpay_order_id`.
2. The browser opens Razorpay checkout.
3. `POST /api/orders/verify-payment/` checks the HMAC signature **and** Razorpay's own record of the order and payment (amount, currency, captured). Then it locks the order, cart and stock, creates the items, marks the order PAID and clears the cart.
4. `POST /api/orders/razorpay-webhook/` is Razorpay's server-to-server call after a payment is captured. It checks the webhook signature and the captured amount, then runs the **same** locked fulfilment. This completes orders whose customer closed the browser after paying.
5. Verify and the webhook can arrive in either order, or at the same moment. The order is fulfilled exactly once, both answer success, and the confirmation email is sent once.
6. If fulfilment fails *after* capture, the order is set to FAILED with the payment id and a `REFUND REQUIRED` line is logged.
7. **Refunds:** `POST /api/admin/orders/{id}/refund/` (staff) refunds the full captured amount of a FAILED or CANCELLED online order through Razorpay. It stores `razorpay_refund_id` and `refunded_at` and emails the customer. The order row is locked during the call, so it can't be refunded twice. The admin orders page shows "Refund due" / "Refunded" and a Refund button in the order details; customers see "Refunded on ..." in My Orders.

**Config:** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`

**Not covered:** partial refunds (always the full amount), and Razorpay's refund-status events (a refund is recorded when Razorpay accepts it).

## M06 — Administration

**Does:**
- dashboard KPIs (revenue excludes cancelled/failed orders and unpaid online checkouts)
- user list and block/unblock (immediate)
- category CRUD (a category with books can't be deleted)
- order list and status transitions (cancelling restores stock; unverified online orders can only be cancelled or failed; status emails)
- product CRUD (soft delete)
- an order statistics page (computed in the browser)

**APIs:** `/api/admin/*`

**Depends on:** every other module.

**Note:** the staff-only writes on `/api/products/` (M02) overlap with `/api/admin/products/`. The admin UI uses the admin endpoints.

## Shared code

| Shared piece | Location |
|---|---|
| App setup, error handlers, CORS, `/media` | `backend/app/main.py` |
| Settings, security, request dependencies | `backend/app/core/` |
| Database engine/session, models | `backend/app/database/`, `backend/app/models/` |
| Error type, formatting helpers | `backend/app/utils/` |
| Test fixtures | `backend/app/tests/conftest.py` |
| API client, error helpers | `src/services/api.ts` |
| API response types | `src/types/index.ts` |
| Image URLs | `src/utils/media.ts` |
| Book URLs | `src/utils/slug.ts` |
| Layout | `src/app/layout.tsx`, `components/layout/` (AppShell, Header, Footer), `components/common/Title.tsx`, `app/not-found.tsx` |
| Contact page | `app/(shop)/contact/page.tsx` (**UI only:** the form shows a toast and sends nothing) |
