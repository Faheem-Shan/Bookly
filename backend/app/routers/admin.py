"""M06 Admin panel endpoints: /api/admin/* (rules live in services/admin_service.py).

Every endpoint requires a staff user (DRF's IsAdminUser), except the category list, which
Django leaves public.
"""
from fastapi import APIRouter, BackgroundTasks, Depends, Response
from sqlalchemy.orm import Session

from ..core.dependencies import get_optional_user, read_payload, require_staff
from ..database.connection import get_db
from ..models import User
from ..schemas.admin import admin_order_json, dashboard_json
from ..schemas.book import category_json, product_json
from ..schemas.user import user_json
from ..services import admin_service, book_service, payment_service  # products share the catalogue validation; refunds are M05

router = APIRouter(prefix="/api/admin", tags=["admin"])


def staff_user(user: User = Depends(get_optional_user)):
    require_staff(user)
    return user


@router.get("/dashboard/")
def dashboard(admin: User = Depends(staff_user), db: Session = Depends(get_db)):
    return dashboard_json(*admin_service.dashboard(db))


# ── Users ────────────────────────────────────────────────────────────────────

@router.get("/users/")
def list_users(admin: User = Depends(staff_user), db: Session = Depends(get_db)):
    return [user_json(u) for u in admin_service.all_users(db)]


@router.patch("/users/{user_id}/toggle-block/")
def toggle_block(user_id: int, admin: User = Depends(staff_user), db: Session = Depends(get_db)):
    return {"message": "User status updated", "is_blocked": admin_service.toggle_block(db, admin, user_id)}


# ── Categories ───────────────────────────────────────────────────────────────

@router.get("/categories/")
def list_categories(user=Depends(get_optional_user), db: Session = Depends(get_db)):
    return [category_json(c) for c in admin_service.all_categories(db)]


@router.post("/categories/", status_code=201)
def create_category(payload: dict = Depends(read_payload), admin: User = Depends(staff_user), db: Session = Depends(get_db)):
    return category_json(admin_service.create_category(db, payload))


@router.patch("/categories/{category_id}/")
def rename_category(category_id: int, payload: dict = Depends(read_payload), admin: User = Depends(staff_user),
                    db: Session = Depends(get_db)):
    return category_json(admin_service.rename_category(db, category_id, payload))


@router.delete("/categories/{category_id}/", status_code=204)
def delete_category(category_id: int, admin: User = Depends(staff_user), db: Session = Depends(get_db)):
    admin_service.delete_category(db, category_id)
    return Response(status_code=204)


# ── Orders ───────────────────────────────────────────────────────────────────

@router.get("/orders/")
def list_orders(include_abandoned: str = "", admin: User = Depends(staff_user), db: Session = Depends(get_db)):
    return [admin_order_json(o) for o in admin_service.all_orders(db, include_abandoned == "true")]


@router.patch("/orders/{order_id}/update-status/")
def update_order_status(order_id: int, background: BackgroundTasks, payload: dict = Depends(read_payload),
                        admin: User = Depends(staff_user), db: Session = Depends(get_db)):
    status, changed = admin_service.change_order_status(db, order_id, payload.get("status"))
    if not changed:
        return {"message": "Status unchanged", "status": status}
    background.add_task(admin_service.send_status_email, order_id, status)  # after the response
    return {"message": "Status updated", "status": status}


@router.post("/orders/{order_id}/refund/")
def refund_order(order_id: int, background: BackgroundTasks, admin: User = Depends(staff_user), db: Session = Depends(get_db)):
    order = payment_service.refund_order(db, order_id)
    background.add_task(admin_service.send_status_email, order.id, "REFUNDED")  # after the response
    return admin_order_json(order)


# ── Products ─────────────────────────────────────────────────────────────────
# Django serialises admin products without request context, so image URLs are relative.

@router.get("/products/")
def list_products(admin: User = Depends(staff_user), db: Session = Depends(get_db)):
    return [product_json(None, p) for p in admin_service.active_products(db)]


@router.post("/products/", status_code=201)
def create_product(payload: dict = Depends(read_payload), admin: User = Depends(staff_user), db: Session = Depends(get_db)):
    return product_json(None, book_service.create_product(db, payload))


def _product_detail_routes(path):
    """`products/{id}/` and its legacy alias `products/{id}/toggle-stock/` share one view in Django."""

    @router.get(path)
    def get_product(product_id: int, admin: User = Depends(staff_user), db: Session = Depends(get_db)):
        return product_json(None, admin_service.active_product_or_404(db, product_id))

    @router.put(path)
    def replace_product(product_id: int, payload: dict = Depends(read_payload), admin: User = Depends(staff_user),
                        db: Session = Depends(get_db)):
        admin_service.active_product_or_404(db, product_id, detail=False)
        return product_json(None, book_service.update_product(db, product_id, payload, partial=False))

    @router.patch(path)
    def update_product(product_id: int, payload: dict = Depends(read_payload), admin: User = Depends(staff_user),
                       db: Session = Depends(get_db)):
        admin_service.active_product_or_404(db, product_id, detail=False)
        return product_json(None, book_service.update_product(db, product_id, payload, partial=True))

    @router.delete(path, status_code=204)
    def delete_product(product_id: int, admin: User = Depends(staff_user), db: Session = Depends(get_db)):
        admin_service.soft_delete(db, product_id)
        return Response(status_code=204)


_product_detail_routes("/products/{product_id}/toggle-stock/")
_product_detail_routes("/products/{product_id}/")
