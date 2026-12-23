"""M04 Orders endpoints: /api/orders/ and /api/orders/place-cod/ (rules live in services/order_service.py)."""
from fastapi import APIRouter, BackgroundTasks, Body, Depends
from sqlalchemy.orm import Session

from ..core.dependencies import get_current_user
from ..database.connection import get_db
from ..models import User
from ..schemas.order import order_json, validated_shipping
from ..services import order_service

router = APIRouter(prefix="/api/orders", tags=["orders"])


@router.post("/place-cod/")
def place_cod_order(background: BackgroundTasks, payload: dict = Body(default={}),
                    user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    order_id = order_service.place_cod_order(db, user, validated_shipping(payload))
    background.add_task(order_service.send_confirmation, order_id)  # after the response; never affects the order
    return {"message": "COD order placed successfully.", "order_id": order_id}


@router.get("/")
def order_history(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return [order_json(o) for o in order_service.order_history(db, user)]
