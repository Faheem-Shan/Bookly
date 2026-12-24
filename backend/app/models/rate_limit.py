"""Rate-limit hits, stored in the database so every API process shares the same limits."""
from datetime import datetime

from sqlalchemy import BigInteger, DateTime, String
from sqlalchemy.orm import Mapped, mapped_column

from ..database.base import Base


class RateLimitHit(Base):
    __tablename__ = "api_rate_limit_hit"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    key: Mapped[str] = mapped_column(String(200), index=True)  # "<scope>:<client ip>"
    hit_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
