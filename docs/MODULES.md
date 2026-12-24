# Modules

BookStore has **6 logical modules** (codes M01–M06, used in branch names and PR titles) plus shared code. All backend paths below are under `backend/app/`.

| Code | Module | Backend (router · service · schema) | Main frontend files |
|---|---|---|---|
| M01 | Accounts & Authentication | `routers/auth.py` · `services/auth_service.py` · `schemas/user.py`; `core/security.py` | `context/AuthContext.jsx`, `components/Login.jsx`, `pages/Signup.jsx`, `ForgotPassword.jsx`, `ResetPassword.jsx`, `VerifyEmail.jsx`, `Profile.jsx`, `components/ProtectedRoute.jsx` |
| M02 | Catalogue & Discovery | `routers/books.py`, `routers/ai.py` · `services/book_service.py`, `services/ai_service.py` · `schemas/book.py` | `pages/Home.jsx`, `Shop.jsx`, `CategoryShop.jsx`, `ProductDetails.jsx`, `components/Item.jsx`, `Hero.jsx`, `Categories.jsx`, `BookAssistant.jsx` |
| M03 | Cart & Wishlist | `routers/cart.py`, `routers/wishlist.py` · `services/cart_service.py` · `schemas/cart.py` | `context/CartContext.jsx`, `pages/Cart.jsx`, `Wishlist.jsx`, `components/CartTotal.jsx` |
| M04 | Checkout & Orders | `routers/orders.py` · `services/order_service.py`, `services/email_service.py` · `schemas/order.py` | `pages/AddressForm.jsx`, `Payment.jsx` (COD part), `MyOrders.jsx` |
| M05 | Payments (Razorpay) | `routers/payments.py` · `services/payment_service.py` · `schemas/payment.py` | `pages/Payment.jsx` (online part), `index.html` (checkout.js) |
| M06 | Administration | `routers/admin.py` · `services/admin_service.py` · `schemas/admin.py` | `src/Admin/*` |
| — | Shared | `main.py`, `core/`, `database/`, `models/`, `utils/` | `api/axios.js`, `utils/`, `components/Header.jsx`, `Footer.jsx`, `Mainlayout.jsx`, `Navbar.jsx`, `Title.jsx`, `pages/NotFound.jsx`, `Contact.jsx`, `App.jsx` |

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
- registration with email verification
- JWT login, refresh with rotation, and logout (blacklist)
- forgot and reset password, change password
- profile and a username check
- blocked users rejected on every request

**APIs:** `/api/auth/*` (`docs/API.md`)

**Frontend:**
- `AuthContext` stores `user` and tokens in `localStorage`.
- `api/axios.js` adds the `Authorization` header. On a 401 it refreshes once, stores the rotated refresh token, and fires an `auth:logout` event if the refresh fails.
- `ProtectedRoute` gates routes by `user.role` (`user` or `admin`).

**Depends on:** SMTP for the verification and reset emails.

## M02 — Catalogue & Discovery

**Does:**
- categories and books
- the public list: search; category, author, price, stock and popular filters; effective-price sorting; 8 per page
- book details
- staff-only create, update, soft delete and the stock actions, with Pillow-checked cover upload
- the AI chat assistant

**APIs:** `/api/products/*`, `/api/ai/chat/`

**Frontend:**
- `Shop.jsx`: filters and paging
- `CategoryShop.jsx`: `/shop/:category`
- `ProductDetails.jsx`: `/product/:slug-id`
- `Item.jsx`: book card

**Incomplete:** the home-page category tiles (`Categories.jsx`) come from the static list in `assets/data.jsx`, not from the API.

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
- Emails are sent once, with no retry queue.

**Depends on:** Cart, Catalogue (stock), Accounts.

## M05 — Payments (Razorpay)

**Flow:**
1. `POST /api/orders/create-payment/` validates the address and stock, computes the total, creates a Razorpay order, and saves a PENDING order with `razorpay_order_id`.
2. The browser opens Razorpay checkout.
3. `POST /api/orders/verify-payment/` checks the HMAC signature **and** Razorpay's own record of the order and payment (amount, currency, captured). Then it locks the order, cart and stock, creates the items, marks the order PAID and clears the cart.
4. If fulfilment fails *after* capture, the order is set to FAILED with the payment id and a `REFUND REQUIRED` line is logged.

**Config:** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`

**Missing:**
- **no webhook:** if the browser closes after payment, the order is never confirmed
- **no refund integration**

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
| API client | `src/api/axios.js` |
| Image URLs | `src/utils/media.js` |
| Book URLs | `src/utils/slug.js` |
| Layout | `Header`, `Footer`, `Mainlayout`, `Title`, `NotFound` |
| Contact page | `pages/Contact.jsx` (**UI only:** the form shows a toast and sends nothing) |
