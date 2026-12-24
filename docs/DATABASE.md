# Database

PostgreSQL, configured by `DATABASE_URL` in `Backend/.env` (parsed by `dj-database-url`, `conn_max_age=600`). FastAPI (`api/`) reads the same value.

**Local database: `bookly`.** On 2026-12-24 it was created as an exact copy of the earlier `bookstore` database: 21 tables, all data, and Django's 40 migration records. It is stamped at Alembic revision `0001_baseline`. The old `bookstore` database is left unchanged as a backup and can be dropped once you no longer need it. The user model is Django's built-in `auth.User`.

## Relationships

```
auth.User ──1:1── accounts.Profile
auth.User ──1:1── cart.Cart ──1:N── cart.CartItem ──N:1── products.Product
auth.User ──1:1── wishlist.Wishlist ──M:N── products.Product
auth.User ──1:N── orders.Order ──1:N── orders.OrderItem ──N:1── products.Product (nullable)
products.Category ──1:N── products.Product
```

## Models

### accounts.Profile — `Backend/accounts/models.py`

| Field | Type | Notes |
|---|---|---|
| user | OneToOne → User | `CASCADE`, `related_name='profile'`; created automatically by `accounts/signals.py` |
| role | Char(10) | `user` or `admin`. The API reports `admin` for any `is_staff`/`is_superuser` user. |
| is_blocked | Bool | Blocked users can't log in, and their existing tokens are rejected. |

Email verification uses `User.is_active` (False until the link is opened).

### products.Category / products.Product — `Backend/products/models.py`

| Model | Field | Notes |
|---|---|---|
| Category | name (100), created_at | Name uniqueness is enforced **in the serializer only** (case-insensitive), not in the DB. |
| Product | category → Category | **`on_delete=CASCADE`**. The admin API refuses to delete a category with active books. |
| | title (200, indexed), author (200, indexed), description | |
| | price, offer_price (Decimal 10,2; offer nullable) | The customer price is `offer_price or price`. The serializer rejects negatives and offer > price. |
| | stock (PositiveInteger, default 0) | Deducted at order time; restored on cancel. |
| | popular (Bool), image (ImageField → `media/products/`), created_at | |
| | is_deleted (Bool, indexed) | **Soft delete.** Never exposed by the public API. |

Default ordering: `-created_at`. Indexes: `(is_deleted, -created_at)` and `(category, is_deleted)`.

### cart.Cart / cart.CartItem — `Backend/cart/models.py`

| Model | Fields | Notes |
|---|---|---|
| Cart | user (1:1, `CASCADE`), created_at | Created on first use |
| CartItem | cart (`CASCADE`), product (`CASCADE`), quantity | `unique_together (cart, product)`. The API caps a line at 20 and at stock. |

### wishlist.Wishlist — `Backend/wishlist/models.py`

`user` (1:1, `CASCADE`) and `products` (M2M → Product, `related_name='wishlists'`).

### orders.Order / orders.OrderItem — `Backend/orders/models.py`

| Model | Field | Notes |
|---|---|---|
| Order | user → User (`CASCADE`) | |
| | total_price (Decimal 10,2) | Computed on the server, including shipping (free from ₹499, otherwise ₹40) |
| | status (indexed) | PENDING, PAID, PROCESSING, SHIPPED, DELIVERED, CANCELLED, FAILED |
| | created_at (indexed) | Default ordering `-created_at` |
| | razorpay_order_id / razorpay_payment_id / razorpay_signature | Set only for online payments. Order id without payment id = abandoned checkout. |
| | shipping_full_name, phone, address_line1/2, city, state, pincode | Address snapshot taken at order time |
| OrderItem | order (`CASCADE`), product (**`SET_NULL`**, nullable), quantity, price, product_title | Price and title are snapshots, so history survives product changes |

Model helpers (no DB column): `Order.is_online_payment`, `Order.is_awaiting_online_payment`.

**Status transitions**, enforced in `admin_panel/views.py` (`ORDER_STATUS_TRANSITIONS`):

| From | Allowed next |
|---|---|
| PENDING | PAID, PROCESSING, CANCELLED, FAILED |
| PAID | PROCESSING |
| PROCESSING | SHIPPED, CANCELLED |
| SHIPPED | DELIVERED |
| FAILED | PENDING |

Unverified online orders can only move to CANCELLED or FAILED. Moving to CANCELLED returns the stock.

### Third-party tables

`rest_framework_simplejwt.token_blacklist` (OutstandingToken, BlacklistedToken), plus Django's `auth`, `admin`, `sessions` and `contenttypes`.

## Migrations

| App | Files |
|---|---|
| accounts | `0001_initial` |
| products | `0001_initial`, `0002_product_popular`, `0003_product_is_deleted`, `0004_alter_product_options`, `0005_phase1_stock_and_order_address` (stock Boolean → PositiveInteger, indexes) |
| cart | `0001_initial` |
| wishlist | `0001_initial` |
| orders | `0001_initial`, `0002_phase1_stock_and_order_address` (Razorpay + shipping fields, `product_title`) |

All migrations are applied, apply cleanly to an empty database, and `makemigrations --check` reports no changes (verified 2026-12-23).

Before adding a migration, read the database-safety rules in `CLAUDE.md` §6. **Recommended future migrations** (need approval, and duplicates must be cleaned first):
- a unique constraint on `Category.name`
- `Product.category` → `PROTECT`
