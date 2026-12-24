# BookStore — Complete QA & Security Audit Report

**Audit date:** 2026-12-23
**Scope:** entire repository — Django REST backend (`Backend/`), React + Vite frontend (`src/`), configuration, migrations, workflows.
**Companion workbook:** `.audit/BOOKSTORE_COMPLETE_QA_TRACKER.xlsx` (same issue IDs and statuses; generated from the same data).

---

## 1. Executive summary

| Severity | Issues found | Fixed | Mitigated | Open |
|---|---|---|---|---|
| Critical | 1 | 1 | 0 | 0 |
| High | 15 | 11 | 1 | 3 |
| Medium | 21 | 17 | 0 | 4 |
| Low | 15 | 8 | 0 | 7 |
| **Total** | 52 | 37 | 1 | 14 |

**Testing executed (all results below come from real runs during this audit):**

| Check | Before audit | After fixes |
|---|---|---|
| Backend tests (`manage.py test`) | 4 tests, **1 failing** | **105 tests, all passing** |
| Browser end-to-end (Playwright + Chrome, real servers, isolated DB) | none | **23 / 23 steps passing** |
| `manage.py check` / `makemigrations --check` | clean / clean | clean / clean (no schema changes needed) |
| Migrations on an empty database | — | apply cleanly |
| ESLint | 5,421 problems (5,323 from the Python venv) | **0 errors**, 2 warnings |
| `vite build` | passes | passes |
| HTTP 500s in E2E server log | — | **0** |

**Verdict.** Every customer and admin workflow I could reach was tested end to end, and every confirmed defect I could fix safely in place was fixed and re-verified. The application is now **functionally sound for staging**, but it is **not production-ready** until the open P0 items are done: production security settings, a Razorpay webhook and refunds, a running Redis/Celery, and version control with CI (see §10).

Most serious defects found and fixed:
* **Password recovery was completely broken.** The frontend called the wrong URL and got a 404 (BUG-001).
* **Users were logged out after the second token refresh,** because the frontend discarded the rotated refresh token (BUG-002).
* **The cart showed a 10% coupon discount that was never charged** (BUG-003).
* **Abandoned online payments looked like real COD orders.** They were counted as revenue and could be shipped (BUG-008).
* **Admin deletes destroyed data.** Deleting a category hard-deleted all its books (BUG-006), and product delete bypassed soft delete (BUG-005).
* **Cancelling an order never returned its stock** (BUG-007).
* **Customers could pay online for out-of-stock books** (BUG-010).
* **Blocked users kept access for up to an hour** (BUG-011).
* **A failed "add to cart" left a phantom item in the cart.** The browser E2E run found this one; the unit tests didn't (BUG-012).

---

## 2. Project overview & architecture

| Layer | Technology | Notes |
|---|---|---|
| Frontend | React 19, React Router 7, Vite 7, Tailwind 4, axios, react-hot-toast, recharts, swiper | SPA. Auth state lives in `AuthContext`; cart and wishlist in `CartContext`. |
| Backend | Django 6.0.1, DRF 3.16, SimpleJWT (rotation + blacklist), drf-yasg, django-cors-headers, WhiteNoise | Apps: `accounts`, `products`, `cart`, `wishlist`, `orders`, `admin_panel`, `ai_assistant` |
| Database | PostgreSQL (`dj-database-url`) | 5 product migrations, 2 order migrations; all applied |
| Async | Celery + Redis | Verification, password-reset, order and status emails |
| Payments | Razorpay (orders API + checkout.js) | Server-side amount, HMAC signature, gateway cross-check |
| AI | LangChain + Gemini | `/api/ai/chat/`; structured catalogue answers before falling back to the LLM |

**Folder structure.** The frontend is at the repository root (`src/`, `public/`) and Django is in `Backend/`. The structure is reasonable. The main hygiene problems are:
* the folder is not a git repository
* large commented-out previous implementations sit at the top of many components
* leftover prototype files remain (json-server `db.json`, `AdminLogin.jsx`, `ShopContext.jsx`, `phase1_writer.py`)

**Data model.**
* `User` 1–1 `Profile` (role, is_blocked), with a profile created by a signal
* `Category` 1–N `Product`, with soft delete and integer stock
* `Cart` 1–N `CartItem`, unique per product
* `Wishlist` M2M `Product`
* `Order` 1–N `OrderItem`, storing a snapshot of price and title, with `product` set to NULL if the product is deleted

Relationships and indexes are sensible. Two weaknesses remain:
* `Product.category` uses `on_delete=CASCADE`. The view now guards against it; a migration to PROTECT is recommended.
* `Category.name` is not unique at database level. It is now validated by the serializer.

---

## 3. What is already implemented correctly (do not rework)

* **Server-side order totals.** The client amount is ignored; this was tested by sending a forged `total_price`/`amount`.
* **Razorpay verification:** HMAC-SHA256 signature with `compare_digest`, a cross-check of gateway order and payment (amount, currency, captured status), replay protection, and `select_for_update` locking.
* **Atomic COD and online fulfilment,** with stock deduction and price/title snapshots on order items.
* **Soft delete** in the public product API, with `is_deleted` never exposed.
* **JWT rotation and blacklist, logout revocation, and token revocation on password change, reset or block.**
* **Anti-enumeration forgot-password response, plus throttled login/register/forgot.**
* **Per-user scoping** of cart, wishlist and orders. No IDOR found; tested with a second user and an attacker account.
* **Staff-only writes** on the catalogue and admin APIs (every admin endpoint tested for 401/403).
* **Status transition table** for orders, and price filters and sorting that use the effective (offer) price.

---

## 4. Workflow test results

### 4.1 Browser end-to-end (real frontend + real backend, isolated `bookstore_e2e` database)

| ID | Workflow | Scenario | Expected | Actual | Result |
|---|---|---|---|---|---|
| E2E-01 | Catalogue | Home page loads books | Books with covers from configured backend | 4 covers from :8010 | PASS |
| E2E-02 | Catalogue | Shop pagination, filter from page 2, search, sort | 8/page; filter shows 3 English books without bad request | As expected | PASS |
| E2E-03 | Catalogue | Category page with 11 in-stock books | All 11 shown | 11 shown | PASS |
| E2E-04 | Catalogue | Product details via slug URL | /product/dracula-1 renders | Rendered | PASS |
| E2E-05 | Registration | Username availability + weak password | Taken/available indicator; validator message shown | As expected | PASS |
| E2E-06 | Registration | Signup -> email -> verify -> login | Account verified, login succeeds; pre-verify login says 'verify' | As expected | PASS |
| E2E-07 | Password reset | Forgot -> email link -> reset -> login | New password works | As expected | PASS |
| E2E-08 | Login | Customer login | Token stored, redirect home | As expected | PASS |
| E2E-09 | Cart | Add to cart; over-stock add | Qty 2; over-stock 400 'Only 2 units' and no phantom item | As expected (failed before BUG-012 fix) | PASS |
| E2E-10 | Cart | Totals, links, coupon | Rs 460.00 (2x210+40); valid links; no fake coupon | As expected | PASS |
| E2E-11 | Checkout | Address validation + save | Invalid phone blocked; continue to payment | As expected | PASS |
| E2E-12 | Checkout (COD) | Place COD order | Order Rs 460, stock -2, cart cleared, email sent, listed as COD | ORD-10001, stock 8->6 | PASS |
| E2E-13 | Checkout (Razorpay) | Create Razorpay TEST order + open checkout | Server amount 27000 paise; checkout iframe; attempt hidden from My Orders | As expected | PASS |
| E2E-14 | Wishlist | Add / remove | 1 item then 0 | As expected | PASS |
| E2E-15 | Session | Forced access-token expiry twice | Refresh + rotated refresh stored; stays logged in | As expected | PASS |
| E2E-16 | Admin | Admin login + dashboard | Redirect /admin; revenue Rs 460, 1 order (abandoned excluded) | As expected | PASS |
| E2E-17 | Admin orders | PENDING->PROCESSING->CANCELLED | Dropdown accurate; stock restored | Stock 6->8 | PASS |
| E2E-18 | Admin catalogue | Create book without offer price | Created, offer_price null | As expected (failed before BUG-004 fix) | PASS |
| E2E-19 | Admin catalogue | Delete book | Soft-deleted, hidden in admin and shop | As expected | PASS |
| E2E-20 | Admin catalogue | Delete non-empty category | 409 with message; books intact | As expected | PASS |
| E2E-21 | Admin users | Block customer with live session | Customer token rejected immediately | 401 | PASS |
| E2E-22 | Authorization | Customer opens /admin and admin API | Redirected; API 403 | As expected | PASS |
| E2E-23 | Logout | Logout then reuse refresh token | 204 then 401 | As expected | PASS |

### 4.2 Backend automated tests (Django `APITestCase`, 105 tests)

| ID | Area | Coverage | Result |
|---|---|---|---|
| UT-ACC | Accounts | 29 backend tests: register, verify, login, block, refresh, logout, reset, profile, change password, check-username | 29/29 PASS |
| UT-PRD | Catalogue | 21 backend tests: permissions, validation, filters, sort, search, pagination, categories | 21/21 PASS |
| UT-CRT | Cart | 11 backend tests incl. phantom-item regression and query count | 11/11 PASS |
| UT-WSH | Wishlist | 4 backend tests | 4/4 PASS |
| UT-ORD | Orders/Payments | 23 backend tests: COD, address validation, Razorpay create/verify (mocked), replay, IDOR, forged signature | 23/23 PASS |
| UT-ADM | Admin | 17 backend tests: permissions, transitions, stock restore, revenue, soft delete, categories, blocking | 17/17 PASS |

The tests cover positive, negative, edge, security (IDOR, forged signature, replay, blocked user, privilege) and regression cases. Two regression tests were **proven** to fail on the old code and pass with the fix: the phantom cart item, and the original registration test.

### 4.3 NOT TESTED

| ID | Area | What | Reason |
|---|---|---|---|
| NT-01 | Razorpay | Complete a real test-card payment through the Razorpay checkout UI | Third-party iframe; covered by mocked verify tests |
| NT-02 | Email | Real SMTP delivery (Gmail) | File backend used; no real emails sent |
| NT-03 | Celery | Real Redis + Celery worker | Redis not running locally |
| NT-04 | AI assistant | Gemini answers | Avoided external LLM calls; structured (non-LLM) paths not separately tested |
| NT-05 | Mobile / cross-browser | Responsive layouts, Firefox/Safari | Chrome desktop 1366x900 only |

---

## 5. API review

| Endpoint | Method | Auth | Permission | Tested by | Result |
|---|---|---|---|---|---|
| /api/auth/register/ | POST | None | AllowAny (throttled) | RegistrationTests, E2E-05/06 | PASS |
| /api/auth/login/ | POST | None | AllowAny (throttled) | LoginLogoutTests, E2E-08 | PASS |
| /api/auth/token/refresh/ | POST | Refresh token | AllowAny | test_refresh_rotates..., E2E-15 | PASS |
| /api/auth/logout/ | POST | JWT | IsAuthenticated (own token only) | LoginLogoutTests, E2E-23 | PASS |
| /api/auth/verify-email/ | GET | None | AllowAny | EmailVerificationTests, E2E-06 | PASS |
| /api/auth/forgot-password/ | POST | None | AllowAny (throttled) | PasswordResetTests, E2E-07 | PASS |
| /api/auth/reset-password/ | POST | None | AllowAny (throttled - new) | PasswordResetTests, E2E-07 | PASS |
| /api/auth/check-username/ | GET | None | AllowAny (throttled - new) | CheckUsernameTests, E2E-05 | PASS |
| /api/auth/profile/ | GET/PATCH | JWT | IsAuthenticated | ProfileAndPasswordTests | PASS |
| /api/auth/change-password/ | POST | JWT | IsAuthenticated | ProfileAndPasswordTests | PASS |
| /api/products/ | GET | Optional | Public | FilterAndSortTests, E2E-01/02 | PASS |
| /api/products/ | POST | JWT | Staff only | CatalogueAccessTests, ProductValidationTests | PASS |
| /api/products/{id}/ | GET/PUT/PATCH/DELETE | JWT for writes | Public read / staff write | CatalogueAccessTests | PASS |
| /api/products/{id}/toggle-stock/ | PATCH | JWT | IsAdminUser | ProductTests.test_toggle_stock_action | PASS |
| /api/products/{id}/set-stock/ | PATCH | JWT | IsAdminUser | ProductValidationTests.test_set_stock_validation | PASS |
| /api/products/categories/ | GET | None | Public (unpaginated) | CategoryListingTests | PASS |
| /api/products/category/{name}/ | GET | None | Public (unpaginated) | CategoryListingTests, E2E-03 | PASS |
| /api/cart/ | GET | JWT | IsAuthenticated | CartTests | PASS |
| /api/cart/add/ | POST | JWT | IsAuthenticated | CartTests, E2E-09 | PASS |
| /api/cart/remove/ | POST | JWT | IsAuthenticated | CartTests | PASS |
| /api/wishlist/ | GET | JWT | IsAuthenticated | WishlistTests, E2E-14 | PASS |
| /api/wishlist/add/ | POST | JWT | IsAuthenticated | WishlistTests, E2E-14 | PASS |
| /api/wishlist/remove/ | POST | JWT | IsAuthenticated | WishlistTests, E2E-14 | PASS |
| /api/orders/ | GET | JWT | Own orders only | OrderHistoryTests, E2E-12 | PASS |
| /api/orders/place-cod/ | POST | JWT | IsAuthenticated | CODCheckoutTests, E2E-12 | PASS |
| /api/orders/create-payment/ | POST | JWT | IsAuthenticated | RazorpayCreateTests (mock), E2E-13 (test mode) | PASS |
| /api/orders/verify-payment/ | POST | JWT | Own pending order only | RazorpayVerifyTests (mock) | PASS |
| /api/admin/dashboard/ | GET | JWT | IsAdminUser | AdminOrderTests, E2E-16 | PASS |
| /api/admin/users/ | GET | JWT | IsAdminUser | AdminUserTests | PASS |
| /api/admin/users/{id}/toggle-block/ | PATCH | JWT | IsAdminUser | AdminUserTests, E2E-21 | PASS |
| /api/admin/categories/ | GET/POST | JWT for POST | Public GET / admin POST | AdminCategoryTests | PASS |
| /api/admin/categories/{id}/ | PATCH/DELETE | JWT | IsAdminUser | AdminCategoryTests, E2E-20 | PASS |
| /api/admin/orders/ | GET | JWT | IsAdminUser | AdminOrderTests | PASS |
| /api/admin/orders/{id}/update-status/ | PATCH | JWT | IsAdminUser | AdminOrderTests, E2E-17 | PASS |
| /api/admin/products/ | GET/POST | JWT | IsAdminUser | AdminProductTests, E2E-18 | PASS |
| /api/admin/products/{id}/ | GET/PUT/PATCH/DELETE | JWT | IsAdminUser | AdminProductTests, E2E-19 | PASS |
| /api/ai/chat/ | POST | None | AllowAny (throttled) | - | NOT TESTED |
| /swagger/, /redoc/ | GET | None | Public | - | NOT TESTED |

---

## 6. Security audit

| ID | Area | Finding | Risk | Related | Recommendation | Status |
|---|---|---|---|---|---|---|
| SEC-01 | Authorization / IDOR | Customers cannot read or modify another user's cart, wishlist, orders or payment verification (all queries scoped to request.user) | - | - | Keep scoping pattern for new endpoints | Verified OK |
| SEC-02 | Authorization | All /api/admin/* endpoints return 401 (anon) / 403 (customer); catalogue writes are staff-only | - | - | - | Verified OK |
| SEC-03 | Session revocation | Blocked users kept API access via unexpired access tokens | High | BUG-011 | Per-request blocked check | Fixed |
| SEC-04 | Token handling | Verification tokens reusable as password-reset tokens | Medium | BUG-018 | Separate token generator | Fixed |
| SEC-05 | Payment integrity | Server-side totals, HMAC signature check, gateway amount/status cross-check, replay protection, row locking | - | - | - | Verified OK |
| SEC-06 | Payment integrity | Customer could be charged for unavailable stock | High | BUG-010 | Pre-payment stock check + FAILED/refund trail | Fixed |
| SEC-07 | Payment reliability | No webhook; captured payments can be orphaned | High | BUG-039 | Signed webhook | Fixed (2026-12-24, FastAPI `/api/orders/razorpay-webhook/`) |
| SEC-08 | Input validation | Unvalidated shipping address (500s, empty orders) | High | BUG-009 | Serializer validation | Fixed |
| SEC-09 | Input validation | Non-numeric ids -> 500 | Medium | BUG-021 | Parse ids | Fixed |
| SEC-10 | SQL injection | ORM only; no raw()/extra()/cursor(); injection strings in search return empty results | - | - | - | Verified OK |
| SEC-11 | XSS | React escapes output; no dangerouslySetInnerHTML; HTML emails now escaped | Low | BUG-033 | CSP header recommended | Fixed |
| SEC-12 | Token storage | JWT in localStorage | Medium | BUG-042 | httpOnly cookie for refresh token | Open |
| SEC-13 | CSRF | JWT Authorization header, no DRF session auth -> CSRF not applicable to API; Django admin keeps CSRF middleware | - | - | - | Verified OK |
| SEC-14 | CORS | Allow-all only when DEBUG and no CORS_ALLOWED_ORIGINS; production must set the env var | Low | BUG-041 | Set CORS_ALLOWED_ORIGINS in production | Configuration |
| SEC-15 | Secrets | Secrets loaded from .env (gitignored); none hardcoded in source. Weak SECRET_KEY | High | BUG-041 | Rotate SECRET_KEY; keep .env out of VCS | Fixed (2026-12-24: API refuses to start with a key under 50 characters when DEBUG=False) |
| SEC-16 | Rate limiting | Login/register/forgot throttled; reset-password was not | Low | BUG-035 | Scoped throttle | Fixed |
| SEC-17 | Account enumeration | Forgot-password returns identical response; check-username and register reveal usernames (accepted for UX, throttled) | Low | - | Accepted risk | Accepted |
| SEC-18 | Production hardening | DEBUG=True, no HSTS/SSL redirect/secure cookies, public Swagger | High | BUG-041; BUG-048 | See Deployment Readiness | Fixed (2026-12-24: DEBUG-gated docs, HSTS option, allowed hosts, security headers) |

---

## 7. Performance

* **N+1 queries fixed** in cart, wishlist, order history and the admin user list, and checkout now locks all products in one ordered query with bulk insert/update (BUG-026). Verified with `assertNumQueries`: the cart costs 6 queries for 6 items, and order history costs 5 queries regardless of size.
* **Unnecessary requests removed:**
  * the Shop no longer fires a stale or out-of-range request on every filter change (BUG-025)
  * signup no longer calls a 404 endpoint on every keystroke (BUG-019)
  * Celery publishing no longer blocks requests for about 60 s when Redis is down (BUG-013)
* **Open:**
  * About 37 MB of media: `bg.jpg` is 11.7 MB, `favicon.jpg` is 9.7 MB, and the three videos total 15.7 MB.
  * The JS bundle is a single 935 KB chunk.
  * Admin endpoints are unpaginated (BUG-044, BUG-045).

---

## 8. Complete issue list

### 8.1 Fixed / mitigated (38)

| ID | Severity | Module | File(s) | Problem | Root cause | Fix | Status | Verification |
|---|---|---|---|---|---|---|---|---|
| BUG-001 | Critical | Auth (frontend) | src/pages/ForgotPassword.jsx; src/pages/ResetPassword.jsx | Forgot-password and reset-password pages call non-existent endpoints (HTTP 404) - password recovery completely broken | Pages posted to 'accounts/forgot-password/' and 'accounts/reset-password/'; backend routes are mounted at /api/auth/. | Point both calls at auth/forgot-password/ and auth/reset-password/. | Fixed | E2E-07 PASS (email link -> reset -> login with new password); backend PasswordResetTests PASS |
| BUG-002 | High | Auth (frontend) | src/api/axios.js | Rotated refresh token discarded -> users logged out on the second token refresh | Backend has ROTATE_REFRESH_TOKENS + BLACKLIST_AFTER_ROTATION; the interceptor stored only the new access token, so the next refresh used a blacklisted token. | Store response.data.refresh after every refresh. | Fixed | E2E-15 PASS (two consecutive forced refreshes); LoginLogoutTests.test_refresh_rotates_and_logout_blacklists PASS |
| BUG-003 | High | Cart / pricing | src/pages/Cart.jsx | Client-side coupon 'BOOK10' showed 10% off in the cart but the customer was charged full price | Discount existed only in React state; backend totals (correctly) ignore client amounts. | Removed the client-only coupon UI and discount maths. Server-side coupons recommended (OPT-03). | Fixed | E2E-10 PASS (cart total = charged total; no coupon UI) |
| BUG-004 | High | Admin catalogue | src/Admin/AdminProductForm.jsx | Admin could not create/save a book without an offer price | Empty offer price sent as 'NaN' (parseFloat('')), and the input carried HTML 'required'. | Send '' (stored as NULL) when empty; field marked optional. | Fixed | E2E-18 PASS; AdminProductTests.test_create_product_without_offer_price_multipart PASS |
| BUG-005 | High | Admin catalogue | Backend/admin_panel/views.py | Admin product delete was a HARD delete (inconsistent with soft delete elsewhere) | AdminProductDetailView.delete called product.delete(): cascaded to cart rows and nulled OrderItem.product (order history lost images/links). | Soft delete (is_deleted=True); admin list/detail exclude deleted books. | Fixed | E2E-19 PASS; AdminProductTests.test_delete_is_soft_and_hidden_from_admin_list PASS |
| BUG-006 | High | Admin catalogue | Backend/admin_panel/views.py; Backend/products/models.py | Deleting a category hard-deleted every book in it | Product.category uses on_delete=CASCADE and the view deleted unconditionally. | Refuse with HTTP 409 and a clear message while the category has active books (no schema change). | Fixed | E2E-20 PASS; AdminCategoryTests PASS |
| BUG-007 | High | Orders | Backend/admin_panel/views.py | Cancelling an order did not return its stock | Status update only changed the status field. | On transition to CANCELLED, add item quantities back with F() updates inside the locked transaction. | Fixed | E2E-17 PASS (stock 6 -> 8); AdminOrderTests.test_cancel_restores_stock PASS |
| BUG-008 | High | Payments / admin reporting | Backend/admin_panel/views.py; Backend/admin_panel/serializers.py; Backend/orders/views.py; src/pages/MyOrders.jsx | Abandoned Razorpay checkouts appeared as PENDING 'Cash on Delivery' orders, were counted as revenue and could be shipped | Every 'Pay now' click creates a PENDING order; payment method was inferred from razorpay_payment_id (only set after payment). | Detect online orders by razorpay_order_id; hide unpaid attempts from customer/admin lists (admin ?include_abandoned=true); exclude from revenue/pending; block PROCESSING/PAID for unverified online orders. | Fixed | E2E-13, E2E-16 PASS; AdminOrderTests (dashboard, list, unpaid online) PASS |
| BUG-009 | High | Checkout | Backend/orders/views.py; Backend/orders/serializers.py | Shipping address not validated server-side (empty address accepted; wrong type or over-long values -> HTTP 500) | request.data['shipping_address'] written straight to the model with .get(). | ShippingAddressSerializer (required fields, 10-digit mobile, 6-digit PIN, column max lengths) for COD and Razorpay. | Fixed | CODCheckoutTests.test_address_validation (6 cases) PASS |
| BUG-010 | High | Payments | Backend/orders/views.py | Customer could pay online for out-of-stock / deleted books; captured payment then left as anonymous PENDING order | Stock was only checked after payment, during verification; deleted products never checked. | Check stock + availability before creating the Razorpay order; if fulfilment still fails after capture, mark order FAILED with the payment id and log 'REFUND REQUIRED'. | Fixed | RazorpayCreateTests.test_stock_checked_before_taking_payment, RazorpayVerifyTests.test_captured_payment_with_sold_out_stock_is_recorded_as_failed PASS (refund itself still manual - BUG-040) |
| BUG-011 | High | Auth / security | Backend/accounts/authentication.py (new); settings.py | Blocked users kept full API access with existing access tokens (up to 60 min) | Profile.is_blocked was checked only at login; JWT auth does not know about it. | ActiveUserJWTAuthentication rejects blocked users on every request. | Fixed | E2E-21 PASS; test_blocked_user_existing_access_token_rejected PASS |
| BUG-012 | High | Cart | Backend/cart/views.py | Rejected 'add to cart' (over stock) left a phantom quantity-1 item in the cart | get_or_create inserted the row, then the early 'return Response(400)' inside transaction.atomic() committed it. | transaction.set_rollback(True) before returning the error. | Fixed | Found by browser E2E; regression test proven to FAIL without fix and PASS with it; E2E-09/10 PASS |
| BUG-013 | High | Registration / infrastructure | Backend/bookstore_backend/settings.py | Registration hung ~60 s and then failed (503) whenever Redis was not running | Celery result backend retries plus default publish retry; results are never used. | CELERY_TASK_IGNORE_RESULT, short publish-retry policy and broker timeouts: now fails in ~4 s with a clean 503. Registration still REQUIRES Redis + a Celery worker. | Mitigated | Measured: .delay() with Redis down 60 s -> 4.2 s. Original test (503 != 201) now PASS via eager mode in tests |
| BUG-014 | Medium | Admin orders | src/Admin/AdminOrders.jsx | Order status dropdown showed 'PENDING' for processing/shipped/delivered orders; PAID/FAILED missing | Option values were mixed case ('Processing') while the API returns upper case. | Upper-case values with display labels; all 7 statuses. | Fixed | E2E-17 PASS (dropdown reflects PROCESSING after reload) |
| BUG-015 | Medium | Cart (frontend) | src/pages/Cart.jsx | Cart item links pointed to /product//product/<slug> (Not Found) | createBookSlug() already returns '/product/...', and Cart prefixed it again. | Use the slug path directly. | Fixed | E2E-10 PASS (links /product/dracula-1) |
| BUG-016 | Medium | Frontend config | src/utils/media.js (new); Item.jsx; Cart.jsx; ProductDetails.jsx; Wishlist.jsx; MyOrders.jsx; AdminProductList.jsx | Book cover URLs hardcoded to http://127.0.0.1:8000 (broken images in any deployment) | BACKEND_URL constants duplicated in 5 components. | Shared getMediaUrl() derived from VITE_API_BASE_URL. | Fixed | E2E-01 PASS (covers served from configured backend :8010) |
| BUG-017 | Medium | Registration | Backend/accounts/serializers.py | Registration skipped password validators; email optional; duplicate emails allowed | RegisterSerializer never called validate_password; email not required/unique (forgot-password picks .first()). | Run AUTH_PASSWORD_VALIDATORS; email required and unique (case-insensitive). | Fixed | RegistrationTests (weak password, duplicate email, missing email) PASS; E2E-05 PASS |
| BUG-018 | Medium | Auth / security | Backend/accounts/token_utils.py; Backend/accounts/views.py | Email-verification tokens were also valid password-reset tokens and reusable | Both flows used the same PasswordResetTokenGenerator. | Dedicated EmailVerificationTokenGenerator (own salt, single-use via is_active); legacy links still verify inactive accounts. | Fixed | EmailVerificationTests (4) PASS |
| BUG-019 | Medium | Registration (frontend) | src/pages/Signup.jsx; Backend/accounts/views.py | Signup called a missing check-username endpoint (404 on every keystroke) and hid all validation errors | Endpoint never implemented; UI read err.response.data.detail only. | Added throttled GET /api/auth/check-username/; UI shows field errors; username URL-encoded. | Fixed | E2E-05 PASS; CheckUsernameTests PASS |
| BUG-020 | Medium | Auth | Backend/accounts/views.py | Unverified users were told 'Invalid credentials' | ModelBackend returns None for inactive users. | If the password is correct for an inactive account, return 403 'Please verify your email'. | Fixed | test_unverified_user_told_to_verify PASS; E2E-06 PASS |
| BUG-021 | Medium | Cart / wishlist | Backend/cart/views.py; Backend/wishlist/views.py | Non-numeric product_id returned HTTP 500 | Raw value passed to the ORM (ValueError). | parse_product_id() -> 400. | Fixed | test_invalid_product_id_is_400_not_500 PASS |
| BUG-022 | Medium | Wishlist | Backend/wishlist/views.py | Wishlist accepted and displayed soft-deleted books | No is_deleted filter. | Filter on add and on read (Prefetch). | Fixed | WishlistTests PASS |
| BUG-023 | Medium | Catalogue validation | Backend/products/serializers.py | Negative prices, offer price above price and duplicate category names were accepted | No serializer validation. | validate() for prices; case-insensitive unique category names (serializer level, no migration). | Fixed | ProductValidationTests, AdminCategoryTests PASS |
| BUG-024 | Medium | Catalogue | Backend/products/views.py | Category page showed only the first 8 books; category filter list capped at 8 | Global PAGE_SIZE=8 applied to endpoints whose UI has no paging. | pagination_class=None on category list and category-products endpoints. | Fixed | CategoryListingTests PASS; E2E-03 PASS (11 books) |
| BUG-025 | Medium | Shop (frontend) | src/pages/Shop.jsx | Changing a filter while on page N requested page N first (often 404, blank grid) and could show stale results | Separate 'reset page' effect + no stale-response guard. | Reset page in the same state update; ignore superseded responses. | Fixed | E2E-02 PASS (no out-of-range request; correct results) |
| BUG-026 | Medium | Performance | cart/views.py; wishlist/views.py; orders/views.py; admin_panel/views.py | N+1 queries (cart, wishlist, order history, admin users) and two lock queries per cart item at checkout | Missing prefetch/select_related; per-item select_for_update. | Prefetch/select_related; one ordered select_for_update for all products; bulk_create/bulk_update. | Fixed | assertNumQueries: cart GET = 6 queries for 6 items; order history = 5 queries |
| BUG-027 | Medium | Payments (frontend) | src/pages/Payment.jsx | Payment-verification failures showed a generic message | UI read .detail; backend returns .error. | Read .error first. | Fixed | Code review (NOT TESTED in browser - needs a real failed payment) |
| BUG-028 | Medium | Auth (frontend) | src/api/axios.js; src/context/AuthContext.jsx | When the session could not be refreshed the UI still showed the user as logged in | Interceptor cleared localStorage but not React state. | Dispatch 'auth:logout' event; AuthContext clears user. | Fixed | Code review + E2E-15 (refresh path) |
| BUG-029 | Medium | Payments | Backend/orders/views.py | Razorpay outage or missing keys produced HTTP 500 | client.order.create unguarded; KEY_SECRET None -> AttributeError. | 502 on gateway errors, 503 when keys missing. | Fixed | test_gateway_error_returns_502_not_500, test_missing_keys_returns_503 PASS |
| BUG-030 | Medium | Admin reporting | src/Admin/AdminOrderStats.jsx | Order-stats page counted cancelled orders as revenue and bucketed PAID/FAILED as pending | Revenue summed every order; status list incomplete. | Exclude CANCELLED/FAILED (same rule as dashboard); add PAID/FAILED. | Fixed | Code review + build (NOT TESTED in browser) |
| BUG-031 | Low | Cart (frontend) | src/context/CartContext.jsx; ProductDetails.jsx; Wishlist.jsx | Buy Now navigated before add finished; add errors generic; 'move to cart' removed from wishlist even if add failed | addToCart returned nothing and swallowed backend messages. | addToCart returns success flag and shows backend reason. | Fixed | E2E-09 PASS |
| BUG-032 | Low | Orders (frontend) | src/pages/MyOrders.jsx; Backend/orders/serializers.py | A COD order marked PAID by admin was labelled 'Razorpay (Online)' | Label derived from status. | API exposes payment_method; UI uses it. | Fixed | E2E-12 PASS (COD label) |
| BUG-033 | Low | Email | Backend/orders/tasks.py | User-controlled values (name, address, titles) inserted unescaped into HTML emails | f-string HTML. | django.utils.html.escape on all dynamic values. | Fixed | Code review; confirmation email rendered in E2E-12 |
| BUG-034 | Low | Email | Backend/accounts/tasks.py | Reset email claimed the link expires in 1 hour; it is valid for 3 days | Hardcoded text vs PASSWORD_RESET_TIMEOUT default. | Text derived from PASSWORD_RESET_TIMEOUT. | Fixed | test_full_reset_flow_from_email_link PASS |
| BUG-035 | Low | Auth / security | Backend/accounts/views.py | Reset-password endpoint had no rate limit | Missing throttle. | Scoped 'auth' throttle. | Fixed | Code review |
| BUG-036 | Low | Tooling | eslint.config.js; src/** | ESLint reported 5,421 problems (5,323 from Backend/venv) and 98 real issues in src | Backend folder not ignored; unused vars; dead commented code with irregular whitespace. | Ignore Backend/; fix unused code; remove 311 lines of commented-out Shop code. | Fixed | npx eslint . -> 0 errors, 2 warnings |
| BUG-037 | Low | Observability | orders/views.py; admin_panel/views.py | print() used for errors (lost in production) | - | logging with logger.exception. | Fixed | Code review |
| BUG-038 | Low | Code quality | src/context/CartContext.jsx | Dead placeOrder() called non-existent endpoint orders/place/ | Leftover from an earlier implementation. | Removed. | Fixed | Build + lint |

### 8.2 Remaining open issues (14)

| ID | Severity | Module | File(s) | Problem | Root cause | Recommended solution | Status | Notes |
|---|---|---|---|---|---|---|---|---|
| BUG-039 | High | Payments | Backend/orders (missing) | No Razorpay webhook: if the browser closes after payment, money is captured but the order stays unpaid | Confirmation depends solely on the browser calling verify-payment. | Add payment.captured / order.paid webhook with signature verification and idempotent fulfilment. | Fixed (2026-12-24) | PASS: 12 pytest cases in `backend/app/tests/test_payments.py` (signature, ignored events, amount/currency mismatch, webhook-then-verify, verify-then-webhook, repeated deliveries, simultaneous webhook + verify, refund-needed path) |
| BUG-040 | High | Payments | backend/app/services/payment_service.py | Refunds for captured-but-unfulfillable payments are manual | No refund integration. | Admin 'Refund' action calling client.payment.refund for FAILED orders with a payment id. | Fixed (2026-12-24) | PASS: 9 pytest refund cases (FAILED and CANCELLED refunds, never twice incl. simultaneous clicks, not refundable states, gateway failure records nothing, staff only); browser check 7/7 |
| BUG-041 | High | Deployment security | Backend/.env; Backend/bookstore_backend/settings.py | Weak SECRET_KEY (<32 bytes, Django W009, JWT InsecureKeyLengthWarning); DEBUG=True; HSTS/SSL redirect/secure cookies unset | Development configuration. | Generate a 50+ char random key; DEBUG=False; set SECURE_* settings behind HTTPS (see Deployment sheet). | Fixed (2026-12-24) | PASS: test_security.py (weak key refused in production, headers, HSTS, allowed hosts, strict CORS); production-mode run: headers present, /docs 404, wrong host 400 |
| BUG-042 | Medium | Auth / security | src/api/axios.js; AuthContext.jsx | JWTs stored in localStorage (readable by any XSS) | Design choice. | Move refresh token to an httpOnly, Secure, SameSite cookie; keep short-lived access token in memory; add CSP. | Open | Architecture change - needs approval |
| BUG-043 | Medium | Accounts | Backend/accounts/views.py | Profile email can be changed without verifying the new address | PATCH writes email directly. | Send verification to the new address before switching. | Fixed (2026-12-24) | PASS: new email applied only via the link sent to it (5 pytest cases + browser check) |
| BUG-044 | Medium | Performance | Backend/admin_panel/views.py | Admin products/orders/users endpoints return all rows (no pagination) | APIView lists without paging. | Paginate server-side and add paging to admin tables. | Open | - |
| BUG-045 | Medium | Frontend performance | src/assets/images/bg.jpg; public/favicon.jpg; src/assets/videos; build | Heavy assets: bg.jpg 11.7 MB, favicon.jpg 9.7 MB, 3 videos 15.7 MB; single 935 KB JS chunk | Unoptimised media; no code splitting. | Compress/convert to WebP/AVIF, 32-64 px favicon, lazy-load videos, route-level React.lazy. | Fixed (2026-12-24) | Measured in Chrome: home page 40.8 MB / 110 requests -> 6.7 MB / 52 requests (bg 11.4 MB -> 148 KB, favicon 9.5 MB -> 8 KB, videos 15.4 -> 5.0 MB, tiles WebP, Razorpay script only on /payment); Next.js splits code per route |
| BUG-046 | Low | Code quality | Backend/phase1_writer.py | Script overwrites source files with old content if executed | One-off code generator left in repo. | Delete (with approval). Also unused: admin_panel/middleware.py, src/Admin/AdminLogin.jsx (fully commented), Backend/seed_data.py (commented), db.json, src/context/ShopContext.jsx (commented). | Fixed (2026-12-24) | Script removed with the Django backend (switch-over, #10) |
| BUG-047 | Low | Accounts | Backend/accounts | No 'resend verification email' option | Not implemented. | Throttled resend endpoint + link on login page. | Fixed (2026-12-24) | PASS: resend link on the login page; same answer for every username (pytest + browser check) |
| BUG-048 | Low | Deployment security | Backend/bookstore_backend/urls.py | Swagger/Redoc and media serving exposed unconditionally | No DEBUG gating. | Serve API docs to staff only (or DEBUG only); serve media via storage/CDN in production. | Fixed (2026-12-24) | PASS: /docs, /redoc, /openapi.json return 404 unless API_DOCS=True (test_security.py); media stays served by the API (use a volume or object storage in production) |
| BUG-049 | Low | Tooling | Backend/requirements.txt | requirements.txt is UTF-16 encoded | Saved from PowerShell redirection. | Re-save as UTF-8 (pip detects the BOM, but diff/grep/Dependabot/CI tooling often do not). | Fixed (2026-12-24) | Django requirements removed; backend/requirements.txt is plain ASCII |
| BUG-050 | Low | Deployment | Backend/bookstore_backend/settings.py | ALLOWED_HOSTS always includes '.onrender.com' | Hardcoded suffix. | Drive entirely from the ALLOWED_HOSTS env var. | Fixed (2026-12-24) | Django settings removed; ALLOWED_HOSTS comes only from the environment |
| BUG-051 | Low | Data hygiene | Backend/orders | Unpaid online checkout rows accumulate forever | Each 'Pay now' creates a row. | Periodic Celery beat task to mark >24h unpaid attempts FAILED. | Open | - |
| BUG-052 | Low | Code quality | src/context/CartContext.jsx; src/pages/Profile.jsx | Two react-hooks/exhaustive-deps warnings remain | Functions declared in component body used in effects. | Wrap fetchers in useCallback and list them as dependencies. | Fixed (2026-12-24) | eslint: 0 errors, 0 warnings |

---

## 9. Code quality

| ID | Area | Files | Issue | Improvement | Priority | Status |
|---|---|---|---|---|---|---|
| CQ-01 | Dead code | App.jsx, AuthContext.jsx, CartContext.jsx, Payment.jsx, ProductDetails.jsx, Signup.jsx, Login.jsx, ... | Large commented-out previous implementations at the top of many files (Shop.jsx had 311 lines - removed) | Delete remaining commented blocks; rely on version control | Medium | Partially fixed |
| CQ-02 | Unused files | phase1_writer.py, seed_data.py, admin_panel/middleware.py, src/Admin/AdminLogin.jsx, src/context/ShopContext.jsx, db.json, unused dummyBooks export in src/assets/data.jsx (its categories export IS used by Categories.jsx) | Leftovers from json-server prototype and one-off scripts (corrected 2026-12-23: data.jsx itself is still in use) | Delete after approval (BUG-046) | Medium | Open |
| CQ-03 | No version control | project root | Folder is not a git repository - no history, no review, no rollback | git init, commit, protect main, CI running tests + lint + build | High | Open |
| CQ-04 | Duplicated APIs | products/views.py vs admin_panel/views.py | Two parallel product CRUD APIs with different serializers/behaviour | Keep one (ViewSet) and retire the other | Medium | Open |
| CQ-05 | Duplicate serializers | admin_panel/serializers.py vs orders/serializers.py | OrderItemSerializer duplicated; admin ProductSerializer unused | Share serializers; CategorySerializer now shared | Low | Partially fixed |
| CQ-06 | Business constants | orders/views.py, Cart.jsx, Payment.jsx, AddressForm.jsx | Shipping rule (Rs 499 / Rs 40) duplicated in 4 places | Expose from API (cart summary endpoint) and render only | Medium | Open |
| CQ-07 | Testing | all apps | No tests existed for cart/orders/wishlist/admin (4 tests total, 1 failing) | 105 backend tests added; add frontend unit tests (Vitest + RTL) and keep the Playwright suite | High | Partially fixed |
| CQ-08 | Lint config | eslint.config.js | Linted the Python venv; JSX args flagged | Fixed config | Low | Fixed |
| CQ-09 | Logging | orders, admin_panel | print() for errors | logging | Low | Fixed |
| CQ-10 | Hook deps | CartContext.jsx, Profile.jsx | exhaustive-deps warnings | useCallback | Low | Open |
| CQ-11 | README | README.md | Still the Vite template README; setup lives in Backend/Docs/Devop.md | Write project README (setup, env vars, services, tests) | Medium | Open |
| CQ-12 | Encoding | Backend/requirements.txt | UTF-16 file | Convert to UTF-8 | Low | Open |
| CQ-13 | Model integrity | products/models.py | Category.name not unique at DB level; Product.category CASCADE | Add unique constraint + PROTECT via migration after cleaning duplicates (needs approval) | Medium | Open |

---

## 10. Improvement recommendations

### Must fix now
| ID | Recommendation | Why | Files | Approach | Benefit | Priority |
|---|---|---|---|---|---|---|
| REC-01 | Production security settings | Weak key, DEBUG, no HSTS | settings.py, .env | Env-driven SECURE_* block; strong key | Closes deploy warnings | Critical |
| REC-02 | Razorpay webhook + refunds | Orphaned/charged-without-order payments | orders, admin_panel | Signed webhook, idempotent fulfil; refund action | Financial correctness | Critical |
| REC-03 | Run Celery worker + Redis (or sync fallback) | Registration depends on it | deployment | Supervisor/systemd or managed Redis | Working signup/email | High |
| REC-04 | Git + CI pipeline | No history/regression gate | repo | GitHub Actions: manage.py test, eslint, vite build | Safe releases | High |

### Should improve
| ID | Recommendation | Why | Files | Approach | Benefit | Priority |
|---|---|---|---|---|---|---|
| REC-05 | Optimise media and code-split | 37 MB media, 935 KB JS | assets, vite.config.js | WebP/AVIF, React.lazy per route | Faster loads | High |
| REC-06 | httpOnly refresh cookie + CSP | XSS token theft | axios.js, accounts | Cookie-based refresh endpoint | Stronger sessions | Medium |
| REC-07 | Paginate admin APIs | Unbounded responses | admin_panel | PageNumberPagination + UI paging | Scales with data | Medium |
| REC-08 | Single product API & shared serializers | Duplicate logic diverges | products, admin_panel | Retire admin product views | Less code | Medium |
| REC-09 | Server-side cart summary (subtotal, shipping, total) | Shipping rule duplicated 4x | cart, frontend | GET /api/cart/ returns totals | One source of truth | Medium |
| REC-10 | DB constraints: unique category name, PROTECT on Product.category | Integrity at DB level | products migration | Clean duplicates then migrate | Integrity | Medium |
| REC-11 | Frontend unit tests + keep Playwright E2E in repo | Only backend tests in repo | src, e2e/ | Vitest + RTL; Playwright with seeded DB | Regression safety | Medium |
| REC-12 | Server-side saved addresses; customer cancellation | localStorage addresses; no self-cancel | accounts/orders | Address model; cancel endpoint | Better UX | Medium |
| REC-13 | Error tracking & structured logs | print/console only | settings, main.jsx | Sentry SDK both sides | Faster incident response | Medium |

### Optional enhancements (not implemented, by request)
| ID | Recommendation | Why | Files | Approach | Benefit | Priority |
|---|---|---|---|---|---|---|
| OPT-01 | Ratings & reviews | Social proof | products | Review model, verified purchase | Conversion | Low |
| OPT-02 | Back-in-stock / price-drop notifications | Wishlist engagement | wishlist, Celery | Celery beat job | Retention | Low |
| OPT-03 | Server-side coupons | Replace removed fake coupon | new coupons app | Coupon model validated in checkout totals | Promotions | Low |
| OPT-04 | Inventory alerts & stock history | Ops visibility | products, admin | Low-stock threshold, ledger table | Fewer stock-outs | Low |
| OPT-05 | Sales analytics (server-side, date ranges) | Client-side stats will not scale | admin_panel | Aggregation endpoints | Insight | Low |
| OPT-06 | Invoices (PDF) and order detail page | Customer expectation | orders | WeasyPrint/ReportLab | Trust | Low |

### Immediate action plan
| ID | Action | Why | Files | Priority | Effort | Benefit | Status |
|---|---|---|---|---|---|---|---|
| ACT-01 | Rotate SECRET_KEY, set DEBUG=False and SECURE_* settings for production | Weak key undermines JWT/reset tokens; debug pages leak internals | Backend/.env, settings.py | P0 - before launch | S (1-2 h) | Closes BUG-041 | Done (2026-12-24) |
| ACT-02 | Implement signed Razorpay webhook | Captured payments can be orphaned if the browser closes | backend/app/routers/payments.py, services/payment_service.py | P0 - before launch | M (1 day) | No lost paid orders | Done (2026-12-24) |
| ACT-03 | Add admin refund action for FAILED captured payments | Customers charged without an order must be refunded | backend/app/routers/admin.py, services/payment_service.py, src/app/admin/orders/page.tsx | P0 - before launch | S-M | Financial correctness | Done (2026-12-24) |
| ACT-04 | Run Redis + Celery worker in every environment (or synchronous email fallback) | Registration/emails depend on it | deployment | P0 - before launch | S | Registration works | Done (2026-12-24: replaced by the PostgreSQL email outbox with retries; no Redis/Celery) |
| ACT-05 | Put the project under git with CI (tests, lint, build) | No history or automated regression protection | repo | P0 | S | Safe change management | Done (2026-12-24: GitHub + CI, #1-#2) |
| ACT-06 | Compress media and split the JS bundle | ~37 MB of media, 935 KB JS | src/assets, public, vite config | P1 | S-M | Much faster first load | Done (2026-12-24) |
| ACT-07 | Paginate admin endpoints | Will not scale with orders/users | admin_panel, Admin/*.jsx | P1 | M | Scalability | Open |
| ACT-08 | Move refresh token to httpOnly cookie + CSP | XSS token theft | axios.js, AuthContext, accounts | P1 | M | Security | In Progress (CSP done 2026-12-24; refresh-token cookie at deployment) |
| ACT-09 | Re-verify email on change; add resend-verification | Account takeover via typo'd email; stuck users | accounts | P2 | S | Account hygiene | Done (2026-12-24) |
| ACT-10 | Delete unused/dangerous files after review | phase1_writer.py can overwrite code | see CQ-02 | P2 | XS | Maintainability | Done (2026-12-24: unused and dangerous files removed) |
| ACT-11 | Do NOT rework: server-side totals, HMAC verification, row locking, soft delete in ViewSet, anti-enumeration forgot-password | Already implemented correctly and covered by tests | orders, products, accounts | - | - | Avoid regressions | Keep |

---

## 11. Feature gap analysis

| Feature | Area | State | Notes | Recommendation |
|---|---|---|---|---|
| Registration + email verification | Accounts | Implemented (fixed) | Now validated, single-use tokens | Add resend link |
| JWT login/logout/refresh/blacklist | Accounts | Implemented (fixed) | Rotation now handled by frontend | httpOnly cookie |
| Password reset | Accounts | Implemented (was broken) | Frontend endpoints fixed | - |
| Profile & change password | Accounts | Implemented | - | Email change re-verification |
| Catalogue browse/search/filter/sort | Catalogue | Implemented | Author/price/in-stock filters exist in API but not all in UI | Expose price/in-stock filters in Shop UI |
| Admin product/category CRUD | Admin | Implemented (fixed) | Soft delete; non-empty category protected | Bulk import (CSV) |
| Inventory (stock counts) | Catalogue | Implemented | Deducted at order, restored on cancel | Low-stock alerts, stock history |
| Cart | Cart | Implemented (fixed) | Max 20 per line, stock-checked | Guest cart merged at login |
| Wishlist | Wishlist | Implemented | - | Back-in-stock notifications |
| Checkout - COD | Orders | Implemented (fixed) | Address validated server-side | - |
| Checkout - Razorpay | Payments | Implemented | Webhook and refunds done (2026-12-24) | Partial refunds (optional) |
| Order history & tracking | Orders | Implemented | Timeline from status | Order detail page, invoice PDF |
| Customer order cancellation | Orders | Missing | Only admin can cancel | Allow cancel before SHIPPED |
| Saved addresses | Checkout | Partially implemented | Stored in browser localStorage only (lost across devices) | Persist addresses server-side |
| Admin dashboard & reports | Admin | Implemented (fixed) | Revenue rules unified | Date-range server-side analytics |
| Admin user management | Admin | Implemented (fixed) | Blocking now immediate | Audit log of admin actions |
| Email notifications | Notifications | Implemented | SMTP via PostgreSQL outbox with retries (2026-12-24) | Transactional provider (SES/SendGrid) |
| AI book assistant | Discovery | Implemented (not tested) | Gemini via LangChain | Cost limits, monitoring |
| Coupons / promo codes | Pricing | Missing (fake UI removed) | Was client-only | Server-side coupons (OPT-03) |
| Ratings & reviews | Catalogue | Missing | ProductDetails shows static stars | Verified-purchase reviews |
| Analytics / monitoring | Ops | Missing | No error tracking | Sentry + uptime checks |

---

## 12. Deployment readiness

| Area | Check | Current state | Required action | Status |
|---|---|---|---|---|
| Configuration | DEBUG=False in production | Enforced checks when DEBUG=False (strong key, docs off) | Set DEBUG=False in the production environment | READY |
| Configuration | Strong SECRET_KEY (50+ random chars) | API refuses to start in production with a shorter key | Generate one and store it as a secret | READY |
| Configuration | ALLOWED_HOSTS / CORS_ALLOWED_ORIGINS from env | Both from env; no hardcoded hosts; CORS limited to used methods/headers | Set env vars | READY |
| Configuration | FRONTEND_BASE_URL / VITE_API_BASE_URL set | Supported (media URLs now honour it) | Set per environment | READY |
| Security | HTTPS: SECURE_SSL_REDIRECT, HSTS, SECURE_PROXY_SSL_HEADER | SECURE_HSTS option; uvicorn --proxy-headers in Dockerfile; TLS terminated by the proxy | Set SECURE_HSTS=True and FORWARDED_ALLOW_IPS behind TLS | READY |
| Security | SESSION_COOKIE_SECURE / CSRF_COOKIE_SECURE | Not applicable since the FastAPI switch-over (no cookies; JWT in the Authorization header) | - | READY |
| Security | API docs restricted | Off unless DEBUG or API_DOCS=True | - | READY |
| Database | Migrations in sync and apply on empty DB | makemigrations --check clean; full migrate on fresh DB OK | Run migrate in release step | READY |
| Database | Backups | Unknown | Automated Postgres backups + restore test | NOT TESTED |
| Payments | Razorpay live keys configured server-side only | Test keys in .env | Swap to live keys at launch | WARN |
| Payments | Webhook | Implemented (2026-12-24) | Configure `RAZORPAY_WEBHOOK_SECRET` + dashboard webhook | PASS |
| Payments | Refund process | Admin refund action (2026-12-24) | Live refunds need a funded Razorpay balance | READY |
| Background jobs | Redis + Celery worker running | Not needed: email retry loop runs inside the API (2026-12-24) | Watch logs for EMAIL FAILED | READY |
| Email | SMTP credentials / provider | Gmail SMTP via app password | Use transactional provider; SPF/DKIM | WARN |
| Static/Media | collectstatic + WhiteNoise; media storage | staticfiles dir missing; media served by Django | collectstatic in build; S3/CDN for media | WARN |
| Frontend | Production build succeeds | vite build OK | - | READY |
| Frontend | Bundle/asset size | Home page about 3 MB at first paint, 4.8 MB after 8 s (was 40.8 MB); hero clips load one at a time; large cover uploads shrunk to 1200 px; code split per route | - | READY |
| Quality | Automated tests | 105 backend tests + 23 browser E2E steps passing | Run in CI | READY |
| Quality | Lint | 0 errors, 2 warnings | - | READY |
| Monitoring | Error tracking / uptime / logs | None | Sentry + uptime monitor | FAIL |
| Process | Version control | Not a git repository | git + CI | FAIL |

**Deployment verdict: NOT READY.** The FAIL items are configuration and payment-reliability work, not application defects.

---

## 13. Change log (files modified during this audit)

**Backend**
* `accounts/`
  * `serializers.py`: password validators; unique, required email
  * `views.py`: verify-email message, separate verification tokens, check-username, reset throttle
  * `token_utils.py`: token generators
  * `authentication.py` (new): blocked-user check
  * `tasks.py`: accurate expiry text
  * `urls.py`
* `products/serializers.py`, `products/views.py`: price and category validation; unpaginated category endpoints
* `cart/views.py`: id parsing, phantom-item rollback, prefetch
* `wishlist/views.py`: id parsing, soft-delete filtering, prefetch
* `orders/`
  * `views.py`: address validation, pre-payment stock check, gateway error handling, FAILED/refund trail, single-query locking, logging
  * `serializers.py`: ShippingAddressSerializer, `payment_method`
  * `models.py`: `is_online_payment` properties (no migration)
  * `tasks.py`: HTML escaping
* `admin_panel/views.py`, `admin_panel/serializers.py`:
  * product soft delete; 409 on deleting a non-empty category
  * stock restored on cancel; unpaid online orders can't be fulfilled
  * revenue and pending counts exclude abandoned checkouts; logging
* `bookstore_backend/settings.py`: auth class, throttle scope, Celery fail-fast, test-run overrides
* **Tests:**
  * `bookstore_backend/test_utils.py` (new)
  * `accounts/tests.py`, `products/tests.py`, `cart/tests.py`, `wishlist/tests.py`, `orders/tests.py`, `admin_panel/tests.py`

**Frontend**
* `src/api/axios.js`: store the rotated refresh token; logout event
* `src/context/AuthContext.jsx`, `src/context/CartContext.jsx`: forced logout; error messages; removed dead `placeOrder`
* `src/utils/media.js` (new), used by `Item.jsx`, `Cart.jsx`, `ProductDetails.jsx`, `Wishlist.jsx`, `MyOrders.jsx`, `AdminProductList.jsx`
* `src/pages/ForgotPassword.jsx`, `ResetPassword.jsx`, `Signup.jsx`, `Payment.jsx`, `Shop.jsx`, `Cart.jsx`, `MyOrders.jsx`, `Wishlist.jsx`, `ProductDetails.jsx`
* `src/Admin/AdminProductForm.jsx`, `AdminOrders.jsx`, `AdminOrderStats.jsx`, `AdminCategoryList.jsx`, `AdminProductList.jsx`
* `src/components/Title.jsx`, `eslint.config.js`

**Not changed:** no migrations were created. No data was deleted from your development database: all E2E work used a separate `bookstore_e2e` database and a scratch copy of `media/`. No files were deleted.

**UI-visible behaviour changes to be aware of:**
* The coupon box was removed from the cart, because it showed a discount that was never charged.
* Offer Price is now optional in the admin form.
* Abandoned online checkouts no longer appear in order lists. Admins can see them with `GET /api/admin/orders/?include_abandoned=true`.

---

## 14. How to reproduce the verification

```powershell
# Backend (needs PostgreSQL; Redis NOT required for tests)
cd Backend
venv\Scripts\python manage.py check
venv\Scripts\python manage.py makemigrations --check --dry-run
venv\Scripts\python manage.py test

# Frontend
cd ..
npx eslint .
npx vite build
```
