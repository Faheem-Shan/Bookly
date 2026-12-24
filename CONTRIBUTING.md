# Contributing

## Coding standards

- Simple, readable code first. Avoid clever tricks, unnecessary abstractions and speculative "future-proofing".
- Small, focused functions with meaningful names. No duplicated logic: reuse the existing helpers listed in `CLAUDE.md` §3.
- **Backend (FastAPI, `backend/app/`):**
  - Endpoints in `routers/`, rules and database work in `services/`, validation and response JSON in `schemas/`, tables in `models/`.
  - Keep business rules (totals, stock, permissions) on the server.
  - Change stock or money in one transaction, locking rows with `with_for_update()`; roll back before returning an error.
  - Soft-delete products.
  - Return errors with `ApiError` (`{"error": "..."}` or field errors).
  - Schema changes are Alembic migrations (`docs/DATABASE.md`).
  - Use `logging`, not `print`.
- **Frontend (Next.js + TypeScript, strict):**
  - Function components and hooks; `"use client"` for anything with state, effects or browser APIs.
  - Call the API only through the functions in `src/services/`, typed with `src/types/` (no `any`).
  - Build images with `getMediaUrl()` and book links with `createBookSlug()`.
  - Shared state only in `AuthContext` and `CartContext`.
  - Show backend error messages to the user.
- Don't add dependencies, apps, folders or technologies without a clear reason agreed beforehand.
- Keep changes scoped. Don't reformat or touch unrelated files.
- Every bug fix or feature gets a test in `backend/app/tests/`. Run all checks (`docs/SETUP.md` §5) before committing.

## Git workflow

- **Repository:** `https://github.com/Faheem-Shan/Bookly`. Keep `main` stable.
- **CI** (`.github/workflows/ci.yml`) runs `Backend (FastAPI tests)` and `Frontend (lint + build)` once on every push. Branch protection on `main` is **active**: direct pushes and force pushes are blocked, every change needs a pull request, and both checks must pass before merging.
- **Never commit directly to `main`.** Every change goes through a branch and a pull request, which the owner reviews and merges. Assistants may push feature branches and prepare PRs, but never push to `main` and never merge.
- **Naming** (module codes M01–M06 are listed in `CLAUDE.md` §4 and `docs/MODULES.md`):

  | Thing | Format | Example |
  |---|---|---|
  | Branch | `type/scope-short-name` | `fix/M04-cancel-restores-stock` |
  | Commit subject and PR title | `type(scope): summary` | `fix(M04): restore stock when an order is cancelled` |

  - **Types:** `feat`, `fix`, `docs`, `chore`, `ci`, `refactor`, `test`.
  - **Scopes:** `M01`–`M06`, `repo`, `deps`, `ci`.
- **PR size:** one PR per development task. Docs, CI changes the task needs, small fixes and review fixes go into the same PR as separate commits. Open a new PR only for a separate main piece of work (for example the next module). PR numbers are assigned by GitHub.
- **Every PR description includes:** a summary, the module(s) and files affected, linked issue IDs (`BUG-xxx` from `.audit/`), tests run with results, and any migration or deployment notes. CI must be green before merging.

## Line endings

The project is developed on Windows. Keep `git config core.autocrlf true` so files aren't committed with mixed CRLF/LF line endings.
