# API reference

- **Backend:** FastAPI (`backend/`), port 8000. The interactive docs are at `/docs` in development (`DEBUG=True` or `API_DOCS=True`). Responses keep the shapes below (DRF-style errors) for frontend compatibility.
- **Base URL:** `http://127.0.0.1:8000/api/` in development (frontend: `NEXT_PUBLIC_API_BASE_URL`).
- **Format:** JSON. Product create/update with an image uses `multipart/form-data`.
- **Auth:** send `Authorization: Bearer <access>`. Unless marked *Public*, an endpoint needs a logged-in user.

| Status | Meaning |
|---|---|
| 401 | Missing, expired or invalid token, or a blocked user |
| 403 | Logged in but not allowed (for example a customer calling `/admin/`) |

Errors are returned as `{"error": "..."}`, or as DRF field errors such as `{"field": ["msg"]}`.

Interactive docs (OpenAPI) are served at `/docs` and `/redoc` when `API_DOCS` is on (default: in development only).

## Accounts — `/api/auth/` (`backend/app/routers/auth.py`)

| Method | Path | Access | Body / params | Success response |
|---|---|---|---|---|
| POST | `register/` | Public, throttled | `username`, `email`, `password`, optional `confirm_password` (must equal `password` when sent: 400 `{confirm_password: [...]}`) | 201 `{success, message}`. The user stays inactive until verified. 400 field errors (password validators, duplicate email or username). The verification email is queued with the account and retried if sending fails, so a mail outage doesn't block signup. |
| POST | `login/` | Public, throttled | `username`, `password` | 200 `{success, access, refresh, user:{id, username, email, first_name, last_name, role, is_blocked, two_factor_enabled, date_joined}}`. An admin with 2FA gets `{success, two_factor_required: true, ticket}` instead (no tokens; the ticket lasts 5 minutes). 401 invalid; 403 blocked or unverified. |
| POST | `2fa/verify/` | Public, throttled | `ticket`, `code` (6-digit app code or a recovery code) | Same body as a normal login, with tokens marked as 2FA-checked. 400 wrong or reused code; 401 expired ticket. |
| GET | `2fa/` | Admin | — | `{enabled, recovery_codes_left}` |
| POST | `2fa/setup/` | Admin, throttled | `code` only when 2FA is already on (app or recovery code) | `{secret, otpauth_url, qr_svg}`. A new secret waits for its first code; the old one keeps working until then. |
| POST | `2fa/enable/` | Admin, throttled | `code` from the new app entry | Login body (2FA-checked tokens) plus `recovery_codes` (8, shown once). 400 wrong code. |
| POST | `2fa/recovery-codes/` | Admin, throttled | `code` | `{recovery_codes}` (new set; the old ones stop working). |
| POST | `token/refresh/` | Public | `refresh` | 200 `{access, refresh}`. **Store the new refresh token:** the old one is blacklisted. |
| POST | `logout/` | Auth | `refresh` (must belong to you) | 204 |
| GET | `check-username/?username=` | Public, throttled | 3–150 chars | 200 `{available: bool}` |
| GET | `verify-email/?uid=&token=` | Public | from the email link | 200 `{message}`; 400 `{error}` |
| POST | `forgot-password/` | Public, throttled | `email` | Always 200 (no user enumeration) |
| POST | `reset-password/` | Public, throttled | `uid`, `token`, `new_password` | 200; 400 `{error}` (invalid link or weak password) |
| GET / PATCH | `profile/` | Auth | PATCH: `first_name`, `last_name`, `email` | GET: User object. PATCH: `{message, user}`; names are saved at once. A **new email is not saved**: the response adds `pending_email`, and a confirmation link goes to that address. 400 `{email: [...]}` invalid, or `{error}` already used. |
| POST | `confirm-email-change/` | Public, throttled | `uid`, `email`, `token` (from the link) | 200 `{message}`; the account's email is now the new one. One use only; expires with the reset timeout. 400 invalid, expired, or address taken meanwhile. |
| POST | `resend-verification/` | Public, throttled | `username` | Always 200 with the same message; a new verification link is emailed only if the account exists and isn't verified (checked after the response, so timing reveals nothing). |
| POST | `change-password/` | Auth | `current_password`, `new_password`, `confirm_password` | 200. All refresh tokens are revoked. |

## Catalogue — `/api/products/` (`backend/app/routers/books.py`)

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `` (list) | Public | Paginated `{count, next, previous, results}`, 8 per page. Query params below. |
| GET | `{id}/` | Public | 404 if soft-deleted |
| POST, PUT, PATCH | `` / `{id}/` | Staff | Validates price ≥ 0 and offer_price ≤ price |
| DELETE | `{id}/` | Staff | Soft delete |
| PATCH | `{id}/toggle-stock/` | Staff | Stock 0 ↔ 10 |
| PATCH | `{id}/set-stock/` | Staff | `{quantity: int ≥ 0}` |
| GET | `languages/` | Public | The languages a book can have: `["English", "Malayalam", "Hindi", "Tamil"]` (list in `models/book.py`). Create and update accept `language` from this list (default English; any other value returns 400 `{"language": [...]}`). |
| GET | `categories/`, `categories/{id}/` | Public | List (unpaginated, by name): `[{id, name, book_count, cover}]`, where `book_count` counts the books the shop lists for that category (not deleted; sold-out included) and `cover` is the newest in-stock book's image, else the newest book's (or null). Detail: `{id, name}`. |
| GET | `category/{name}/` | Public | Unpaginated in-stock books of a category (name is case-insensitive) |

**List query params:**

| Param | Effect |
|---|---|
| `search` | Matches title or author |
| `category` | Category name; `All` means no filter |
| `language` | Book language (case-insensitive); `All` means no filter |
| `author` | Author filter |
| `min_price`, `max_price` | Filter on the effective price (offer price if set). Invalid values return 400. |
| `in_stock` | `true` or `false` |
| `popular` | `true` |
| `sort` | `price-asc`/`cheapest`, `price-desc`/`most-expensive`; anything else means newest first |
| `page` | Page number |

**Product object:** `id, title, author, description, language, price, offer_price, stock, is_in_stock, popular, image, category, category_name, created_at`

## Cart — `/api/cart/` (`backend/app/routers/cart.py`)

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `` | — | `{id, items:[{id, product, product_title, product_price, product_offer_price, product_image, quantity}]}` |
| POST | `add/` | `product_id`, `quantity` (default 1), `is_set` (bool) | Adds to the line, or sets it when `is_set` is true. 0 with `is_set` removes the line. Max 20 per line and never above stock: 400 `{error: "Only N units are available."}`. 400 invalid id; 404 unknown or deleted product. |
| POST | `remove/` | `product_id` | Removes the line |

## Wishlist — `/api/wishlist/`

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `` | — | `{id, products:[Product]}` (deleted books hidden) |
| POST | `add/` | `product_id` | 404 for deleted books |
| POST | `remove/` | `product_id` | |

## Orders & payments — `/api/orders/` (`backend/app/routers/orders.py, routers/payments.py`)

Checkout requests send `shipping_address`, shaped like this:

```json
{"full_name": "Asha Reader", "phone": "9876543210", "address_line1": "12 Library Road",
 "address_line2": "optional", "city": "Kochi", "state": "Kerala", "pincode": "682001"}
```

The phone must be a valid 10-digit Indian mobile number (a `+91` prefix is accepted) and the PIN must be 6 digits.

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `` | — | Your orders (abandoned online checkouts excluded): `[{id, order_number:"ORD-1000N", status, total_price, created_at, razorpay_order_id, razorpay_payment_id, refunded_at (null unless refunded), payment_method:"COD"/"ONLINE", shipping_*, items:[{id, product, product_title, book_title, quantity, price, product_image}]}]` |
| POST | `place-cod/` | `shipping_address` | 200 `{message, order_id}`. 400 for address, stock, deleted book or empty cart. |
| POST | `create-payment/` | `shipping_address` | 200 `{razorpay_order_id, amount (paise), currency, key, db_order_id}`. 400 (address, stock); 502 (gateway down); 503 (keys missing). |
| POST | `verify-payment/` | `db_order_id`, `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature` | 200 `{message, order_id}`, also when the order is already PAID with this same payment (e.g. the webhook came first); nothing runs twice. 400 if the signature or gateway data don't match, or if the payment was captured but couldn't be fulfilled (order set to FAILED, refund needed). 404 not your order, or already processed with another payment / in another state. 502 gateway lookup failed. |
| POST | `razorpay-webhook/` | Razorpay event JSON; header `X-Razorpay-Signature` (HMAC-SHA256 of the raw body with `RAZORPAY_WEBHOOK_SECRET`). **No JWT**: called by Razorpay. | 200 `{"status": "ok"}`. Fulfils the order on `payment.captured` / `order.paid` when the payment is captured for the order's exact amount in INR; other events, unknown orders and already handled orders are acknowledged and ignored. 400 bad signature or body. 503 secret not configured. |

## Administration — `/api/admin/` (`backend/app/routers/admin.py`; all staff-only unless noted)

**Two-factor login is required:** every staff-only endpoint (here and the book/category writes) also needs a token from a 2FA-checked login (`mfa` claim). Otherwise it returns 403 `{"detail": ..., "code": "two_factor_required"}`; an admin without 2FA sets it up through `/api/auth/2fa/setup/` and `enable/`.

| Method | Path | Notes |
|---|---|---|
| GET | `dashboard/` | `{totalProducts, totalUsers, totalOrders, deliveredOrders, pendingOrders, outOfStock, paidOrders, refundsDue, totalRevenue, recentOrders, outOfStockProducts}`. `paidOrders` (paid, not processed yet) and `refundsDue` (captured payment on a failed or cancelled order, not refunded) feed the admin header bell. |
| GET | `users/` | All users (User object) |
| PATCH | `users/{id}/toggle-block/` | `{message, is_blocked}`. You can't block yourself or another admin. |
| GET | `categories/` | **Public** |
| POST | `categories/` | `{name}` (unique, case-insensitive) |
| PATCH, DELETE | `categories/{id}/` | DELETE returns 409 while the category has active books |
| GET | `orders/` | `?include_abandoned=true` also returns unpaid online checkouts. Row: `id, order_number, customer_name, status, total, created_at, razorpay_payment_id, razorpay_refund_id, refunded_at, refundable, items, payment_method, shipping_full_name, shipping_phone, shipping_address_line1, shipping_address_line2, shipping_city, shipping_state, shipping_pincode`. Each item has `book_title` (the saved title, or the book's current title for old orders saved without one). `refundable` is decided by the server: a captured online payment on a FAILED or CANCELLED order, not refunded yet. |
| PATCH | `orders/{id}/update-status/` | `{status}` (case-insensitive). Follows the transition table in `docs/DATABASE.md`; cancelling restores stock; queues a status email. |
| POST | `orders/{id}/refund/` | Full refund of the captured Razorpay payment. Only when `refundable`; the order row is locked during the call, so a double click refunds once. 200 the updated order row; queues a "Refunded" email. 400 not refundable / already refunded; 404 unknown order; 502 Razorpay rejected the refund (nothing recorded); 503 keys missing. |
| GET, POST | `products/` | Active books / create (multipart; send `offer_price=""` for no discount). Cover: max 5 MB; large covers are stored as a 1200 px JPEG |
| GET, PUT, PATCH, DELETE | `products/{id}/` | DELETE is a soft delete |
| — | `products/{id}/toggle-stock/` | Routed to the same detail view as `products/{id}/` (legacy alias; the UI doesn't use it) |

## AI assistant — `/api/ai/chat/`

| Method | Access | Body | Response |
|---|---|---|---|
| POST | Public, throttled | `message` (≤ 500 chars), optional `history` (`[{role, content}]`, last 6 user turns used) | `{answer}`. Catalogue questions (price limits, category, author, in stock, cheapest) are answered from the database. Others go to Gemini. 503 if not configured; 502 if the model fails. |
