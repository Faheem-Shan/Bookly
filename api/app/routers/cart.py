"""M03 Cart endpoints: /api/cart/* (rules live in services/cart_service.py)."""
from fastapi import APIRouter, Body, Depends
from sqlalchemy.orm import Session

from ..core.dependencies import get_current_user
from ..database.connection import get_db
from ..models import User
from ..schemas.cart import cart_json
from ..services import cart_service

router = APIRouter(prefix="/api/cart", tags=["cart"])


@router.get("/")
def get_cart(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return cart_json(cart_service.get_cart(db, user))


@router.post("/add/")
def add_to_cart(payload: dict = Body(default={}), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"message": cart_service.add_to_cart(db, user, payload)}


@router.post("/remove/")
def remove_from_cart(payload: dict = Body(default={}), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cart_service.remove_from_cart(db, user, payload.get("product_id"))
    return {"message": "Product removed from cart"}
