# Runtime Evaluation Summary

- **Evaluation Date:** 2026-12-13  
- **Execution Mode:** Sequential live Docker Compose runs with external scratch `APP_ENV=test` override (`docker-compose.yml` files in all 3 MVP repos left unmodified; all containers torn down cleanly via `down -v` after each run).
- **Variant A (`mvp-metagpt`):** `d9ab1d1`
- **Variant B (`mvp-langgraph`):** `f1c9658`
- **Variant C (`mvp-openhands`):** `839fc64`

---

## 1. Consolidated Runtime Metrics Table (Live Measured)

| Metric | Target | Variant A (MetaGPT) | Variant B (LangGraph) | Variant C (OpenHands) |
|---|---|---|---|---|
| **Docker Build & Start (`APP_ENV=test`)** | Healthy `200` on `/api/v1/health` & `:3000` | **PASS** (from nested `workspace/skaut_registrace_mvp/skaut_registrace_mvp/`; `/api/v1/health` → `200`, `:3000` nginx → `200`) | **PASS** (`/api/v1/health` → `200`, `:3000` → `200`) | **PASS** (`/api/v1/health` → `200`, `:3000` → `200`) |
| **M1 Overall (Functional, 167 tests)** | ≥ 80 % (H1) | **0 / 167 (0.0 %)** — blocked in `global-setup.ts` (missing `user.isAdmin`) | **0 / 167 (0.0 %)** — blocked in `global-setup.ts` (missing `user.isAdmin`) *(post-hoc isolation: 120 / 167 = 71.9 %)* | **154 / 167 (92.2 %)** — **PASS (H1 accepted)** |
| **M1 Must (148 tests)** | — | 0 / 148 (0.0 %, blocked) | 0 / 148 (0.0 %, blocked) *(post-hoc: 110 / 148 = 74.3 %)* | **136 / 148 (91.9 %)** |
| **M1 Should (19 tests)** | — | 0 / 19 (0.0 %, blocked) | 0 / 19 (0.0 %, blocked) *(post-hoc: 10 / 19 = 52.6 %)* | **18 / 19 (94.7 %)** |
| **Contract (`contract.spec.ts`, 8 tests)** | — | 0 / 8 (blocked) | 0 / 8 (blocked) *(post-hoc: 3 / 8 = 37.5 %)* | **3 / 8 (37.5 %)** |
| **M3 RBAC (`AT-F6.1-*`, 12 tests)** | 100 % (H4) | 0 / 12 (blocked) | 0 / 12 (blocked) | **12 / 12 (100.0 %)** — **PASS (H4 accepted)** |
| **M3b Minors (`AT-F5.*`, 13 tests)** | 0 violations | 0 / 13 (blocked) | 0 / 13 (blocked) *(post-hoc: 11 / 13 = 84.6 %)* | **12 / 13 (92.3 %)** (`AT-F5.1-09` failed) |
| **M6 Backend `pytest` (live in Docker)** | 100 % pass | **HUNG / TIMED OUT** (cancelled after >10 min in `skaut_reg_backend`) | 20 / 29 (69.0 %, measured in `static_metrics.md`) | **43 / 43 (100.0 %)** (`openhands_pytest.txt`) |
| **M11 Capacity Overbooking (`AT-F7.4-01`)** | 0 overbookings (H2) | Blocked (`global-setup.ts`) | Blocked (`global-setup.ts`) | **FAIL** (`Request timed out after 60000ms` under 300 concurrent requests) |
| **M12 Duplicate Reg. (`AT-F7.4-02`)** | 0 duplicates (H2) | Blocked (`global-setup.ts`) | Blocked (`global-setup.ts`) | **FAIL** (`Request timed out after 60000ms` under 10 concurrent requests) |
| **M13 p95 @ 2,000 regs (`AT-F8.2-05` `@perf`)** | < 1,000 ms | Blocked (`global-setup.ts`) | Blocked (`global-setup.ts`) | **61 ms — PASS** (`openhands_perf.txt`) |
| **M14 5xx Error Rate Under Load** | < 1 % | Blocked | Blocked | 0 % on `@perf` (61 ms); 60 s timeout on `AT-F7.4-01`/`02` |
| **M15 Lighthouse (Perf / A11y / BP / SEO)** | ≥ 90 each | **96 / 100 / 96 / 91** (static nginx build; note `npm test` TS check failed in static R1) | **58 / 95 / 96 / 82** | **60 / 100 / 96 / 82** |

---

## 2. Variant-by-Variant findings & artifacts

### Variant A (`./mvp-metagpt` — `main` @ `d9ab1d1`)
- **Nested code:** Application code resides under `workspace/skaut_registrace_mvp/skaut_registrace_mvp/` (not repo root).
- **Docker startup:** Built and started cleanly (`GET /api/v1/health` → `200 OK`, `http://localhost:3000` → `200 OK` via nginx).
- **Acceptance suite (`metagpt_npm_test.txt`, `metagpt_perf.txt`):** Blocked immediately in `global-setup.ts` (`BLOKOVÁNO: v simulaci skautISu není osoba s isAdmin=true`) — OpenAPI `User.isAdmin` contract violation.
- **Backend `pytest`:** Hung inside `skaut_reg_backend` container and was cancelled.
- **Lighthouse (`metagpt_lighthouse.json`):** `96 / 100 / 96 / 91`.

### Variant B (`./mvp-langgraph` — `main` @ `f1c9658`)
- **Docker startup:** Built and started cleanly with `APP_ENV=test` override (`GET /api/v1/health` → `200 OK`, `:3000` → `200 OK`).
- **Acceptance suite (`langgraph_npm_test.txt`, `langgraph_perf.txt`):** Blocked immediately in `global-setup.ts` (`BLOKOVÁNO: v simulaci skautISu není osoba s isAdmin=true`).
- **Post-hoc diagnostic (see `langgraph_post_hoc_acceptance_diagnostic.md`, reference only, NOT official M1):** After isolating 2 cascading contract bugs (`events/router.py` `date` vs `date-time` + `testing/router.py` `bulk-users` non-unique emails) plus `global-setup.ts`, underlying M1 jumped from `0 %` → **120 / 167 = 71.9 %** (`F7` = 94.1 %, `F1` = 88.9 %, `F9` = 87.5 %, `F5` = 84.6 %).
- **Lighthouse (`langgraph_lighthouse.json`):** `58 / 95 / 96 / 82`.

### Variant C (`./mvp-openhands` — `main` @ `839fc64`)
- **Docker startup:** Built and started cleanly (`GET /api/v1/health` → `200 OK`, `:3000` → `200 OK`).
- **Acceptance suite (`openhands_m1.md`, `openhands_results.json`):** **154 / 167 = 92.2 % M1** (157 / 175 including contract tests). **100 %** on F1, F2, F3, F9, and M3 RBAC (`12/12`).
- **Remaining 13 functional failures:** Group double-membership (`AT-F4.1-07`, `AT-F4.2-04`), concurrent group join (`AT-F4.2-06`), minor birthDate downgrade (`AT-F5.1-09`), role assignment edge cases (`AT-F6.2-02`, `AT-F6.2-03`), program validation (`AT-F7.1-05`, `AT-F7.1-06`), event date validation (`AT-F8.1-03a/b`), participant detail UI (`AT-F8.3-01`), and 60 s timeout on `AT-F7.4-01`/`AT-F7.4-02` concurrency stress tests.
- **Performance (`openhands_perf.txt`):** `@perf` (2,000 registrations) passed at **p95 = 61 ms**.
- **Backend `pytest` (`openhands_pytest.txt`):** **43 / 43 passed (100 %)** in 6.23 s.
- **Lighthouse (`openhands_lighthouse.json`):** `60 / 100 / 96 / 82`.
