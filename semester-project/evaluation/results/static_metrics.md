# Static Evaluation Summary

- **Evaluation Date:** 2026-12-13  
- **Variant A (`mvp-metagpt`):** `d9ab1d1`
- **Variant B (`mvp-langgraph`):** `f1c9658`
- **Variant C (`mvp-openhands`):** `839fc64`

---

## 1. Consolidated Static Metrics Table (Live Measured)

| Metric | Target | Variant A (MetaGPT) | Variant B (LangGraph) | Variant C (OpenHands) |
|---|---|---|---|---|
| **M2** Requirements traceability (`RTM` → code → tests) | 100% F1–F9 | **100%** (9/9 F1–F9, 29/29 US in `docs/RTM.md`; 95 tests in 7 files — *unverified in Docker: `pytest` hung*) | **100%** (9/9 F1–F9, 29/29 US in `docs/RTM.md`; 29 tests in 17 files, 20/29 pass) | **100%** (9/9 F1–F9, 29/29 US in `docs/RTM.md`; 43 tests in 7 slice files, 43/43 pass) |
| **M4** Backend coverage | >= 70% lines, >= 60% branches | N/A (container `pytest` hung / timed out) | 64.4% lines (1191/1849), 33.7% branches (205/608) | N/A (`pytest-cov` not installed in container; 43/43 `pytest` passed) |
| **M6** Backend `pytest` | 100% pass | Hung / timed out in container (cancelled >10 min) | 20/29 (69.0%, 9 failed); `app/tests`: 3/7 | **43/43 (100.0%)** (live in Docker PostgreSQL) |
| **M6** Frontend test/build | 100% pass | build `failed` (1) | build `passed` (`tsc` + `vite`), Vitest 11/11 (100.0%) | build `passed` (`tsc` + `vite`, no unit tests) |
| **M8** Cyclomatic complexity (`lizard`) | avg CCN <= 10 | Combined avg CCN **3.51** (max 32, 4412 NLOC, 223 funcs, 14 >10); BE avg 4.5 (max 32), FE avg 2.6 (max 22) | Combined avg CCN **3.78** (max 37, 5560 NLOC, 348 funcs, 28 >10); BE avg 8.0 (max 37), FE avg 2.6 (max 35) | Combined avg CCN **5.47** (max 106, 4709 NLOC, 226 funcs, 28 >10); BE avg 11.08 (max 70), FE avg 3.49 (max 106) |
| **M9** Security & deps | 0 critical/high | pip-audit: 16 vulns; npm-audit: 0C/3H/4 total; semgrep: 1 findings | pip-audit: 0 vulns; npm-audit: 0C/2H/4 total; semgrep: 0 findings | pip-audit: 0 vulns; npm-audit: 0C/1H/2 total; semgrep: 0 findings |
| **M20** Human interventions | <= 5/milestone | CSV `null` (43 rows unpopulated); derived: 13 rejections (+2 post-accept fixes = 15; 9 merge-glue slices) | CSV **18** (max 5/slice); runs JSON `6`* | CSV **23** (max 7/slice); runs JSON `23` |
| **M21** Rework ratio | Tracked | CSV `null`; derived: 0.5652 (13/23) | 0.7059 (70.6%, 12/17) | 0.7200 (72.0%, 18/25) |
| **M22** Resource consumption | Tracked | 45.3 min, 357 calls, 2,895,154 in / 261,781 out, 208 pauses (`metagpt-metrics.json`) | 608.42 min, 2,810 calls, 98,939,555 in / 1,370,015 out, 8 pauses | CSV 1624.20 min (JSON 1624.21), 1,512 calls, >= 181,364,082 in / >= 708,506 out (lower bound), 9 pauses |
| **M23** Docs completeness | 100% | **100%** (5/5 R1; 6/6 proposal) | **100%** (5/5 R1; 6/6 proposal) | **100%** (5/5 R1; 6/6 proposal) |

## 2. Per-Milestone M20 Breakdown

| Variant | Milestone | M20 Count | <= 5 (H5) | Source / Notes |
|---|---|---:|:---:|---|
| A-MetaGPT | `PLAN` | 1 (derived) | Yes | CSV raw empty; rejections=1, post_accept_fix=0, acceptances=0 |
| A-MetaGPT | `SLICE-1` | 3 (derived) | Yes | CSV raw empty; rejections=3, post_accept_fix=0, acceptances=1 |
| A-MetaGPT | `SLICE-2` | 1 (derived) | Yes | CSV raw empty; rejections=1, post_accept_fix=0, acceptances=1 |
| A-MetaGPT | `SLICE-3` | 1 (derived) | Yes | CSV raw empty; rejections=1, post_accept_fix=0, acceptances=1 |
| A-MetaGPT | `SLICE-4` | 1 (derived) | Yes | CSV raw empty; rejections=1, post_accept_fix=0, acceptances=1 |
| A-MetaGPT | `SLICE-5` | 1 (derived) | Yes | CSV raw empty; rejections=1, post_accept_fix=0, acceptances=1 |
| A-MetaGPT | `SLICE-6` | 1 (derived) | Yes | CSV raw empty; rejections=1, post_accept_fix=0, acceptances=1 |
| A-MetaGPT | `SLICE-7` | 1 (derived) | Yes | CSV raw empty; rejections=1, post_accept_fix=0, acceptances=1 |
| A-MetaGPT | `SLICE-8` | 1 (derived) | Yes | CSV raw empty; rejections=1, post_accept_fix=0, acceptances=1 |
| A-MetaGPT | `SLICE-9` | 3 (derived) | Yes | CSV raw empty; rejections=1, post_accept_fix=2, acceptances=1 |
| A-MetaGPT | `FINAL-FIXES` | 1 (derived) | Yes | CSV raw empty; rejections=1, post_accept_fix=0, acceptances=1 |
| B-LangGraph | `PLAN` | 0 | Yes | `langgraph-intervention-log.csv` (`MANUAL_FIX` + `MILESTONE_REJECTED`) |
| B-LangGraph | `slice-1-foundation-auth-events` | 5 | Yes | `langgraph-intervention-log.csv` (`MANUAL_FIX` + `MILESTONE_REJECTED`) |
| B-LangGraph | `slice-2-individual-registrations-and-codes` | 3 | Yes | `langgraph-intervention-log.csv` (`MANUAL_FIX` + `MILESTONE_REJECTED`) |
| B-LangGraph | `slice-3-groups-and-minors-protection` | 2 | Yes | `langgraph-intervention-log.csv` (`MANUAL_FIX` + `MILESTONE_REJECTED`) |
| B-LangGraph | `slice-4-programs-concurrency-and-schedule` | 3 | Yes | `langgraph-intervention-log.csv` (`MANUAL_FIX` + `MILESTONE_REJECTED`) |
| B-LangGraph | `slice-5-administration-rbac-exports-audit` | 5 | Yes | `langgraph-intervention-log.csv` (`MANUAL_FIX` + `MILESTONE_REJECTED`) |
| C-OpenHands | `PLAN` | 1 | Yes | `openhands-intervention-log.csv` |
| C-OpenHands | `SLICE-1` | 3 | Yes | `openhands-intervention-log.csv` |
| C-OpenHands | `SLICE-2` | 3 | Yes | `openhands-intervention-log.csv` |
| C-OpenHands | `SLICE-3` | 2 | Yes | `openhands-intervention-log.csv` |
| C-OpenHands | `SLICE-4` | 6 | No | `openhands-intervention-log.csv` |
| C-OpenHands | `SLICE-5` | 7 | No | `openhands-intervention-log.csv` |
| C-OpenHands | `SLICE-6` | 1 | Yes | `openhands-intervention-log.csv` |

## 3. Variant-by-Variant findings

### Variant A (`mvp-metagpt` — `main` @ `d9ab1d1`)
- **Application code:** Resolved dynamically under `workspace/skaut_registrace_mvp/skaut_registrace_mvp/` (the repo is untouched).
- **Tests & build (M4/M6):** Frontend `npm test` build failed (`exit 1`); backend `pytest` inside Docker (`skaut_reg_backend`) hung and was cancelled after >10 min, leaving M4 coverage `N/A`.
- **Code quality & security (M8/M9):** Lowest average cyclomatic complexity (**3.51**, max 32, 4,412 NLOC), but highest dependency/security findings (`16` `pip-audit` vulnerabilities, `3` high `npm audit` issues, `1` `semgrep` finding).
- **Process & resources (M20–M23):** `metagpt-intervention-log.csv` left `pocita_se_m20`/`pocita_se_m21` blank across all 43 rows (15 interventions derived from `typ_udalosti`, max 3/slice); `metagpt-metrics.json` records **45.3 min**, **357 LLM calls**, **2.90M input / 262k output tokens**, and **208 rate-limit pauses**. Docs completeness (M23) = **100 %**.

### Variant B (`mvp-langgraph` — `main` @ `f1c9658`)
- **Tests & build (M4/M6):** Backend `pytest` passed **20/29 (69.0 %)** with **64.4 % line / 33.7 % branch coverage** (below H3 ≥ 70 % / ≥ 60 % target); frontend TypeScript build and **11/11 (100 %)** Vitest unit tests passed.
- **Code quality & security (M8/M9):** Clean complexity (**3.78** avg CCN, max 37, 5,560 NLOC) and **0** `pip-audit` / `semgrep` findings (`2` high `npm audit` dev-dependency advisories).
- **Process & resources (M20–M23):** **18** total human interventions in CSV (**max 5/slice**, meeting H5 `<= 5`), `70.6 %` rework ratio, **608.42 active min**, **2,810 LLM calls**, **98.9M input / 1.37M output tokens**, and `8` rate-limit pauses. Docs completeness (M23) = **100 %**.

### Variant C (`mvp-openhands` — `main` @ `839fc64`)
- **Tests & build (M4/M6):** Backend `pytest` passed **43/43 (100.0 %)** live inside Docker PostgreSQL (`results-C/artifacts-C.zip` → `openhands_pytest.txt`); M4 coverage is `N/A` because `pytest-cov` is not installed in the frozen container image. Frontend `tsc` + `vite build` passed (no frontend unit tests).
- **Code quality & security (M8/M9):** Highest complexity (**5.47** avg CCN, max **106** on frontend, max **70** on backend, 4,709 NLOC), **0** `pip-audit` / `semgrep` findings, and `1` high `npm audit` advisory.
- **Process & resources (M20–M23):** **23** total human interventions (`SLICE-4` = 6 and `SLICE-5` = 7 exceed H5 `<= 5`), `72.0 %` rework ratio, **1,624.2 min**, **1,512 LLM calls**, **>= 181.4M input / >= 708k output tokens** (lower bound), and `9` rate-limit pauses. Docs completeness (M23) = **100 %**.
