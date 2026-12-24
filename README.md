# BookStore (Bookly)

An online bookshop: customers browse, search and buy books (Cash on Delivery or Razorpay). Admins manage the catalogue, orders and users.

## Features

**Customers**
- Registration with email verification, login, logout, password reset, profile and password change
- Catalogue with search, category filter, price sort and pagination; category pages; book details
- AI book assistant chat (answers from the catalogue; Gemini for open questions)
- Wishlist and cart (stock-limited quantities)
- Checkout with a saved delivery address → COD or Razorpay online payment
- Order history with a status timeline, plus email confirmations

**Admins** (users with `is_staff`)
- Dashboard: revenue, orders, stock alerts
- Book CRUD with cover upload, stock control and soft delete
- Category management
- Order status workflow (cancelling restores stock)
- User blocking (takes effect immediately)
- Order statistics page

**Not implemented yet:**
- Razorpay webhook and refunds
- Coupons
- Reviews
- Customer order cancellation
- Server-side saved addresses

The Contact form is UI-only. Details are in `docs/MODULES.md`.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), TypeScript, React 19, Tailwind CSS 4, axios |
| Backend | FastAPI, SQLAlchemy 2, Alembic, uvicorn (Python 3.14) |
| Database | PostgreSQL |
| Auth | JWT with refresh rotation and blacklist |
| Integrations | Razorpay, Gmail SMTP, Google Gemini (LangChain) |

The backend was moved from Django to FastAPI and the frontend from Vite + React Router to Next.js + TypeScript, both without changing the API or the look (history: `docs/MIGRATION.md`).

## Quick start

```powershell
# Backend
cd backend
python -m venv .venv; .venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env            # fill in values
python -m alembic upgrade head    # create/update the tables
uvicorn app.main:app --reload     # http://127.0.0.1:8000 (API docs at /docs)

# Frontend (new terminal, project root)
npm install
npm run dev                       # http://localhost:5173
```

No Redis or Celery is needed. Details, including creating the first admin user, are in `docs/SETUP.md`.

## Tests

```powershell
cd backend; .venv\Scripts\python -m pytest       # 128 backend tests
cd ..; npx eslint .; npm run typecheck; npm run build
```

## Documentation

| File | Contents |
|---|---|
| `docs/ARCHITECTURE.md` | System design and data flow |
| `docs/MODULES.md` | The 6 functional modules and their files |
| `docs/DATABASE.md` | Models, relationships, migrations |
| `docs/API.md` | All endpoints |
| `docs/SETUP.md` | Local setup and environment variables |
| `docs/DEPLOYMENT.md` | Production checklist, Docker, CI/CD |
| `docs/MIGRATION.md` | Django → FastAPI history, Next.js plan |
| `CONTRIBUTING.md` | Coding standards and Git workflow |
| `CLAUDE.md` | Instructions for the Claude coding assistant |
| `.audit/` | QA audit report and issue tracker |
