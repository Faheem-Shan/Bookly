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
| Frontend | React 19, Vite 7, React Router 7, Tailwind CSS 4, axios |
| Backend | Django 6, Django REST Framework, SimpleJWT |
| Database | PostgreSQL |
| Jobs | Celery + Redis (emails) |
| Integrations | Razorpay, Gmail SMTP, Google Gemini (LangChain) |

## Quick start

```powershell
# Backend
cd Backend
python -m venv venv; venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env            # fill in values
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver

# Frontend (new terminal, project root)
npm install
npm run dev                       # http://localhost:5173
```

Registration and emails also need Redis and a Celery worker. See `docs/SETUP.md`.

## Tests

```powershell
cd Backend; venv\Scripts\python manage.py test   # 105 backend tests
cd ..; npx eslint .; npx vite build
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
| `CONTRIBUTING.md` | Coding standards and Git workflow |
| `CLAUDE.md` | Instructions for the Claude coding assistant |
| `.audit/` | QA audit report and issue tracker |
