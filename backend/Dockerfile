FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
COPY alembic ./alembic
COPY alembic.ini .

# Uploaded covers go here unless MEDIA_ROOT points elsewhere (mount a volume in production)
ENV MEDIA_ROOT=/app/media
RUN mkdir -p /app/media && useradd --create-home bookly && chown -R bookly /app
USER bookly

EXPOSE 8000
# --proxy-headers: behind a reverse proxy, take the visitor's IP from X-Forwarded-For (rate limits
# are per IP). Set FORWARDED_ALLOW_IPS to the proxy's address; uvicorn trusts only 127.0.0.1 by default.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers"]
