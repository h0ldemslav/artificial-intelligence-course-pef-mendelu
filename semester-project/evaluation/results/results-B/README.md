# Variant B (LangGraph) — Evaluation Results

- **`langgraph_results.json`** — Strict Playwright acceptance test output (`0/167` — blocked in `global-setup.ts` due to missing `user.isAdmin`).
- **`langgraph_post_hoc_acceptance_diagnostic.md`** — Post-hoc root-cause diagnostic isolating 2 cascading contract bugs (`0%` → `71.9%` M1, reference only — not official M1).
- **`artifacts-B.zip`** — Bundled raw runtime & test artifacts:
  - `langgraph_m1.md` & `langgraph_npm_test.txt` — Strict M1 summary and Playwright console output.
  - `langgraph_perf.txt` — `@perf` test run output (blocked in `global-setup.ts`).
  - `langgraph_lighthouse.json` — Lighthouse audit JSON (`58 / 95 / 96 / 82`).
  - `langgraph_pytest.txt` — Backend `pytest --cov=app --cov-branch` output (`20/29` passed, `64.4%` line / `33.7%` branch coverage).
