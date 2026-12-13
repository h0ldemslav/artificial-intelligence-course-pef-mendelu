# Post-Hoc Acceptance Test Diagnostic — Variant B (`mvp-langgraph`)

**IMPORTANT — THIS IS A DIAGNOSTIC FILE, NOT OFFICIAL M1:**

This analysis isolates the cascading root causes behind Variant B's hidden Playwright acceptance test failures (`0%` → `9.1%` → `24.0%` → **`71.9%`**).
For the report, **the strict, unmodified MVP result is reported as the official M1** (per `methodology.md` and `project-proposal.md`), and use the post-hoc isolation below strictly in the qualitative failure analysis (VO3 / Discussion) to explain why the strict score was so low despite most features actually being implemented.

---

## 1. Executive Summary: Official M1 vs. Post-Hoc root-Cause isolation

| Stage | Description | Passed / Total (All 175) | M1 Functional (167 Tests) | Contract (8 Tests) | Dominant Remaining Blocker |
|---|---|---:|---:|---:|---|
| **0. Strict Untouched MVP (`main`)** | Frozen LangGraph output as merged to `main` | **0 / 175** (blocked) | **0.0 %** (blocked) | 0 / 8 | `global-setup.ts` blocked: `POST /auth/skautis-mock/login` omits required `user.isAdmin` (`openAPI.yaml` violation) |
| **1. `global-setup.ts` workaround** | Added `roles.includes("admin")` fallback in test setup | **16 / 175** (9.1 %) | **~9.0 %** | 1 / 8 | **157× HTTP 500** on `POST /api/v1/events`: `TypeError: can't compare offset-naive and offset-aware datetimes` |
| **2a. + `_to_naive_utc` in `EventInput`** | Fixed `backend/app/events/router.py:49-63` | **16 / 175** (9.1 %) | **~9.0 %** | 1 / 8 | `POST /events` returned `201`, but **156× `RangeError: Invalid time value`** (`startDate`/`endDate` serialized as `date-time` instead of `YYYY-MM-DD`) |
| **2b. + `YYYY-MM-DD` serialization** | Fixed `backend/app/events/router.py:114-115` | **41 / 175** (23.4 %) | **40 / 167 (24.0 %)** | 1 / 8 | **127× `409 ALREADY_REGISTERED`**: `POST /api/v1/test/bulk-users` reused `bulkuser1@example.com` on every call |
| **3. + Unique `bulk-users` fix** | Fixed `backend/app/testing/router.py` (`bulk_users` unique emails + `registered=True`) | **123 / 175** (70.3 %) | **120 / 167 (71.9 %)** | **3 / 8 (37.5 %)** | Remaining 47 functional failures: 12× HTTP 500 on `GET /registrations/{id}` (F6/F8.3), `PATCH /registrations/me` 422 (F2.4), `GET /registrations/me` 404 regression, 2× 60s timeout on `F7.4` concurrency |

This comes down to:

- **Official H1:** **Rejected (H0 holds)** for Variant B (`0 %` strict / `9.1 %` with `global-setup` workaround).
- **Post-hoc underlying capability:** Once just **2 cascading contract bugs** (`events` date format + `test/bulk-users` email reuse) are removed, the LangGraph MVP jumps to **M1 = 71.9 % (120 / 167)** — with **Must = 110 / 148 (74.3 %)** and **Should = 10 / 19 (52.6 %)**, which proves that the agent actually implemented most of the domain logic across F1–F9, and would be right near the **~80 % threshold** if not for the late Slice 5 regression on `GET /registrations/{id}` (12× HTTP 500).

## 2. Full per-feature breakdown (stage 3 — `120 / 167 = 71.9 %`)

From `npm run report:m1` on `results/results.json`:

| Feature | Passed | Total | Pass Rate | Assessment |
|---|--:|--:|--:|---|
| **F7** Programs & Capacity | 32 | 34 | **94.1 %** | **100 %** on CRUD (`US-F7.1`), public catalog (`F7.2`), signup/unsignup (`F7.3`), schedule (`F7.5`), occupancy (`F7.6`). Only the 2 heavy concurrency tests (`F7.4`) timed out at 60 s. |
| **F1** Account & Login | 8 | 9 | **88.9 %** | **100 %** on logout & route protection (`US-F1.2`). Only `AT-F1.1-03` failed (`skautisPersonId` schema drift). |
| **F9** Audit Log | 7 | 8 | **87.5 %** | **100 %** on audit viewing & filtering (`US-F9.2`); `4/5` on recording operations (`US-F9.1`). |
| **F5** Minors Protection | 11 | 13 | **84.6 %** | Core minor-without-group blocking & adult-leader rules pass (`8/9` on `F5.1`, `3/4` on `F5.2`). |
| **F8** Event Administration | 22 | 28 | **78.6 %** | **100 %** on event creation (`US-F8.1`, 13/13), `4/6` on participant overview, `5/7` on CSV export. `F8.3` (0/2) hit the `GET /registrations/{id}` 500 bug. |
| **F4** Groups & Leaders | 16 | 25 | **64.0 %** | `7/8` on group creation, `5/8` on joining (one minor error-code mismatch: `ALREADY_HAS_GROUP` vs `ALREADY_IN_GROUP`), `2/6` on member removal. |
| **F2** Individual Registration | 13 | 25 | **52.0 %** | **100 %** on registration window (`F2.3`) & `8/13` on `F2.1`; `F2.4` (`0/4`) failed due to `PATCH /registrations/me` returning 422. |
| **F3** Unique Identification Code | 3 | 6 | **50.0 %** | Code generation passes (`2/3`), display tests partially affected by `GET /registrations/me` 404 regression. |
| **F6** Roles & Permissions (RBAC) | 8 | 19 | **42.1 %** | Role assignment (`US-F6.2`) passes **6 / 7 (85.7 %)**, but category access matrix (`US-F6.1`, `2/12`) crashed with **HTTP 500** on `GET /registrations/{id}` (10 tests). |

## 3. Root-Cause breakdown of all failures

### A. The 3 cascading contract bugs (masking ~63 percentage points of M1)

1. **Auth `User` schema drift (`backend/app/auth/router.py:121-131`):** Returned `roles: ["admin"]` and `personId` instead of `openAPI.yaml`'s required `isAdmin`, `skautisPersonId`, `displayName` → blocked `global-setup.ts`.
2. **Event `date` vs `date-time` drift (`backend/app/events/router.py:55, 114-115`):** `EventInput` compared naive `endDate` against aware `registrationClosesAt` (**157× HTTP 500**), and `event_to_dict` serialized `startDate`/`endDate` with `T00:00:00Z` instead of `YYYY-MM-DD` (**156× `RangeError`**).
3. **`POST /test/bulk-users` non-unique emails (`backend/app/testing/router.py:134`):** Reused `bulkuser{i+1}@example.com` starting at `1` on every call instead of creating unique users, and ignored `registered: true` (**127× `409 ALREADY_REGISTERED`**).

### B. Remaining failure clusters in stage 3 (47 functional failures)
1. **`GET /registrations/{registrationId}` HTTP 500 (12 tests — F6.1, F8.3, F4.3):** A late Slice 5 regression inside registration detail retrieval accounts for **~7.2 percentage points** of M1 by itself.
2. **`PATCH /registrations/me` returning 422 & `GET /registrations/me` returning 404 (8 tests — F2.1, F2.4, F3.2, F4.3):** Cross-slice regressions introduced while `flash-lite` edited the 37 KB `backend/app/registrations/router.py` during Slice 5.
3. **Heavy concurrency timeout (`AT-F7.4-01`, `AT-F7.4-02` — 2 tests):** 300 concurrent requests against single-worker Uvicorn / default SQLAlchemy connection pool timed out at 60 s.
4. **Minor OpenAPI contract mismatches (~10 tests):** e.g. `ALREADY_HAS_GROUP` instead of `ALREADY_IN_GROUP`, missing `phone` allowed on registration, `registeredCount` missing on `POST /events` response, `Problem` error payload format (`CT-07`).

## 4. Discussion points for the final report (MAS vs. Single Agent, models & tooling)

- **Why MAS struggled under project constraints compared to single agent? Possible root cause:**
  1. **Free-tier model ceiling (`gemini-3.5-flash-lite` / `gemini-3.1-flash-lite`):** The project methodology constrained workers to free-tier `flash-lite` models with tight RPM/RPD quotas (`REQUESTS_PER_SECOND=0.07`, 500 RPD). As the codebase grew past 37–42 KB per file in Slice 5, `flash-lite` degraded sharply — causing edit loops, missing OpenAPI field names, and cross-slice regressions. Frontier coding models (e.g., Claude Sonnet/Opus, Gemini Carbon/Neon) would probably handle cross-file refactors and strict OpenAPI compliance with far fewer regressions.
  2. **Harness maturity & orchestration overhead:** Custom LangGraph required substantial custom tooling engineering (read-cache dedup, `edit_file` nearest-snippet hints, loop circuit-breakers, rate limiting) and consumed **86.9M+ input tokens, 2,534+ LLM calls, and 563+ active minutes**, yet still fell short of single agent which benefits from an already tested coding-agent harness.
  3. **Self-written tests (`M6`) vs. hidden acceptance tests (`M1`):** Because the agent wrote both endpoints and its own `pytest` tests, its unit tests mirrored the same contract mistakes (`roles` instead of `isAdmin`, `datetime` for `date`, single-call `bulk-users`). Only hidden black-box tests (`M1`) exposed the contract drift.
