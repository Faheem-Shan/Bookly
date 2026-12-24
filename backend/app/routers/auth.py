"""M01 Accounts & Authentication endpoints: /api/auth/* (rules live in services/auth_service.py)."""
from fastapi import APIRouter, BackgroundTasks, Body, Depends, Response
from sqlalchemy.orm import Session

from ..core.dependencies import get_current_user, throttle
from ..database.connection import get_db
from ..models import User
from ..schemas.user import login_json, raw_text, text, user_json
from ..services import auth_service, two_factor_service

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register/", status_code=201, dependencies=[Depends(throttle("auth"))])
def register(payload: dict = Body(default={}), db: Session = Depends(get_db)):
    auth_service.register(db, text(payload, "username"), text(payload, "email"), raw_text(payload, "password"),
                          payload.get("confirm_password"))
    return {"success": True, "message": "Registration successful. Please verify your email before logging in."}


@router.post("/login/", dependencies=[Depends(throttle("auth"))])
def login(payload: dict = Body(default={}), db: Session = Depends(get_db)):
    user, access, refresh = auth_service.login(db, text(payload, "username"), raw_text(payload, "password"))
    if access is None:  # admin with 2FA: no tokens until the code is checked
        return {"success": True, "two_factor_required": True, "ticket": two_factor_service.make_ticket(user)}
    return login_json(user, access, refresh)


# ── Two-factor login (required for admins) ───────────────────────────────────

@router.post("/2fa/verify/", dependencies=[Depends(throttle("auth"))])
def two_factor_verify(payload: dict = Body(default={}), db: Session = Depends(get_db)):
    user, access, refresh = two_factor_service.verify(db, raw_text(payload, "ticket"), raw_text(payload, "code"))
    return login_json(user, access, refresh)


@router.get("/2fa/")
def two_factor_status(user: User = Depends(get_current_user)):
    return two_factor_service.status(user)


@router.post("/2fa/setup/", dependencies=[Depends(throttle("auth"))])
def two_factor_setup(payload: dict = Body(default={}), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return two_factor_service.setup(db, user, raw_text(payload, "code"))


@router.post("/2fa/enable/", dependencies=[Depends(throttle("auth"))])
def two_factor_enable(payload: dict = Body(default={}), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    codes, access, refresh = two_factor_service.enable(db, user, raw_text(payload, "code"))
    return {**login_json(user, access, refresh), "recovery_codes": codes}


@router.post("/2fa/recovery-codes/", dependencies=[Depends(throttle("auth"))])
def two_factor_recovery_codes(payload: dict = Body(default={}), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"recovery_codes": two_factor_service.regenerate_recovery_codes(db, user, raw_text(payload, "code"))}


@router.post("/token/refresh/")
def refresh_token(payload: dict = Body(default={}), db: Session = Depends(get_db)):
    access, refresh = auth_service.rotate_refresh_token(db, raw_text(payload, "refresh"))
    return {"access": access, "refresh": refresh}


@router.post("/logout/", status_code=204)
def logout(payload: dict = Body(default={}), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    auth_service.logout(db, user, raw_text(payload, "refresh"))
    return Response(status_code=204)


@router.get("/check-username/", dependencies=[Depends(throttle("username_check"))])
def check_username(username: str = "", db: Session = Depends(get_db)):
    return {"available": auth_service.username_available(db, username.strip())}


@router.post("/forgot-password/", dependencies=[Depends(throttle("auth"))])
def forgot_password(background: BackgroundTasks, payload: dict = Body(default={}), db: Session = Depends(get_db)):
    link = auth_service.password_reset_link(db, text(payload, "email"))
    if link:
        # Sent after the response, so response time doesn't reveal which emails are registered
        background.add_task(auth_service.send_reset_email, *link)
    return {"message": "If an account exists with this email, a reset link has been sent."}


@router.get("/verify-email/")
def verify_email(uid: str = "", token: str = "", db: Session = Depends(get_db)):
    return {"message": auth_service.verify_email(db, uid, token)}


@router.post("/reset-password/", dependencies=[Depends(throttle("auth"))])
def reset_password(payload: dict = Body(default={}), db: Session = Depends(get_db)):
    auth_service.reset_password(db, payload.get("uid"), payload.get("token"), raw_text(payload, "new_password"))
    return {"message": "Password updated successfully."}


@router.get("/profile/")
def get_profile(user: User = Depends(get_current_user)):
    return user_json(user)


@router.patch("/profile/")
def update_profile(background: BackgroundTasks, payload: dict = Body(default={}),
                   user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    new_email = auth_service.update_profile(db, user, payload)
    if not new_email:
        return {"message": "Profile updated successfully", "user": user_json(user)}
    background.add_task(auth_service.send_email_change_link, user, new_email)
    return {"message": f"Profile updated. We sent a confirmation link to {new_email}; "
                       "your email changes after you open it.",
            "pending_email": new_email, "user": user_json(user)}


@router.post("/confirm-email-change/", dependencies=[Depends(throttle("auth"))])
def confirm_email_change(payload: dict = Body(default={}), db: Session = Depends(get_db)):
    return {"message": auth_service.confirm_email_change(db, payload.get("uid"), payload.get("email"), payload.get("token"))}


@router.post("/resend-verification/", dependencies=[Depends(throttle("auth"))])
def resend_verification(background: BackgroundTasks, payload: dict = Body(default={})):
    # Checked after the response, so the answer and its timing are the same for every username
    background.add_task(auth_service.resend_verification, text(payload, "username"))
    return {"message": "If this account is waiting for verification, a new link has been sent to its email."}


@router.post("/change-password/")
def change_password(payload: dict = Body(default={}), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    auth_service.change_password(db, user, *(payload.get(k) or "" for k in ("current_password", "new_password", "confirm_password")))
    return {"message": "Password changed successfully."}
