# CODEX — how a pull request is reviewed in this repository

This file defines the **review process**: what is read, in what order, what each pass checks, and what the review must say when it is finished. A GitHub pull request (PR) is the same as a GitLab merge request (MR).

`CONTRIBUTING.md` owns the Git process. `CLAUDE.md` owns coding standards and project rules. `docs/` owns the facts (API, database, modules). This file owns neither; it applies them to one PR, and cites them when it restates a rule.

**If this file does not cover a case, say so in the review** under *Not covered*, state what you did instead, and move on. Don't invent a rule and present it as process.

---

## 1. The reviewer

**May:** approve; approve with observations; request changes; stop the review as unreviewable (say why).

**May not:**
- **Rewrite the author's code instead of reporting a finding.** Point to the file, line and rule. The author fixes it.
- **Merge.** Only the repository owner merges.
- **Waive a rule.** A rule that shouldn't apply is changed in its own document, by its own PR, first.
- **Raise a preference as a finding.** A finding must name the rule it breaks.
- **Present a self-review as independent.** If the reviewer also wrote the change (for example the same assistant), the review says so.

**At most three rounds.** If findings remain after round 3, stop and list them for the owner to decide.

---

## 2. Before reading the diff

Read in this order. The diff comes last, so the review checks what was *required*, not just what was written.

1. **The PR description:** summary, module (M01–M06), files, linked issues (`BUG-xxx`), tests, migration notes.
2. **`CONTRIBUTING.md`** (Git rules) and **`CLAUDE.md` §3 and §6** (coding standards, database safety).
3. **The `docs/` file for the area touched:**

   | If the PR touches | Read |
   |---|---|
   | Endpoints | `docs/API.md` |
   | Models or migrations | `docs/DATABASE.md` |
   | Module boundaries | `docs/MODULES.md` |
   | Setup or deployment | `docs/SETUP.md`, `docs/DEPLOYMENT.md` |

4. **`.audit/BOOKSTORE_COMPLETE_QA_AUDIT_REPORT.md`** when the PR claims to fix a `BUG-xxx`, or touches an area with a recorded issue.

### 2.1 Anchor the review

```bash
git fetch origin --prune
git log --oneline origin/main..origin/<branch>     # the commits, in order
git diff --stat origin/main...origin/<branch>      # the scope
```

Record **the head SHA reviewed** and the **CI result** for that SHA (GitHub Actions: `Backend (FastAPI tests)`, `Frontend (lint + build)`). Read the commits in order, then the combined diff as a check.

### 2.2 Stop before starting if

- **CI is red** for the head SHA. Ask for green CI; don't re-derive it by hand.
- **The branch has merge conflicts** with `main`.
- **Several unrelated concerns are mixed in one PR or one commit**, without the owner's agreement (`CONTRIBUTING.md`).
- **No description**, and the change isn't obvious plumbing.

---

## 3. The passes

Run them in order. Every pass either produces findings or is recorded as *ran, no findings*. A pass that doesn't apply is recorded as *N/A*, with a one-line reason (for example "no backend code in this PR").

| # | Pass | Checks against | Applies to |
|---|---|---|---|
| 1 | Process | `CONTRIBUTING.md` | Every PR |
| 2 | API contract | `docs/API.md` | Any endpoint, or any frontend API call |
| 3 | Authorization & data isolation | `CLAUDE.md` §3, `docs/API.md` | Any view, queryset or route guard |
| 4 | Business logic on the server | `CLAUDE.md` §3, §8 | Prices, totals, stock, shipping, status |
| 5 | Money & stock integrity | `docs/MODULES.md` M04/M05 | Checkout, Razorpay, cart, order status |
| 6 | Data & migrations | `CLAUDE.md` §6, `docs/DATABASE.md` | Models, migrations, deletes |
| 7 | Secrets & sensitive data | `CLAUDE.md` §3 | Every PR |
| 8 | Authentication & sessions | `docs/MODULES.md` M01 | Login, tokens, verification, reset, blocking |
| 9 | Frontend behaviour | `CLAUDE.md` §3 | Any `src/` change |
| 10 | Scope | PR description | Every PR |
| 11 | Evidence | `docs/SETUP.md` §5, CI | Every PR |
| 12 | Documentation | `CLAUDE.md` §5 step 7 | Any change to behaviour, an endpoint or a model |

---

## 4. Findings and severity

A finding names **the file (and line where useful), the rule it breaks, and the consequence**, so the author can act without a conversation.

| Severity | Meaning | Effect on the verdict |
|---|---|---|
| **Critical** | Security hole, data loss, or money/stock corruption | Changes required |
| **Major** | A real defect that breaks a rule or workflow, or a behaviour change with no test | Changes required |
| **Minor** | Real, but doesn't block. Fix it in this PR, or record it as an issue. | Approve with observations |
| **Info** | An observation or follow-up. No action needed now. | No effect |

**Always Critical, whatever the size:**
- **Authorization bypass:** an endpoint missing `get_current_user`/`require_staff`, a query not scoped to the current user (IDOR), a blocked user still served.
- **Server trusting the client for money:** a total, price, discount or amount taken from the request.
- **Payment verification weakened:** the Razorpay signature, or the gateway amount/status check, skipped or bypassed; a replay possible.
- **Stock or order corruption:** a stock change outside one transaction with `with_for_update()` row locks; an early `return` or error after a partial write without a rollback` that commits a partial write (see BUG-012).
- **Data destruction:** a hard delete of products, or of categories that have books; a destructive migration without the owner's approval.
- **A secret committed:** keys, passwords or tokens in code, in a committed `.env`, or in logs.

**Verdict rule:** any Critical or Major → **Changes required**. Only Minor or Info → **Approve with observations**. Nothing → **Approve**.

---

## 5. What each pass checks

**Pass 1 — Process**
- Branch is `type/scope-short-name`.
- PR title and commit subjects use `type(scope): summary`, with types `feat fix docs chore ci refactor test` and scopes `M01`–`M06`, `repo`, `deps`, `ci`.
- One commit does one thing.
- `package-lock.json` changes together with `package.json`.
- The PR targets `main`, which only the owner merges.
- A change to `.github/workflows/` must serve the PR's task and be named in the description, as its own `ci:` commit.
- Small related changes (docs, CI, fixes) belong in the task's PR, not in separate PRs (`CLAUDE.md` §4 rule 6).

**Pass 2 — API contract**
- Request and response shapes match `docs/API.md`, or `docs/API.md` is updated in the same PR.
- Errors are returned through `ApiError` as `{"error": "..."}` or DRF-style field errors (the frontend relies on these shapes).
- List endpoints keep the documented pagination.
- The frontend calls the API only through `src/services/*.service.ts`, uses the types in `src/types/` (updated with the API), and shows backend messages (`errorMessage()`).

**Pass 3 — Authorization & data isolation**
- Every view sets the right permission class.
- Customer queries filter by the current user's id.
- Admin endpoints use `require_staff`.
- Another user's object returns 404/403, never data.
- Frontend route guards are UX only; the backend must enforce the rule as well.

**Pass 4 — Business logic on the server**
- Totals, prices, shipping, stock limits and status transitions are computed on the server; the frontend only displays them.
- If the shipping rule changes, all four places in `CLAUDE.md` §8 change together.
- No client-only discounts or fake UI (see BUG-003).

**Pass 5 — Money & stock integrity**
- Writes that touch money or stock run in one transaction with `with_for_update()` row locks.
- Rows are locked in a stable order.
- Cancellation restores stock.
- Razorpay: HMAC signature check plus a gateway order/payment cross-check; a payment is processed only once.
- Abandoned online checkouts don't count as orders or revenue.

**Pass 6 — Data & migrations**
- `alembic check` is clean, and any new migration is explained (what it changes, whether it is reversible, data impact) and was run up and down.
- No destructive migration without approval.
- Products are soft-deleted.
- `docs/DATABASE.md` is updated.

**Pass 7 — Secrets & sensitive data**
- No key, password or token in the diff.
- `.env` files are not committed (only `.env.example`, with placeholders).
- No tokens or passwords in logs.
- User input is escaped in HTML emails.
- No `print()` of sensitive values.

**Pass 8 — Authentication & sessions**
- JWT refresh rotation is handled: both tokens are stored.
- Verification and reset tokens are separate and single-use.
- Auth endpoints are throttled.
- Blocked or inactive users are rejected.
- Passwords run through the four password rules (`core/security.password_errors`).

**Pass 9 — Frontend behaviour**
- Loading, empty and error states are handled.
- Nothing shows success before the backend confirms it.
- Image URLs use `getMediaUrl()` and book links use `createBookSlug()`.
- No hardcoded backend URLs.
- TypeScript stays strict: no `any`, no `@ts-ignore` without a reason; `localStorage` is read only in effects or handlers.
- Changes are scoped to the right context (`AuthContext` or `CartContext`).
- No commented-out code is added.

**Pass 10 — Scope**
- The diff matches the description; any file not mentioned in the description is questioned.
- No unrelated refactor or reformatting.
- No new dependency, app or folder without a stated reason.

**Pass 11 — Evidence**
- CI is green for the head SHA.
- New or changed behaviour has a test in `backend/app/tests/` that asserts the outcome, not just that something was called.
- A bug fix has a regression test.
- UI changes state how they were checked (browser, screenshots) or say they weren't.
- Distinguish what the reviewer **ran** from what they only **read**.

**Pass 12 — Documentation**
- `docs/API.md`, `docs/DATABASE.md` and `docs/MODULES.md` reflect the change.
- `CLAUDE.md` is updated if a project rule changed.
- `.audit/` statuses are updated when a `BUG-xxx` is fixed.

---

## 6. The review note (posted as a comment on the PR)

Keep it short and factual. No praise sections, no emoji banners. Use this format:

```
## Review of #<PR number> — round <n>

**Verdict:** Approve | Approve with observations | Changes required
**Head SHA reviewed:** <sha>   **CI:** Backend ✅/❌  Frontend ✅/❌
**Reviewer:** <name> (independent | self-review by the author)

### Findings
1. **[Critical|Major|Minor|Info]** `path/to/file.py:42` — <problem>. Rule: <rule + where it is written>. Consequence: <what goes wrong>. Fix: <what to do>.
(or: No findings.)

### Passes
| # | Pass | Result |
|---|---|---|
| 1 | Process | ran — no findings / N findings / N/A: <reason> |
| … | … | … |

### Verified
- Ran: <commands, tests, browser checks>
- Read: <files and docs>

### Not covered
- <anything not checked, and why>

Critical: X
Major: X
Minor: X
Info: X
```

The four count lines always come last, exactly in that format, so the result is visible at a glance. The PR comment is the review record. A new round is a **new comment** (`round 2`), never an edit of the previous one.

---

## 7. Before posting, confirm

- [ ] The head SHA and its CI result are recorded.
- [ ] Commits were read in order, then the combined diff.
- [ ] All 12 passes are recorded (findings, *no findings*, or *N/A* with a reason).
- [ ] The always-Critical classes in §4 were looked for specifically.
- [ ] Every finding names a file and a rule.
- [ ] *Verified* separates what was run from what was read; *Not covered* is honest.
- [ ] The verdict follows the verdict rule in §4, and the counts match the findings.

If any item is false, the review isn't finished. Say so rather than posting it.
