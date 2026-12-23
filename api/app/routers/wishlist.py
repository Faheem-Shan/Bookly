"""M03 Wishlist endpoints: /api/wishlist/* (rules live in services/cart_service.py)."""
from fastapi import APIRouter, Body, Depends
from sqlalchemy.orm import Session

from ..core.dependencies import get_current_user
from ..database.connection import get_db
from ..models import User
from ..schemas.cart import wishlist_json
from ..services import cart_service

router = APIRouter(prefix="/api/wishlist", tags=["wishlist"])


@router.get("/")
def get_wishlist(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return wishlist_json(*cart_service.get_wishlist(db, user))


@router.post("/add/")
def add_to_wishlist(payload: dict = Body(default={}), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cart_service.add_to_wishlist(db, user, payload.get("product_id"))
    return {"message": "Product added to wishlist"}


@router.post("/remove/")
def remove_from_wishlist(payload: dict = Body(default={}), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cart_service.remove_from_wishlist(db, user, payload.get("product_id"))
    return {"message": "Product removed from wishlist"}
