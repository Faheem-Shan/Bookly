# Contributing

## Coding standards

- Simple, readable code first. Avoid clever tricks, unnecessary abstractions and speculative "future-proofing".
- Small, focused functions with meaningful names. No duplicated logic: reuse the existing helpers listed in `CLAUDE.md` §3.
- **Backend (Django/DRF):**
  - Validate in serializers.
  - Keep business rules (totals, stock, permissions) on the server.
  - Use `transaction.atomic()` plus `select_for_update()` for stock or money.
  - Soft-delete products.
  - Return errors as `{"error": "..."}`.
  - Use `logging`, not `print`.
- **Frontend (React):**
  - Function components and hooks.
  - Call the API only through `src/api/axios.js`.
  - Build images with `getMediaUrl()` and book links with `createBookSlug()`.
  - Shared state only in `AuthContext` and `CartContext`.
  - Show backend error messages to the user.
- Don't add dependencies, apps, folders or technologies without a clear reason agreed beforehand.
- Keep changes scoped. Don't reformat or touch unrelated files.
- Every bug fix or feature gets a test in the app's `tests.py`. Run all checks (`docs/SETUP.md` §6) before committing.

## Git workflow

- The repository is `https://github.com/Faheem-Shan/BOOKSTORE-1` (branch `main`).
- **Only the project owner pushes.** Tools and assistants never push, never authenticate remotes, and never open MRs/PRs without approval.
- **Commits:** group related changes. One meaningful commit per logical change is better than many tiny ones. Message format:

  ```
  <area>: <what changed>          e.g.  orders: restore stock when an order is cancelled
  ```

  Areas: `accounts`, `catalogue`, `cart`, `orders`, `payments`, `admin`, `frontend`, `docs`, `ci`.
- **Branches:** use `main` for stable code. Create `feature/<name>` or `fix/<name>` only for work that needs review on its own.
- **Merge requests / pull requests:** open one only for a major feature, a substantial module change or an independent piece of work. Put related tasks from one development cycle into a single MR. Split only for independent features, separate releases or different reviewers.
- **Every MR description includes:** a summary, the files and modules affected, linked issue IDs (`BUG-xxx` from `.audit/`), tests run with results, and any migration or deployment notes.

## Line endings

The project is developed on Windows. Keep `git config core.autocrlf true` so files aren't committed with mixed CRLF/LF line endings.
