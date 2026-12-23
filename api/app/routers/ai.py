"""M02 AI book assistant endpoint: POST /api/ai/chat/ (rules live in services/ai_service.py)."""
from fastapi import APIRouter, Body, Depends
from sqlalchemy.orm import Session

from ..core.dependencies import get_optional_user, throttle
from ..database.connection import get_db
from ..services import ai_service

router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.post("/chat/", dependencies=[Depends(throttle("ai"))])
def chat(payload: dict = Body(default={}), db: Session = Depends(get_db), user=Depends(get_optional_user)):
    return {"answer": ai_service.answer(db, payload)}
