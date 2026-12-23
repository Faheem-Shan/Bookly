# Modules

BookStore has **6 logical modules** (codes M01–M06, used in branch names and PR titles) plus shared code. They map onto the existing 7 Django apps and the existing frontend folders. **No app needs to be split or merged:** the current boundaries are already clean, and payments are documented as their own module even though the code lives in `orders`.

| Code | Module | Django app(s) | Main frontend files |
|---|---|---|---|
| M01 | Accounts & Authentication | `accounts` | `context/AuthContext.jsx`, `components/Login.jsx`, `pages/Signup.jsx`, `ForgotPassword.jsx`, `ResetPassword.jsx`, `VerifyEmail.jsx`, `Profile.jsx`, `components/ProtectedRoute.jsx` |
| M02 | Catalogue & Discovery | `products`, `ai_assistant` | `pages/Home.jsx`, `Shop.jsx`, `CategoryShop.jsx`, `ProductDetails.jsx`, `components/Item.jsx`, `Hero.jsx`, `Categories.jsx`, `BookAssistant.jsx` |
| M03 | Cart & Wishlist | `cart`, `wishlist` | `context/CartContext.jsx`, `pages/Cart.jsx`, `Wishlist.jsx`, `components/CartTotal.jsx` |
| M04 | Checkout & Orders | `orders` (COD, history, emails) | `pages/AddressForm.jsx`, `Payment.jsx` (COD part), `MyOrders.jsx` |
| M05 | Payments (Razorpay) | `orders` (`CreateRazorpayOrder`, `VerifyAndPlaceOrderView`) | `pages/Payment.jsx` (online part), `index.html` (checkout.js) |
| M06 | Administration | `admin_panel` | `src/Admin/*` |
| — | Shared | `bookstore_backend` | `api/axios.js`, `utils/`, `components/Header.jsx`, `Footer.jsx`, `Mainlayout.jsx`, `Navbar.jsx`, `Title.jsx`, `pages/NotFound.jsx`, `Contact.jsx`, `App.jsx` |

## Why this separation

- These are the real responsibilities the code already has. Fewer modules would mix unrelated rules (for example orders with catalogue); more would split tiny apps that change together.
- **Cart and Wishlist** are grouped: both are per-user lists of products with the same patterns, and the frontend already shares one context.
- **The AI assistant** belongs to Catalogue: it only reads books and categories.
- **Payments** is a separate *logical* module because it has its own rules and risks (signatures, gateway checks, refunds). It stays inside the `orders` app because it creates and updates `Order` rows. A separate Django app would add imports and coupling without benefit. Revisit only if webhooks, refunds or more gateways make `orders/views.py` hard to maintain.
- **Administration** stays one app: every endpoint uses `IsAdminUser` and the same admin UI.

---

## M01 — Accounts & Authentication

**Does:**
- registration with email verification
- JWT login, refresh and logout (blacklist)
- forgot and reset password, change password
- profile
- blocked-user enforcement

**Backend files:**
- `accounts/models.py` (`Profile`)
- `views.py`, `serializers.py`, `urls.py`
- `authentication.py` (`ActiveUserJWTAuthentication`)
- `token_utils.py` (token generators, refresh-token revocation)
- `tasks.py` (Celery emails)
- `signals.py` (auto-create Profile)

**APIs:** `/api/auth/*` (see `docs/API.md`)

**FastAPI port (done):** `api/app/routers/auth.py`, `services/auth_service.py`, `core/security.py` (passwords, tokens, JWT), `core/dependencies.py` (current user, throttling). Tests: `api/app/tests/test_auth.py`, `test_compat.py`.

**Frontend:**
- `AuthContext` stores `user` and tokens in `localStorage`.
- `api/axios.js` adds the `Authorization` header. On a 401 it refreshes once, stores the rotated refresh token, and fires an `auth:logout` event if the refresh fails.
- `ProtectedRoute` gates routes by `user.role` (`user` or `admin`).

**Depends on:** Celery and Redis for emails.

## M02 — Catalogue & Discovery

**Does:**
- categories and books
- public list with search, category, author, price and stock filters, sorting and paging (8 per page)
- book details
- staff-only create, update, delete (soft) and stock actions
- AI chat assistant

**Backend files:**
- `products/models.py` (`Category`, `Product`)
- `products/views.py` (`ProductViewSet`, `CategoryViewSet`, `CategoryProductListView`)
- `products/serializers.py` (price and category-name validation)
- `ai_assistant/views.py`

**APIs:** `/api/products/*`, `/api/ai/chat/`

**Frontend:**
- `Shop.jsx`: filters and paging
- `CategoryShop.jsx`: `/shop/:category`
- `ProductDetails.jsx`: `/product/:slug-id`
- `Item.jsx`: book card

**FastAPI port (done):** `api/app/routers/books.py`, `routers/ai.py`, `services/book_service.py`, `services/ai_service.py`, `schemas/book.py`. Tests: `api/app/tests/test_books.py`.

**Incomplete:** the home-page category tiles (`Categories.jsx`) come from the static list in `assets/data.jsx`, not from the API.

## M03 — Cart & Wishlist

**Does:** a per-user cart (max 20 per line, never above stock) and wishlist. Soft-deleted books are rejected or hidden.

**Backend files:** `cart/models.py` (`Cart`, `CartItem`), `cart/views.py`, `wishlist/models.py` (`Wishlist`), `wishlist/views.py`

**APIs:** `/api/cart/`, `/add/`, `/remove/`; `/api/wishlist/`, `/add/`, `/remove/`

**Frontend:** `CartContext` loads both lists when the user changes and exposes `addToCart`, `updateQuantity`, `removeFromCart`, `addToWishlist`, `removeFromWishlist` and `getCartTotal`.

**Depends on:** Catalogue.

**FastAPI port (done):** `api/app/routers/cart.py`, `routers/wishlist.py`, `services/cart_service.py` (row locking, BUG-012 rollback), `schemas/cart.py`. Tests: `api/app/tests/test_cart.py`.

## M04 — Checkout & Orders

**Does:**
- delivery address (saved in the browser per user)
- COD order placement: server-side total, address validation, stock lock and deduction, cart cleared
- order history
- confirmation and status emails

**Backend files:** `orders/models.py` (`Order`, `OrderItem`), `orders/views.py` (`PlaceOrderCODView`, `OrderListView`, shared checkout helpers), `orders/serializers.py` (`ShippingAddressSerializer`, `OrderSerializer`), `orders/tasks.py`

**APIs:** `/api/orders/`, `/api/orders/place-cod/`

**Frontend flow:** `/cart` → `/address` → `/payment` → `/my-orders`

**Incomplete:**
- Saved addresses live only in `localStorage`.
- Customers can't cancel orders.

**Depends on:** Cart, Catalogue (stock), Accounts.

**FastAPI port (done):** `api/app/routers/orders.py`, `services/order_service.py` (checkout helpers shared with M05), `schemas/order.py` (address validation, order JSON), `services/email_service.py`. Tests: `api/app/tests/test_orders.py`.

## M05 — Payments (Razorpay)

**Flow:**
1. `POST /api/orders/create-payment/` validates the address and stock, computes the total, creates a Razorpay order, and saves a PENDING `Order` with `razorpay_order_id`.
2. The browser opens Razorpay checkout.
3. `POST /api/orders/verify-payment/` checks the HMAC signature and the gateway order and payment (amount, currency, captured). It then locks stock, creates the items, marks the order PAID and clears the cart.
4. If fulfilment fails *after* capture, the order is set to FAILED with the payment id and a `REFUND REQUIRED` line is logged.

**Files:** `orders/views.py`, `pages/Payment.jsx`

**Config:** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`

**FastAPI port (done):** `api/app/routers/payments.py`, `services/payment_service.py` (HMAC signature, gateway cross-check, locked fulfilment, FAILED + refund log), `schemas/payment.py`. Tests: `api/app/tests/test_payments.py`.

**Missing:**
- **no webhook:** if the browser closes after payment, the order is never confirmed
- **no refund integration**

## M06 — Administration

**Does:**
- dashboard KPIs (revenue excludes cancelled/failed orders and unpaid online checkouts)
- user list and block/unblock (immediate)
- category CRUD (a category with books can't be deleted)
- order list and status transitions (cancelling restores stock; unverified online orders can only be cancelled or failed)
- product CRUD (soft delete)
- an order statistics page (computed in the browser)

**Files:** `admin_panel/views.py`, `admin_panel/serializers.py`, `src/Admin/*`

**APIs:** `/api/admin/*`

**Depends on:** every other module.

**FastAPI port (done):** `api/app/routers/admin.py`, `services/admin_service.py`, `schemas/admin.py`, status email in `services/email_service.py`. Tests: `api/app/tests/test_admin.py`.

**Note:** a second, overlapping product write API exists in `ProductViewSet` (staff-only). The admin UI uses `/api/admin/products/`.

## Shared code

| Shared piece | Location |
|---|---|
| Settings, URL root, Celery app, test fixtures | `Backend/bookstore_backend/` (`test_utils.py` holds test fixtures) |
| API client | `src/api/axios.js` |
| Image URLs | `src/utils/media.js` |
| Book URLs | `src/utils/slug.js` |
| Layout | `Header`, `Footer`, `Mainlayout`, `Title`, `NotFound` |
| Contact page | `pages/Contact.jsx` (**UI only:** the form shows a toast and sends nothing) |
