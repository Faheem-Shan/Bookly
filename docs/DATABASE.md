# Database

PostgreSQL, configured by `DATABASE_URL` in `backend/.env`. SQLAlchemy 2 models live in `backend/app/models/`; the schema is managed by **Alembic** (`backend/alembic/`).

**Local database: `bookly`.** On 2026-12-24 it was created as an exact copy of the earlier `bookstore` database (all data), stamped at Alembic `0001_baseline`, then upgraded to `0002_database_delete_rules` and later `0003_order_refund_fields`, `0004_rate_limit_hits`, `0005_email_outbox`, `0006_book_language`, `0007_product_price_checks` and `0008_admin_two_factor`. The old `bookstore` database is unchanged and can be dropped when no longer needed.

The table names come from the original Django backend (`auth_user`, `products_product`, …) and were kept so existing data needed no conversion. `bookly` also still holds Django's own tables, which the app no longer uses: `django_migrations`, `django_session`, `django_admin_log`, `django_content_type`, and the `auth_group` and `auth_permission` tables. They're harmless; dropping them is a separate, approved migration.

## Relationships

```
auth_user ──1:1── accounts_profile
auth_user ──1:1── cart_cart ──1:N── cart_cartitem ──N:1── products_product
auth_user ──1:1── wishlist_wishlist ──M:N (wishlist_wishlist_products)── products_product
auth_user ──1:N── orders_order ──1:N── orders_orderitem ──N:1── products_product (nullable)
products_category ──1:N── products_product
auth_user ──1:N── token_blacklist_outstandingtoken ──1:1── token_blacklist_blacklistedtoken
```

## Delete rules (database-level, migration 0002)

| Foreign key | On delete |
|---|---|
| `accounts_profile.user_id`, `cart_cart.user_id`, `wishlist_wishlist.user_id`, `orders_order.user_id` | `CASCADE` (a user's rows go with the user) |
| `cart_cartitem.cart_id`, `cart_cartitem.product_id`, `wishlist_wishlist_products.*`, `orders_orderitem.order_id`, `token_blacklist_blacklistedtoken.token_id` | `CASCADE` |
| `orders_orderitem.product_id`, `token_blacklist_outstandingtoken.user_id` | `SET NULL` (order history keeps the title and price snapshot) |
| `products_product.category_id` | **`RESTRICT`**: a category with books can't be deleted. Django used CASCADE. |

The admin API also refuses (409) to delete a category with active books. For a category whose books are all soft-deleted, `admin_service.delete_category` removes those books' cart and wishlist rows, sets their order items' `product_id` to NULL, then deletes the books and the category.

## Models (`backend/app/models/`)

### `user.py`: User, Profile, OutstandingToken, BlacklistedToken

| Table | Notes |
|---|---|
| `auth_user` | `username` (unique), `email`, `password` (PBKDF2-SHA256, Django format), `is_active` (False until email verified), `is_staff`/`is_superuser` (admin), `date_joined`, `last_login` |
| `accounts_profile` | `role` (`user`/`admin`), `is_blocked` (blocked users can't log in, and their tokens are rejected at once). Created with the user. |
| `token_blacklist_outstandingtoken` / `_blacklistedtoken` | Every issued refresh token, and the revoked ones (logout, rotation, password change, block) |

`User.role` is `admin` for any staff or superuser account.

### `book.py`: Category, Product

| Table | Field | Notes |
|---|---|---|
| `products_category` | `name` (100), `created_at` | Name uniqueness (case-insensitive) is checked by the API, not the database |
| `products_product` | `title`, `author` (200), `description` | |
| | `language` (20, default `English`) | One of `LANGUAGES` in `models/book.py` (English, Malayalam, Hindi, Tamil), checked by the API. Categories are for genres. |
| | `price`, `offer_price` (Numeric 10,2; offer nullable) | Customer price = `offer_price or price`. The API and database checks refuse price ≤ 0, a negative offer and offer > price; stock can't go below 0. |
| | `stock` (int ≥ 0) | Deducted at order time; restored on cancel |
| | `popular`, `image` (path under `media/`), `created_at` | |
| | `is_deleted` | **Soft delete**: hidden everywhere, never exposed by the API |

`bookly` still has the search indexes Django created on `title`, `author`, `is_deleted`, `(is_deleted, created_at)` and `(category_id, is_deleted)`, and Alembic never drops them. A **fresh** database built from the migrations doesn't have these extra indexes yet; it only has primary keys and unique constraints. Fine at today's size; adding them to the models plus a migration is a follow-up.

### `cart.py`: Cart, CartItem, Wishlist

| Table | Notes |
|---|---|
| `cart_cart` | one per user, created on first use |
| `cart_cartitem` | unique `(cart_id, product_id)`; the API caps a line at 20 and at stock |
| `wishlist_wishlist`, `wishlist_wishlist_products` | one wishlist per user; unique `(wishlist_id, product_id)` |

### `order.py`: Order, OrderItem

| Table | Field | Notes |
|---|---|---|
| `orders_order` | `total_price` | Computed on the server, including shipping (free from ₹499, otherwise ₹40) |
| | `status` | PENDING, PAID, PROCESSING, SHIPPED, DELIVERED, CANCELLED, FAILED |
| | `razorpay_order_id` / `_payment_id` / `_signature` | Online payments only. Order id without payment id = abandoned checkout. |
| | `razorpay_refund_id`, `refunded_at` | Set when an admin refunds the captured payment (full amount). Refundable = payment captured, status FAILED or CANCELLED, not refunded yet. |
| | `shipping_*` | Address snapshot taken at order time |
| `orders_orderitem` | `quantity`, `price`, `product_title`, `product_id` (nullable) | Price and title are snapshots, so history survives product changes |

`Order.is_online_payment` is a model helper (no column).

**Status transitions**, enforced in `services/admin_service.py` (`ORDER_STATUS_TRANSITIONS`):

| From | Allowed next |
|---|---|
| PENDING | PAID, PROCESSING, CANCELLED, FAILED |
| PAID | PROCESSING |
| PROCESSING | SHIPPED, CANCELLED |
| SHIPPED | DELIVERED |
| FAILED | PENDING |

Unverified online orders can only move to CANCELLED or FAILED. Moving to CANCELLED returns the stock.

### `rate_limit.py`: RateLimitHit

| Table | Notes |
|---|---|
| `api_rate_limit_hit` | One row per rate-limited request: `key` (`<scope>:<client ip>`), `hit_at`. Expired rows (older than a minute) are deleted on each check. Not linked to other tables. |

### `email.py`: EmailOutbox

| Table | Notes |
|---|---|
| `email_outbox` | Every email: `to_address`, `subject`, `body`/`html_body` (emptied once sent or failed, so reset links don't stay), `status` (`pending`/`sent`/`failed`), `attempts`, `next_attempt_at`, `last_error`, `created_at`, `sent_at`. Finished rows are deleted after 30 days. Not linked to other tables. |

## Migrations (Alembic)

| Revision | What it does |
|---|---|
| `0001_baseline` | Creates all 12 tables **only on an empty database**. A database made by the former Django backend is stamped at this revision instead (`alembic stamp 0001_baseline`). |
| `0002_database_delete_rules` | Replaces the 13 foreign keys (Django's had no `ON DELETE`) with the rules above. Constraints only, no data changes; reversible with `alembic downgrade 0001_baseline`. |
| `0003_order_refund_fields` | Adds two nullable columns to `orders_order`: `razorpay_refund_id`, `refunded_at`. Existing rows stay NULL (not refunded). Reversible: the downgrade drops the columns (losing only refund records made after it). Applied to `bookly` on 2026-12-24 with row counts unchanged. |
| `0004_rate_limit_hits` | New table `api_rate_limit_hit` (id, key, hit_at; indexes on key and hit_at) for rate limits shared by every API process. Rows live about a minute. New table only; reversible (the downgrade drops it). Applied to `bookly` on 2026-12-24 with row counts unchanged. |
| `0005_email_outbox` | New table `email_outbox` (to, subject, body, status, attempts, next attempt, last error, timestamps; index on status + next_attempt_at). New table only; reversible (the downgrade drops the queue). Applied to `bookly` on 2026-12-24 with row counts unchanged. |
| `0006_book_language` | New column `products_product.language` (not null, default `English`). Books whose category is named English, Malayalam, Hindi or Tamil get that language; the rest (for example Comic) get English. Only the new column is written; reversible (the downgrade drops it). Applied to `bookly` on 2026-12-24: 17 books, 9 English, 6 Malayalam, 1 Hindi, 1 Tamil. |
| `0007_product_price_checks` | CHECK constraints on `products_product`: `price > 0`, `offer_price` empty or between 0 and `price`, `stock >= 0`. Existing rows checked first (none broke the rules). No data changes; reversible (the downgrade drops them). Applied to `bookly` on 2026-12-24. |
| `0008_admin_two_factor` | New columns on `accounts_profile`: `totp_secret`, `totp_pending_secret`, `totp_enabled` (default false), `totp_last_step`, `recovery_codes` (JSON list of HMAC hashes). New columns only; reversible (the downgrade drops them, so admins would set up 2FA again). Applied to `bookly` on 2026-12-24; admins set up 2FA at their next login. |

Verified 2026-12-24:
- **Fresh database:** an empty database built with `alembic upgrade head` matches the models exactly (`alembic check`: no changes).
- **`bookly`:** upgraded from the baseline with no data change.
- **Down and up:** downgrade and re-upgrade tested on the throwaway e2e database.

**Making a schema change:**
1. Edit `app/models`.
2. Run `python -m alembic revision --autogenerate -m "..."`.
3. **Read and correct the file.** It never drops Django-era tables or indexes, by design (`alembic/env.py`).
4. Run `python -m alembic upgrade head` and `python -m alembic check`.

See `CLAUDE.md` §6 before any migration. **Recommended future migrations** (need approval; duplicates must be cleaned first): a unique constraint on `products_category.name`, and dropping the unused Django tables.
