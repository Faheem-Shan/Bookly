"""SQLAlchemy models mapped onto the EXISTING tables created by Django.

Django still owns the schema (its migrations) until the migration to FastAPI is
finished; these models only read and write rows. Do not add columns here without a
Django migration, or the two backends will disagree.
"""
from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..database.base import Base


class User(Base):
    __tablename__ = "auth_user"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    password: Mapped[str] = mapped_column(String(128))
    last_login: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_superuser: Mapped[bool] = mapped_column(Boolean, default=False)
    username: Mapped[str] = mapped_column(String(150), unique=True)
    first_name: Mapped[str] = mapped_column(String(150), default="")
    last_name: Mapped[str] = mapped_column(String(150), default="")
    email: Mapped[str] = mapped_column(String(254), default="")
    is_staff: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    date_joined: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    profile: Mapped["Profile | None"] = relationship(back_populates="user", uselist=False)

    @property
    def role(self):
        if self.is_superuser or self.is_staff:
            return "admin"
        return self.profile.role if self.profile else "user"

    @property
    def is_blocked(self):
        return bool(self.profile and self.profile.is_blocked)


class Profile(Base):
    __tablename__ = "accounts_profile"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    role: Mapped[str] = mapped_column(String(10), default="user")
    is_blocked: Mapped[bool] = mapped_column(Boolean, default=False)
    # Two-factor login (required for admins): authenticator secret, a new one waiting for its
    # first code, the last 30-second step used (a code works once), and hashed recovery codes
    totp_secret: Mapped[str | None] = mapped_column(String(64))
    totp_pending_secret: Mapped[str | None] = mapped_column(String(64))
    totp_enabled: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    totp_last_step: Mapped[int | None] = mapped_column(BigInteger)
    recovery_codes: Mapped[str | None] = mapped_column(Text)  # JSON list of HMAC hashes
    user_id: Mapped[int] = mapped_column(ForeignKey("auth_user.id", ondelete="CASCADE"), unique=True)

    user: Mapped[User] = relationship(back_populates="profile")


class OutstandingToken(Base):
    """Every issued refresh token (shared with simplejwt's token_blacklist app)."""
    __tablename__ = "token_blacklist_outstandingtoken"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    token: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    user_id: Mapped[int | None] = mapped_column(ForeignKey("auth_user.id", ondelete="SET NULL"))
    jti: Mapped[str] = mapped_column(String(255), unique=True)


class BlacklistedToken(Base):
    __tablename__ = "token_blacklist_blacklistedtoken"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    blacklisted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    token_id: Mapped[int] = mapped_column(ForeignKey("token_blacklist_outstandingtoken.id", ondelete="CASCADE"), unique=True)
