# Variant A (MetaGPT) — Evaluation Results

- **`metagpt_results.json`** — Strict Playwright acceptance test output (`0/167` — blocked in `global-setup.ts` due to missing `user.isAdmin`).
- **`artifacts-A.zip`** — Bundled raw runtime artifacts:
  - `metagpt_docker_up.txt` — Docker Compose build & startup log (from nested `workspace/skaut_registrace_mvp/skaut_registrace_mvp/`).
  - `metagpt_m1.md` & `metagpt_npm_test.txt` — M1 summary and Playwright console output.
  - `metagpt_perf.txt` — `@perf` test run output (blocked in `global-setup.ts`).
  - `metagpt_lighthouse.json` — Lighthouse audit JSON (`96 / 100 / 96 / 91`).
  - `metagpt_pytest.txt` — Backend `pytest` log (hung in container and cancelled after >10 min).
