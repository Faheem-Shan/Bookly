"""M06 business rules: the admin panel (same as the former Django admin_panel app)."""
import logging
from datetime import datetime, timezone

from sqlalchemy import and_, delete, func, not_, select, update
from sqlalchemy.orm import selectinload

from ..database.connection import SessionLocal
from ..models import CartItem, Category, Order, OrderItem, Product, User, wishlist_products
from ..utils.exceptions import ApiError
from .auth_service import revoke_all_refresh_tokens
from .email_service import send_order_status_email

logger = logging.getLogger(__name__)

ORDER_STATUS_TRANSITIONS = {
    "PENDING": {"PAID", "PROCESSING", "CANCELLED", "FAILED"},
    "PAID": {"PROCESSING"},
    "PROCESSING": {"SHIPPED", "CANCELLED"},
    "SHIPPED": {"DELIVERED"},
    "DELIVERED": set(),
    "CANCELLED": set(),
    "FAILED": {"PENDING"},
}
ALL_STATUSES = ["PENDING", "PAID", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED", "FAILED"]

# Razorpay checkouts that were started but never verified: no money, no items, no stock taken
ABANDONED_ONLINE_CHECKOUT = and_(Order.razorpay_order_id.is_not(None), Order.razorpay_payment_id.is_(None))


def _orders_with_details():
    return select(Order).options(selectinload(Order.user), selectinload(Order.items).selectinload(OrderItem.product))


# ── Dashboard ────────────────────────────────────────────────────────────────

def dashboard(db):
    """Returns (stats dict, 5 most recent real orders, up to 5 out-of-stock books)."""
    real = not_(ABANDONED_ONLINE_CHECKOUT)
    count = lambda *where: db.scalar(select(func.count()).select_from(Order).where(real, *where))  # noqa: E731
    revenue = db.scalar(select(func.sum(Order.total_price)).where(real, Order.status.not_in(["CANCELLED", "FAILED"]))) or 0
    active = Product.is_deleted.is_(False)
    stats = {
        "totalProducts": db.scalar(select(func.count()).select_from(Product).where(active)),
        "totalUsers": db.scalar(select(func.count()).select_from(User)),
        "totalOrders": count(),
        "deliveredOrders": count(Order.status == "DELIVERED"),
        "pendingOrders": count(Order.status == "PENDING"),
        "outOfStock": db.scalar(select(func.count()).select_from(Product).where(Product.stock == 0, active)),
        # For the admin bell: paid orders not processed yet, and captured payments to refund (same rule as Order.is_refundable)
        "paidOrders": count(Order.status == "PAID"),
        "refundsDue": count(Order.razorpay_payment_id.is_not(None), Order.razorpay_refund_id.is_(None),
                            Order.status.in_(["FAILED", "CANCELLED"])),
        "totalRevenue": float(revenue),
    }
    recent = db.scalars(_orders_with_details().where(real).order_by(Order.created_at.desc()).limit(5)).all()
    # Django's .values() has no ORDER BY; Product's default ordering (-created_at) applies
    out_of_stock = db.scalars(select(Product).options(selectinload(Product.category))
                              .where(Product.stock == 0, active).order_by(Product.created_at.desc()).limit(5)).all()
    return stats, recent, out_of_stock


# ── Users ────────────────────────────────────────────────────────────────────

def all_users(db):
    return db.scalars(select(User).options(selectinload(User.profile)).order_by(User.date_joined.desc())).all()


def toggle_block(db, admin, user_id):
    """Block/unblock a customer; blocking revokes their refresh tokens. Returns the new is_blocked."""
    target = db.scalar(select(User).options(selectinload(User.profile)).where(User.id == user_id))
    if target is None:
        raise ApiError(404, {"error": "User not found"})
    if target.id == admin.id:
        raise ApiError(400, {"error": "You cannot block your own account"})
    if target.is_staff or target.is_superuser or (target.profile and target.profile.role == "admin"):
        raise ApiError(400, {"error": "Admin accounts cannot be blocked"})
    if target.profile is None:
        raise ApiError(400, {"error": "This user has no profile record"})
    target.profile.is_blocked = not target.profile.is_blocked
    if target.profile.is_blocked:
        revoke_all_refresh_tokens(db, target)
    db.commit()
    return target.profile.is_blocked


# ── Categories ───────────────────────────────────────────────────────────────

def all_categories(db):
    return db.scalars(select(Category).order_by(Category.name)).all()


def _validated_name(db, payload, partial, current=None):
    """Same checks as CategorySerializer (DRF CharField + validate_name)."""
    if "name" not in payload:
        if partial:
            return None
        raise ApiError(400, {"name": ["This field is required."]})
    raw = payload["name"]
    if raw is None:
        raise ApiError(400, {"name": ["This field may not be null."]})
    name = str(raw).strip()
    if not name:
        raise ApiError(400, {"name": ["This field may not be blank."]})
    if len(name) > 100:
        raise ApiError(400, {"name": ["Ensure this field has no more than 100 characters."]})
    duplicate = select(Category.id).where(func.lower(Category.name) == name.lower())
    if current is not None:
        duplicate = duplicate.where(Category.id != current.id)
    if db.scalar(duplicate):
        raise ApiError(400, {"name": ["A category with this name already exists."]})
    return name


def create_category(db, payload):
    category = Category(name=_validated_name(db, payload, partial=False), created_at=datetime.now(timezone.utc))
    db.add(category)
    db.commit()
    return category


def rename_category(db, category_id, payload):
    category = db.get(Category, category_id)
    if category is None:
        raise ApiError(404)  # Django: Response(status=404), no body
    name = _validated_name(db, payload, partial=True, current=category)
    if name is not None:
        category.name = name
    db.commit()
    return category


def delete_category(db, category_id):
    category = db.get(Category, category_id)
    if category is None:
        raise ApiError(404)
    active = db.scalar(select(func.count()).select_from(Product)
                       .where(Product.category_id == category.id, Product.is_deleted.is_(False)))
    if active:
        raise ApiError(409, {"error": f"This category still has {active} active book(s). "
                                      "Move or delete them before deleting the category."})
    # Only soft-deleted books remain. The database has no ON DELETE rules (Django applies them in
    # Python), so do what Django's cascade does: keep order history (product -> NULL), remove the
    # books' cart and wishlist rows, then the books and the category.
    product_ids = select(Product.id).where(Product.category_id == category.id)
    db.execute(update(OrderItem).where(OrderItem.product_id.in_(product_ids)).values(product_id=None))
    db.execute(delete(CartItem).where(CartItem.product_id.in_(product_ids)))
    db.execute(delete(wishlist_products).where(wishlist_products.c.product_id.in_(product_ids)))
    db.execute(delete(Product).where(Product.category_id == category.id))
    db.delete(category)
    db.commit()


# ── Orders ───────────────────────────────────────────────────────────────────

def all_orders(db, include_abandoned):
    query = _orders_with_details()
    if not include_abandoned:
        query = query.where(not_(ABANDONED_ONLINE_CHECKOUT))
    return db.scalars(query.order_by(Order.created_at.desc())).all()


def change_order_status(db, order_id, raw_status):
    """Apply an allowed status change. Returns (status, changed) and restores stock on cancel."""
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if order is None:
        raise ApiError(404, {"error": "Order not found"})
    if not isinstance(raw_status, str) or not raw_status.strip():
        raise ApiError(400, {"error": "Status not provided"})
    new_status = raw_status.strip().upper()
    if new_status not in ALL_STATUSES:
        raise ApiError(400, {"error": "Invalid order status", "allowed_statuses": ALL_STATUSES})
    if new_status == order.status:
        db.rollback()
        return order.status, False
    if new_status not in ORDER_STATUS_TRANSITIONS.get(order.status, set()):
        raise ApiError(400, {"error": f"Cannot change order status from {order.status} to {new_status}"})
    # An online order is fulfilled only after its payment is verified (PAID). Unpaid or failed
    # Razorpay orders have no items and no money received: they can only be cancelled or failed.
    if order.is_online_payment and order.status in ("PENDING", "FAILED") and new_status not in ("CANCELLED", "FAILED"):
        raise ApiError(400, {"error": "This online order's payment was never verified. "
                                      "It can only be cancelled or marked failed."})
    if new_status == "CANCELLED":
        # Stock was deducted when the order was placed; give it back
        for item in db.scalars(select(OrderItem).where(OrderItem.order_id == order.id)):
            if item.product_id:
                db.execute(update(Product).where(Product.id == item.product_id).values(stock=Product.stock + item.quantity))
    order.status = new_status
    db.commit()
    return new_status, True


def send_status_email(order_id, new_status):
    """Runs after the response in its own session; a mail failure never affects the order."""
    try:
        with SessionLocal() as db:
            order = db.scalar(select(Order).options(selectinload(Order.user)).where(Order.id == order_id))
            if order:
                send_order_status_email(order, new_status)
    except Exception:
        logger.exception("Status email failed for order %s", order_id)


# ── Products ─────────────────────────────────────────────────────────────────

def active_products(db):
    return db.scalars(select(Product).options(selectinload(Product.category))
                      .where(Product.is_deleted.is_(False)).order_by(Product.id.desc())).all()


def active_product_or_404(db, product_id, detail=True):
    """Django's AdminProductDetailView: GET answers {"detail": "Not found."}; PUT/PATCH/DELETE an empty 404."""
    product = db.scalar(select(Product).options(selectinload(Product.category))
                        .where(Product.id == product_id, Product.is_deleted.is_(False)))
    if product is None:
        raise ApiError(404, {"detail": "Not found."} if detail else None)
    return product


def soft_delete(db, product_id):
    product = active_product_or_404(db, product_id, detail=False)
    product.is_deleted = True
    db.commit()
