# Bookstore Backend Commands

## 1. Virtual Environment

### Activate virtual environment

```powershell
venv\Scripts\activate
```

---

# 2. Django Commands

### Run Django server

```powershell
python manage.py runserver
```

### Create migrations

```powershell
python manage.py makemigrations
```

### Apply migrations

```powershell
python manage.py migrate
```

### Create superuser

```powershell
python manage.py createsuperuser
```

### Open Django shell

```powershell
python manage.py shell
```

---

# 3. Redis with Docker

### Start Docker Desktop

Docker Desktop must be running before starting Redis.

### Create Redis container

Use this only the first time:

```powershell
docker run -d --name bookstore-redis -p 6379:6379 redis:latest
```

### Start existing Redis container

```powershell
docker start bookstore-redis
```

### Check Redis container

```powershell
docker ps
```

### Test Redis

```powershell
docker exec -it bookstore-redis redis-cli ping
```

Expected:

```text
PONG
```

### Stop Redis

```powershell
docker stop bookstore-redis
```

### Remove Redis container

```powershell
docker rm -f bookstore-redis
```

---

# 4. Celery Installation

### Install Celery and Redis Python packages

```powershell
python -m pip install celery redis
```

### Save installed packages

```powershell
pip freeze > requirements.txt
```

---

# 5. Celery Worker

### Start Celery Worker

Run from the Backend folder:

```powershell
celery -A bookstore_backend worker -l info -P solo
```

### Command explanation

```text
celery
    → Start Celery

-A bookstore_backend
    → Use bookstore_backend Django project

worker
    → Start Celery Worker

-l info
    → Show worker logs

-P solo
    → Use single-process pool
```

---

# 6. Celery Test Task

### Open Django shell

```powershell
python manage.py shell
```

### Import task

```python
from accounts.tasks import test_task
```

### Send task

```python
result = test_task.delay()
```

### Check result

```python
print(result)
```

Check the Celery Worker terminal to see the task execution.

---

# 7. Daily Startup

## Terminal 1 — Redis

Start Docker Desktop first.

```powershell
docker start bookstore-redis
```

Check:

```powershell
docker ps
```

Test:

```powershell
docker exec -it bookstore-redis redis-cli ping
```

Expected:

```text
PONG
```

---

## Terminal 2 — Celery

Activate virtual environment:

```powershell
venv\Scripts\activate
```

Start Celery:

```powershell
celery -A bookstore_backend worker -l info -P solo
```

Keep this terminal running.

---