"""M05 Razorpay endpoints: /api/orders/create-payment/, /verify-payment/ and /razorpay-webhook/.

Rules live in services/payment_service.py. The URLs stay under /api/orders/ exactly as in Django.
"""
from fastapi import APIRouter, BackgroundTasks, Body, Depends, Header, Request
from sqlalchemy.orm import Session

from ..core import config
from ..core.dependencies import get_current_user
from ..database.connection import get_db
from ..models import User
from ..schemas.order import validated_shipping
from ..schemas.payment import payment_started_json, verification_fields
from ..services import order_service, payment_service

router = APIRouter(prefix="/api/orders", tags=["payments"])


@router.post("/create-payment/")
def create_payment(payload: dict = Body(default={}), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    razorpay_order_id, amount, db_order_id = payment_service.start_payment(db, user, validated_shipping(payload))
    return payment_started_json(razorpay_order_id, amount, config.RAZORPAY_KEY_ID, db_order_id)


@router.post("/verify-payment/")
def verify_payment(background: BackgroundTasks, payload: dict = Body(default={}),
                   user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    order_id, newly_paid = payment_service.verify_and_fulfil(db, user, *verification_fields(payload))
    if newly_paid:  # the email is sent once, by whichever of verify or the webhook fulfilled the order
        background.add_task(order_service.send_confirmation, order_id)  # after the response; never affects the order
    return {"message": "Payment verified and order placed successfully.", "order_id": order_id}


async def raw_body(request: Request) -> bytes:
    """The exact bytes Razorpay signed (parsing and re-encoding the JSON would change them)."""
    return await request.body()


@router.post("/razorpay-webhook/")
def razorpay_webhook(background: BackgroundTasks, body: bytes = Depends(raw_body),
                     x_razorpay_signature: str | None = Header(default=None), db: Session = Depends(get_db)):
    order_id = payment_service.handle_webhook(db, body, x_razorpay_signature)
    if order_id:
        background.add_task(order_service.send_confirmation, order_id)
    return {"status": "ok"}
