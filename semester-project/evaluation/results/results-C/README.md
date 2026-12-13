# Variant C (OpenHands) — Evaluation Results

- **`openhands_results.json`** — Strict Playwright acceptance test output (`154/167 = 92.2%` M1; `157/175` including contract tests).
- **`artifacts-C.zip`** — Bundled raw runtime & test artifacts:
  - `openhands_m1.md` — Per-feature & per-story M1 breakdown report.
  - `openhands_perf.txt` — `@perf` test output (`p95 = 61 ms` at 2,000 registrations — PASS).
  - `openhands_lighthouse.json` — Lighthouse audit JSON (`60 / 100 / 96 / 82`).
  - `openhands_pytest.txt` — Live Docker PostgreSQL backend `pytest` output (`43/43` passed, 100%).
