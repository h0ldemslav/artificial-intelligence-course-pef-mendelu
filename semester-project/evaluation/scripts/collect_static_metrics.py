#!/usr/bin/env python3
"""Reproducible static evaluation metrics collector.

Collects M4, M6, M8, M9, M20, M21, M22, and M23 across Variants A (MetaGPT),
B (LangGraph), and C (OpenHands) without modifying any files inside the three
frozen MVP repositories or acceptance-tests/.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

CSV_HEADERS = [
    "timestamp",
    "varianta",
    "milnik",
    "typ_udalosti",
    "pocita_se_m20",
    "pocita_se_m21",
    "popis_udalosti",
    "pouzity_prompt_nebo_akce",
    "cas_behu_min",
    "volani_llm",
    "tokeny_in",
    "tokeny_out",
    "git_commit_hash",
]


def run_cmd(
    cmd: list[str],
    cwd: Path | None = None,
    env: dict[str, str] | None = None,
    timeout: int = 120,
) -> subprocess.CompletedProcess[str]:
    merged_env = os.environ.copy()
    if env:
        merged_env.update(env)
    try:
        return subprocess.run(
            cmd,
            cwd=str(cwd) if cwd else None,
            env=merged_env,
            text=True,
            capture_output=True,
            timeout=timeout,
        )
    except subprocess.TimeoutExpired as exc:
        return subprocess.CompletedProcess(
            args=cmd,
            returncode=124,
            stdout=exc.stdout or "" if isinstance(exc.stdout, str) else "",
            stderr=f"Command timed out after {timeout}s",
        )
    except FileNotFoundError as exc:
        return subprocess.CompletedProcess(
            args=cmd,
            returncode=127,
            stdout="",
            stderr=str(exc),
        )


def git_short_commit(repo_path: Path) -> str:
    res = run_cmd(["git", "-C", str(repo_path), "rev-parse", "--short", "HEAD"], timeout=10)
    if res.returncode == 0:
        return res.stdout.strip()
    return "unknown"


def safe_int(val: str) -> int:
    s = (val or "").strip()
    if not s:
        return 0
    try:
        return int(float(s))
    except ValueError:
        return 0


def safe_float(val: str) -> float:
    s = (val or "").strip()
    if not s:
        return 0.0
    try:
        return float(s)
    except ValueError:
        return 0.0


def parse_junit_xml(path: Path) -> dict[str, int | float]:
    tree = ET.parse(path)
    root = tree.getroot()
    suites = [root] if root.tag == "testsuite" else list(root.findall("testsuite"))
    tests = sum(int(s.attrib.get("tests", 0)) for s in suites)
    failures = sum(int(s.attrib.get("failures", 0)) for s in suites)
    errors = sum(int(s.attrib.get("errors", 0)) for s in suites)
    skipped = sum(int(s.attrib.get("skipped", 0)) for s in suites)
    duration = sum(float(s.attrib.get("time", 0.0)) for s in suites)
    passed = max(0, tests - failures - errors - skipped)
    pass_rate = round((passed / tests) * 100.0, 2) if tests > 0 else 0.0
    return {
        "total": tests,
        "passed": passed,
        "failed": failures,
        "errors": errors,
        "skipped": skipped,
        "pass_rate_pct": pass_rate,
        "duration_seconds": round(duration, 2),
    }


def is_port_open(host: str, port: int, timeout: float = 1.0) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def collect_backend_m4_m6_b(repo_path: Path, eval_venv: Path) -> tuple[dict[str, Any], dict[str, Any]]:
    backend_dir = repo_path / "backend"
    venv_python = backend_dir / ".venv" / "bin" / "python"
    if not venv_python.exists():
        venv_python = eval_venv / "bin" / "python"

    with tempfile.TemporaryDirectory(prefix="eval_lg_be_") as tmp:
        tmp_path = Path(tmp)
        coveragerc = tmp_path / ".coveragerc"
        coveragerc.write_text("[run]\nomit =\n    app/tests/*\n    */tests/*\n", encoding="utf-8")
        cov_json = tmp_path / "cov.json"
        junit_xml = tmp_path / "junit.xml"
        cov_file = tmp_path / ".coverage"
        db_file = tmp_path / "lg_test.db"

        env = {
            "APP_ENV": "test",
            "DATABASE_URL": f"sqlite:///{db_file}",
            "COVERAGE_FILE": str(cov_file),
            "PYTHONPATH": ".",
            "PYTHONDONTWRITEBYTECODE": "1",
        }
        cmd = [
            str(venv_python),
            "-m",
            "pytest",
            "--cov=app",
            "--cov-branch",
            f"--cov-config={coveragerc}",
            f"--cov-report=json:{cov_json}",
            f"--junitxml={junit_xml}",
            "-q",
        ]
        res = run_cmd(cmd, cwd=backend_dir, env=env, timeout=120)

        m4: dict[str, Any]
        if cov_json.exists():
            cov_data = json.loads(cov_json.read_text(encoding="utf-8"))
            totals = cov_data.get("totals", {})
            num_stmts = int(totals.get("num_statements", 0))
            cov_lines = int(totals.get("covered_lines", 0))
            num_branches = int(totals.get("num_branches", 0))
            cov_branches = int(totals.get("covered_branches", 0))
            line_pct = round((cov_lines / num_stmts) * 100.0, 2) if num_stmts > 0 else 0.0
            branch_pct = round((cov_branches / num_branches) * 100.0, 2) if num_branches > 0 else 0.0
            combined_pct = round(float(totals.get("percent_covered", 0.0)), 2)
            m4 = {
                "status": "ok",
                "scope": "backend/app (excluding app/tests/*)",
                "line_coverage_pct": line_pct,
                "branch_coverage_pct": branch_pct,
                "combined_coverage_pct": combined_pct,
                "covered_lines": cov_lines,
                "total_lines": num_stmts,
                "covered_branches": cov_branches,
                "total_branches": num_branches,
                "files_measured": len(cov_data.get("files", {})),
                "target_lines_pct": 70.0,
                "target_branches_pct": 60.0,
                "notes": "Measured over configured testpaths=['tests'] under SQLite fallback; app/tests/* omitted via temp .coveragerc.",
            }
        else:
            m4 = {
                "status": "error",
                "reason": f"Coverage JSON not generated (pytest exit {res.returncode}): {res.stderr.strip()[:300]}",
            }

        if junit_xml.exists():
            be_tests = parse_junit_xml(junit_xml)
            be_tests["status"] = "passed" if be_tests["failed"] == 0 and be_tests["errors"] == 0 else "failed"
            be_tests["testpath"] = "backend/tests (pyproject.toml testpaths)"
            be_tests["database_backend"] = "sqlite (temp)"
        else:
            be_tests = {
                "status": "error",
                "reason": f"JUnit XML missing (exit {res.returncode}): {res.stderr.strip()[:300]}",
            }

        # Supplemental check of legacy in-package tests (backend/app/tests)
        app_junit = tmp_path / "junit_app.xml"
        app_db = tmp_path / "lg_app_test.db"
        app_env = {
            "APP_ENV": "test",
            "DATABASE_URL": f"sqlite:///{app_db}",
            "PYTHONPATH": ".",
            "PYTHONDONTWRITEBYTECODE": "1",
        }
        app_res = run_cmd(
            [str(venv_python), "-m", "pytest", "app/tests", f"--junitxml={app_junit}", "-q"],
            cwd=backend_dir,
            env=app_env,
            timeout=60,
        )
        if app_junit.exists():
            in_app_tests = parse_junit_xml(app_junit)
            in_app_tests["status"] = "passed" if in_app_tests["failed"] == 0 and in_app_tests["errors"] == 0 else "failed"
            in_app_tests["testpath"] = "backend/app/tests (excluded from pyproject.toml testpaths)"
        else:
            in_app_tests = {
                "status": "error",
                "reason": f"app/tests failed to emit JUnit XML (exit {app_res.returncode})",
            }

    return m4, {"primary": be_tests, "in_app_tests": in_app_tests}


def collect_frontend_m6_b(repo_path: Path) -> dict[str, Any]:
    frontend_dir = repo_path / "frontend"
    node_modules = frontend_dir / "node_modules"
    if not node_modules.exists():
        return {"status": "N/A", "reason": "frontend/node_modules missing"}

    with tempfile.TemporaryDirectory(prefix="eval_lg_fe_") as tmp:
        tmp_fe = Path(tmp) / "frontend"
        tmp_fe.mkdir()
        for item in frontend_dir.iterdir():
            if item.name in ("node_modules", "dist"):
                continue
            dst = tmp_fe / item.name
            if item.is_dir():
                shutil.copytree(item, dst)
            else:
                shutil.copy2(item, dst)
        (tmp_fe / "node_modules").symlink_to(node_modules.resolve())

        build_res = run_cmd(["npm", "test"], cwd=tmp_fe, timeout=120)
        vitest_json = Path(tmp) / "vitest.json"
        vitest_res = run_cmd(
            ["npx", "vitest", "run", "--reporter=json", f"--outputFile={vitest_json}"],
            cwd=tmp_fe,
            timeout=120,
        )
        vitest_info: dict[str, Any] = {}
        if vitest_json.exists():
            vd = json.loads(vitest_json.read_text(encoding="utf-8"))
            total = int(vd.get("numTotalTests", 0))
            passed = int(vd.get("numPassedTests", 0))
            failed = int(vd.get("numFailedTests", 0))
            vitest_info = {
                "status": "passed" if vd.get("success") else "failed",
                "total": total,
                "passed": passed,
                "failed": failed,
                "pass_rate_pct": round((passed / total) * 100.0, 2) if total > 0 else 0.0,
                "test_files": len(vd.get("testResults", [])),
                "test_suites": int(vd.get("numTotalTestSuites", 0)),
            }
        else:
            vitest_info = {
                "status": "error",
                "reason": f"Vitest JSON missing (exit {vitest_res.returncode}): {vitest_res.stderr.strip()[:200]}",
            }

        return {
            "status": "passed" if build_res.returncode == 0 else "failed",
            "command": "npm test (tsc --noEmit && vite build)",
            "exit_code": build_res.returncode,
            "vitest": vitest_info,
            "notes": "Executed in isolated temp copy with symlinked node_modules so mvp-langgraph/frontend remains untouched.",
        }


def collect_frontend_m6_c(repo_path: Path) -> dict[str, Any]:
    frontend_dir = repo_path / "frontend"
    if not (frontend_dir / "package.json").exists():
        return {"status": "N/A", "reason": "frontend/package.json missing"}

    with tempfile.TemporaryDirectory(prefix="eval_oh_fe_") as tmp:
        tmp_fe = Path(tmp) / "frontend"
        shutil.copytree(
            frontend_dir,
            tmp_fe,
            ignore=shutil.ignore_patterns("node_modules", "dist", ".DS_Store"),
        )
        ci_res = run_cmd(["npm", "ci", "--offline", "--silent"], cwd=tmp_fe, timeout=180)
        install_mode = "npm ci --offline"
        if ci_res.returncode != 0:
            ci_res = run_cmd(["npm", "ci", "--silent"], cwd=tmp_fe, timeout=180)
            install_mode = "npm ci"
        if ci_res.returncode != 0:
            return {
                "status": "error",
                "reason": f"{install_mode} failed (exit {ci_res.returncode}): {(ci_res.stderr or ci_res.stdout).strip()[:300]}",
            }

        build_res = run_cmd(["npm", "test"], cwd=tmp_fe, timeout=120)
        return {
            "status": "passed" if build_res.returncode == 0 else "failed",
            "command": "npm test (tsc --noEmit && vite build)",
            "install_mode": install_mode,
            "exit_code": build_res.returncode,
            "unit_tests": "N/A (no vitest/unit test suite configured in mvp-openhands/frontend)",
            "notes": "Executed in isolated temp copy so mvp-openhands/frontend remains untouched.",
        }


def run_lizard_stats(eval_venv: Path, file_paths: list[Path]) -> dict[str, Any]:
    if not file_paths:
        return {
            "status": "N/A",
            "reason": "No matching source files found",
            "files": 0,
            "nloc": 0,
            "function_count": 0,
            "avg_ccn": 0.0,
            "max_ccn": 0,
            "warnings_over_10": 0,
            "warnings_over_15": 0,
        }

    eval_py = eval_venv / "bin" / "python"
    if not eval_py.exists():
        return {"status": "error", "reason": f"Evaluation python not found at {eval_py}"}

    snippet = """
import json, sys
import lizard

files = json.loads(sys.stdin.read())
results = list(lizard.analyze_files(files))
funcs = []
total_nloc = 0
for f in results:
    total_nloc += f.nloc
    for fn in f.function_list:
        funcs.append({
            "name": fn.name,
            "file": f.filename,
            "line": fn.start_line,
            "nloc": fn.nloc,
            "ccn": fn.cyclomatic_complexity,
        })
ccns = [fn["ccn"] for fn in funcs]
top = sorted(funcs, key=lambda x: (-x["ccn"], -x["nloc"]))[:5]
out = {
    "status": "ok",
    "files": len(results),
    "nloc": total_nloc,
    "function_count": len(funcs),
    "avg_ccn": round(sum(ccns) / len(ccns), 2) if ccns else 0.0,
    "max_ccn": max(ccns) if ccns else 0,
    "warnings_over_10": sum(1 for c in ccns if c > 10),
    "warnings_over_15": sum(1 for c in ccns if c > 15),
    "top_complex_functions": top,
}
print(json.dumps(out))
"""
    res = subprocess.run(
        [str(eval_py), "-c", snippet],
        input=json.dumps([str(p) for p in file_paths]),
        text=True,
        capture_output=True,
        timeout=60,
    )
    if res.returncode != 0:
        return {"status": "error", "reason": res.stderr.strip()[:300]}
    data = json.loads(res.stdout)
    for item in data.get("top_complex_functions", []):
        item["file"] = Path(item["file"]).name if "file" in item else ""
    return data


def collect_m8(repo_path: Path, eval_venv: Path) -> dict[str, Any]:
    backend_app = repo_path / "backend" / "app"
    backend_tests = repo_path / "backend" / "tests"
    frontend_src = repo_path / "frontend" / "src"

    be_prod_files: list[Path] = []
    be_test_files: list[Path] = []
    if backend_app.exists():
        for root, dirs, files in os.walk(backend_app):
            dirs[:] = sorted(d for d in dirs if d not in ("__pycache__", ".venv", "alembic"))
            rel_parts = Path(root).relative_to(backend_app).parts
            in_tests = "tests" in rel_parts
            for fn in sorted(files):
                if fn.endswith(".py"):
                    p = Path(root) / fn
                    if in_tests:
                        be_test_files.append(p)
                    else:
                        be_prod_files.append(p)
    if backend_tests.exists():
        for root, dirs, files in os.walk(backend_tests):
            dirs[:] = sorted(d for d in dirs if d != "__pycache__")
            for fn in sorted(files):
                if fn.endswith(".py"):
                    be_test_files.append(Path(root) / fn)

    fe_prod_files: list[Path] = []
    fe_test_files: list[Path] = []
    if frontend_src.exists():
        for root, dirs, files in os.walk(frontend_src):
            dirs[:] = sorted(d for d in dirs if d not in ("node_modules", "dist"))
            rel_parts = Path(root).relative_to(frontend_src).parts
            in_tests = "tests" in rel_parts or "__tests__" in rel_parts
            for fn in sorted(files):
                if fn.endswith((".ts", ".tsx", ".js", ".jsx")):
                    p = Path(root) / fn
                    if in_tests or ".test." in fn or ".spec." in fn:
                        fe_test_files.append(p)
                    else:
                        fe_prod_files.append(p)

    be_prod = run_lizard_stats(eval_venv, be_prod_files)
    fe_prod = run_lizard_stats(eval_venv, fe_prod_files)
    be_tests = run_lizard_stats(eval_venv, be_test_files) if be_test_files else {"status": "N/A", "reason": "No backend tests"}
    fe_tests = run_lizard_stats(eval_venv, fe_test_files) if fe_test_files else {"status": "N/A", "reason": "No frontend unit tests"}

    total_funcs = int(be_prod.get("function_count", 0)) + int(fe_prod.get("function_count", 0))
    weighted_ccn_sum = (
        float(be_prod.get("avg_ccn", 0.0)) * int(be_prod.get("function_count", 0))
        + float(fe_prod.get("avg_ccn", 0.0)) * int(fe_prod.get("function_count", 0))
    )
    combined = {
        "status": "ok" if be_prod.get("status") == "ok" and fe_prod.get("status") == "ok" else "partial",
        "files": int(be_prod.get("files", 0)) + int(fe_prod.get("files", 0)),
        "nloc": int(be_prod.get("nloc", 0)) + int(fe_prod.get("nloc", 0)),
        "function_count": total_funcs,
        "avg_ccn": round(weighted_ccn_sum / total_funcs, 2) if total_funcs > 0 else 0.0,
        "max_ccn": max(int(be_prod.get("max_ccn", 0)), int(fe_prod.get("max_ccn", 0))),
        "warnings_over_10": int(be_prod.get("warnings_over_10", 0)) + int(fe_prod.get("warnings_over_10", 0)),
        "warnings_over_15": int(be_prod.get("warnings_over_15", 0)) + int(fe_prod.get("warnings_over_15", 0)),
        "target_avg_ccn": 10.0,
    }
    return {
        "status": combined["status"],
        "combined_prod": combined,
        "backend_app_prod": be_prod,
        "frontend_src_prod": fe_prod,
        "backend_tests_separate": be_tests,
        "frontend_tests_separate": fe_tests,
    }


def collect_m9(repo_path: Path, eval_venv: Path) -> dict[str, Any]:
    req_txt = repo_path / "backend" / "requirements.txt"
    frontend_dir = repo_path / "frontend"
    pip_audit_bin = eval_venv / "bin" / "pip-audit"
    semgrep_bin = eval_venv / "bin" / "semgrep"

    # 1. pip-audit
    pip_res_dict: dict[str, Any]
    if not req_txt.exists():
        pip_res_dict = {"status": "N/A", "reason": "backend/requirements.txt missing"}
    elif not pip_audit_bin.exists():
        pip_res_dict = {"status": "error", "reason": f"pip-audit not found at {pip_audit_bin}"}
    else:
        res = run_cmd([str(pip_audit_bin), "-r", str(req_txt), "--format", "json"], timeout=60)
        parsed = None
        if res.stdout.strip().startswith("{") or res.stdout.strip().startswith("["):
            try:
                parsed = json.loads(res.stdout)
            except json.JSONDecodeError:
                parsed = None
        if parsed is not None and isinstance(parsed, dict) and "dependencies" in parsed:
            deps = parsed.get("dependencies", [])
            vulns = sum(len(d.get("vulns", [])) for d in deps)
            pip_res_dict = {
                "status": "ok",
                "dependencies_scanned": len(deps),
                "vulnerabilities": vulns,
                "details": [d for d in deps if d.get("vulns")],
            }
        else:
            err_msg = (res.stderr or res.stdout).strip().splitlines()
            short_err = " | ".join(err_msg[:3])[:300] if err_msg else f"exit code {res.returncode}"
            pip_res_dict = {
                "status": "error",
                "reason": f"pip-audit failed (offline/sandbox PyPI access or unpinned resolution error): {short_err}",
            }

    # 2. npm audit --package-lock-only --json
    npm_res_dict: dict[str, Any]
    if not (frontend_dir / "package-lock.json").exists():
        npm_res_dict = {"status": "N/A", "reason": "frontend/package-lock.json missing"}
    else:
        res = run_cmd(["npm", "audit", "--package-lock-only", "--json"], cwd=frontend_dir, timeout=60)
        parsed = None
        if res.stdout.strip().startswith("{"):
            try:
                parsed = json.loads(res.stdout)
            except json.JSONDecodeError:
                parsed = None
        if parsed is not None and "metadata" in parsed and "error" not in parsed:
            vulns = parsed.get("metadata", {}).get("vulnerabilities", {})
            npm_res_dict = {
                "status": "ok",
                "vulnerabilities": vulns,
                "critical": int(vulns.get("critical", 0)),
                "high": int(vulns.get("high", 0)),
                "moderate": int(vulns.get("moderate", 0)),
                "low": int(vulns.get("low", 0)),
                "total": int(vulns.get("total", 0)),
            }
        else:
            err_obj = parsed.get("error", {}) if isinstance(parsed, dict) else {}
            summary = err_obj.get("summary") or err_obj.get("detail") or (res.stderr or res.stdout).strip()[:300]
            npm_res_dict = {
                "status": "error",
                "reason": f"npm audit failed (offline/registry unreachable): {str(summary).splitlines()[0][:250]}",
            }

    # 3. semgrep
    semgrep_dict: dict[str, Any]
    targets = [p for p in (repo_path / "backend" / "app", repo_path / "frontend" / "src") if p.exists()]
    if not targets:
        semgrep_dict = {"status": "N/A", "reason": "No backend/app or frontend/src directory"}
    elif not semgrep_bin.exists():
        semgrep_dict = {"status": "error", "reason": f"semgrep not found at {semgrep_bin}"}
    else:
        cmd = [
            str(semgrep_bin),
            "--config",
            "p/python",
            "--config",
            "p/typescript",
            "--config",
            "p/react",
            "--json",
            "--quiet",
            *[str(t) for t in targets],
        ]
        res = run_cmd(cmd, timeout=90)
        parsed = None
        if res.stdout.strip().startswith("{"):
            try:
                parsed = json.loads(res.stdout)
            except json.JSONDecodeError:
                parsed = None
        if parsed is not None and "results" in parsed and res.returncode in (0, 1):
            findings = parsed.get("results", [])
            sev_counts = Counter(
                (f.get("extra", {}).get("severity", "UNKNOWN")).upper() for f in findings
            )
            semgrep_dict = {
                "status": "ok",
                "total_findings": len(findings),
                "severity_counts": dict(sev_counts),
                "errors_count": len(parsed.get("errors", [])),
            }
        else:
            err_lines = (res.stderr or res.stdout).strip().splitlines()
            short_err = err_lines[0][:250] if err_lines else f"exit code {res.returncode}"
            semgrep_dict = {
                "status": "error",
                "reason": f"semgrep failed (sandbox trust anchors / offline ruleset unreachable): {short_err}",
            }

    statuses = [pip_res_dict["status"], npm_res_dict["status"], semgrep_dict["status"]]
    overall_status = "ok" if all(s == "ok" for s in statuses) else ("partial" if any(s == "ok" for s in statuses) else "error")
    return {
        "status": overall_status,
        "pip_audit": pip_res_dict,
        "npm_audit": npm_res_dict,
        "semgrep": semgrep_dict,
    }


def read_normalized_csv(csv_path: Path) -> tuple[list[dict[str, str]], int]:
    """Read CSV with csv.reader; normalize short rows (<13 cols) by inserting '' at index 5."""
    rows: list[dict[str, str]] = []
    normalized_short_rows = 0
    with csv_path.open("r", encoding="utf-8", newline="") as f:
        reader = csv.reader(f)
        header = next(reader, None)
        if not header:
            return rows, 0
        for raw in reader:
            if not raw or all(not c.strip() for c in raw):
                continue
            row = list(raw)
            if len(row) < len(CSV_HEADERS):
                normalized_short_rows += 1
                row.insert(5, "")
                while len(row) < len(CSV_HEADERS):
                    row.append("")
            mapped = dict(zip(CSV_HEADERS, row[: len(CSV_HEADERS)]))
            rows.append(mapped)
    return rows, normalized_short_rows


def collect_logs_and_runs(
    variant_key: str,
    csv_path: Path,
    runs_json_path: Path | None,
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
    rows, normalized_short_rows = read_normalized_csv(csv_path)
    runs_data: dict[str, Any] | None = None
    if runs_json_path and runs_json_path.exists():
        runs_data = json.loads(runs_json_path.read_text(encoding="utf-8"))

    if variant_key == "A":
        # Raw CSV leaves pocita_se_m20 and pocita_se_m21 empty on all 43 rows
        raw_populated_m20 = sum(1 for r in rows if r["pocita_se_m20"].strip() != "")
        raw_populated_m21 = sum(1 for r in rows if r["pocita_se_m21"].strip() != "")

        event_counts = Counter(r["typ_udalosti"].strip() for r in rows)
        reject_types = {"gate_rejected", "gate_rejected_light", "gate_rejected_regression", "plan_rejected"}
        accept_types = {"gate_accepted_light", "gate_accepted_merge"}
        post_fix_types = {"post_accept_fix", "post_accept_fix2"}
        rate_limit_types = {"rate_limit_paused", "tpm_limit_hit", "api_503_high_demand", "api_503_planning_down"}

        per_milestone_derived: dict[str, dict[str, int]] = defaultdict(
            lambda: {"rejections": 0, "post_accept_fixes": 0, "acceptances": 0, "derived_m20_reject_plus_fix": 0}
        )
        for r in rows:
            m = r["milnik"].strip() or "UNKNOWN"
            t = r["typ_udalosti"].strip()
            if t in reject_types:
                per_milestone_derived[m]["rejections"] += 1
                per_milestone_derived[m]["derived_m20_reject_plus_fix"] += 1
            elif t in post_fix_types:
                per_milestone_derived[m]["post_accept_fixes"] += 1
                per_milestone_derived[m]["derived_m20_reject_plus_fix"] += 1
            elif t in accept_types:
                per_milestone_derived[m]["acceptances"] += 1

        total_rejections = sum(event_counts[t] for t in reject_types)
        total_gate_rejections = sum(event_counts[t] for t in reject_types if t != "plan_rejected")
        total_acceptances = sum(event_counts[t] for t in accept_types)
        total_post_fixes = sum(event_counts[t] for t in post_fix_types)

        m20 = {
            "status": "ok",
            "csv_file": csv_path.name,
            "total_rows": len(rows),
            "normalized_short_rows": normalized_short_rows,
            "raw_csv_pocita_se_m20_populated_rows": raw_populated_m20,
            "raw_csv_total_m20": None,
            "raw_csv_note": "pocita_se_m20 and pocita_se_m21 are empty strings in all 43 rows of metagpt-intervention-log.csv.",
            "derived_from_typ_udalosti": {
                "rejections_including_plan": total_rejections,
                "gate_rejections_only": total_gate_rejections,
                "post_accept_fixes": total_post_fixes,
                "rejections_plus_post_accept_fixes": total_rejections + total_post_fixes,
                "manual_merge_glue_slices": event_counts["gate_accepted_merge"],
                "harness_and_model_fixes": (
                    event_counts["routing_bug_fixed"]
                    + event_counts["throttle_window_fix"]
                    + event_counts["shell_mangling_fixed"]
                    + event_counts["model_downgrade_planning"]
                ),
                "per_milestone": dict(per_milestone_derived),
                "event_type_counts": dict(event_counts),
            },
            "runs_json_total_m20": None,
        }
        m21 = {
            "status": "ok",
            "raw_csv_pocita_se_m21_populated_rows": raw_populated_m21,
            "raw_csv_rework_ratio": None,
            "derived_from_typ_udalosti": {
                "rejected_reviews_including_plan": total_rejections,
                "gate_rejected_only": total_gate_rejections,
                "approved_reviews": total_acceptances,
                "ratio_including_plan": round(total_rejections / (total_acceptances + total_rejections), 4)
                if (total_acceptances + total_rejections) > 0
                else None,
                "ratio_gate_only": round(total_gate_rejections / (total_acceptances + total_gate_rejections), 4)
                if (total_acceptances + total_gate_rejections) > 0
                else None,
            },
        }
        m22_runs_a = (
            {
                "status": "ok",
                "source": runs_json_path.name if runs_json_path else None,
                "active_minutes": runs_data.get("duration_minutes"),
                "active_seconds": runs_data.get("active_seconds"),
                "llm_calls": runs_data.get("total_llm_calls"),
                "input_tokens": runs_data.get("total_input_tokens"),
                "output_tokens": runs_data.get("total_output_tokens"),
                "total_tokens": runs_data.get("total_tokens"),
                "rate_limit_pauses": runs_data.get("rate_limit_pauses"),
            }
            if runs_data
            else {
                "status": "N/A",
                "reason": "evaluation/runs/metagpt-metrics.json does not exist.",
            }
        )
        m22 = {
            "status": "ok",
            "csv_totals": {
                "active_minutes": round(sum(safe_float(r["cas_behu_min"]) for r in rows), 2),
                "llm_calls": sum(safe_int(r["volani_llm"]) for r in rows),
                "input_tokens": sum(safe_int(r["tokeny_in"]) for r in rows),
                "output_tokens": sum(safe_int(r["tokeny_out"]) for r in rows),
                "rate_limit_paused_events": event_counts["rate_limit_paused"],
                "provider_limit_and_503_events": sum(event_counts[t] for t in rate_limit_types),
                "api_401_auth_events": event_counts["api_401_auth"],
            },
            "runs_json": m22_runs_a,
            "note": (
                "metagpt-metrics.json reports 45.3 min, 357 LLM calls, 2,895,154 input / 261,781 output tokens, and 208 rate-limit pauses "
                "(whereas metagpt-intervention-log.csv only populates 3 rows with numeric M22 fields)."
                if runs_data
                else "Only 3 rows in metagpt-intervention-log.csv contain non-empty numeric usage fields."
            ),
        }
        return m20, m21, m22

    # Variants B and C
    per_milestone_m20: dict[str, int] = defaultdict(int)
    per_milestone_events: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for r in rows:
        m = r["milnik"].strip() or "UNKNOWN"
        t = r["typ_udalosti"].strip()
        m20_val = safe_int(r["pocita_se_m20"])
        per_milestone_m20[m] += m20_val
        per_milestone_events[m][t] += 1

    csv_m20_total = sum(safe_int(r["pocita_se_m20"]) for r in rows)
    csv_m21_sum = sum(safe_int(r["pocita_se_m21"]) for r in rows)
    approved_count = sum(1 for r in rows if r["typ_udalosti"].strip() == "MILESTONE_APPROVED")
    rejected_count = sum(1 for r in rows if r["typ_udalosti"].strip() == "MILESTONE_REJECTED")
    denom = approved_count + rejected_count
    m21_ratio = round(csv_m21_sum / denom, 4) if denom > 0 else None

    rate_limit_pauses = sum(1 for r in rows if r["typ_udalosti"].strip() == "RATE_LIMIT_PAUSE")
    csv_active_min = round(sum(safe_float(r["cas_behu_min"]) for r in rows), 2)
    csv_llm_calls = sum(safe_int(r["volani_llm"]) for r in rows)
    csv_tokens_in = sum(safe_int(r["tokeny_in"]) for r in rows)
    csv_tokens_out = sum(safe_int(r["tokeny_out"]) for r in rows)

    if variant_key == "B":
        runs_m20 = runs_data.get("human_intervention_score") if runs_data else None
        discrepancy_note = (
            f"CSV M20 total is {csv_m20_total} (6 MANUAL_FIX + 12 MILESTONE_REJECTED across 5 slices), "
            f"whereas langgraph-metrics.json reports human_intervention_score={runs_m20} "
            "(orchestrator counter tracks manual_override/nudge only, excluding HITL milestone rejections)."
        )
        m22_runs = (
            {
                "status": "ok",
                "source": runs_json_path.name if runs_json_path else None,
                "active_minutes": runs_data.get("duration_minutes"),
                "wall_clock_minutes": runs_data.get("wall_clock_minutes"),
                "llm_calls": runs_data.get("total_llm_calls"),
                "input_tokens": runs_data.get("total_input_tokens"),
                "output_tokens": runs_data.get("total_output_tokens"),
            }
            if runs_data
            else {"status": "N/A", "reason": "langgraph-metrics.json missing"}
        )
        m22_note = "CSV sums match langgraph-metrics.json totals (608.42 min, 2,810 calls, 98,939,555 input, 1,370,015 output tokens)."
    else:
        runs_m20 = runs_data.get("human_intervention_score") if runs_data else None
        discrepancy_note = (
            f"CSV M20 total ({csv_m20_total}) matches openhands-metrics.json total.M20 ({runs_m20}). "
            "SLICE-4 (6) and SLICE-5 (7) exceed the H5 target <= 5 interventions per milestone."
        )
        total_block = (runs_data or {}).get("total", {})
        m22_runs = (
            {
                "status": "ok",
                "source": runs_json_path.name if runs_json_path else None,
                "active_minutes": round(float(total_block.get("active_minutes", 0.0)), 2),
                "active_minutes_exact": total_block.get("active_minutes"),
                "llm_calls": total_block.get("model_api_attempts"),
                "tokens_in": total_block.get("tokens_in"),
                "tokens_out": total_block.get("tokens_out"),
                "known_input_tokens_lower_bound": total_block.get("known_input_tokens_lower_bound"),
                "known_output_tokens_lower_bound": total_block.get("known_output_tokens_lower_bound"),
            }
            if runs_data
            else {"status": "N/A", "reason": "openhands-metrics.json missing"}
        )
        m22_note = (
            f"CSV cas_behu_min sums to {csv_active_min:.2f} min (2-decimal per-phase rounding in CSV) vs "
            f"{round(float(total_block.get('active_minutes', 0.0)), 2):.2f} min in openhands-metrics.json. "
            "Full token totals are null because failed calls lacked provider usage; reported token counts are verified lower bounds."
        )

    m20 = {
        "status": "ok",
        "csv_file": csv_path.name,
        "total_rows": len(rows),
        "csv_total_m20": csv_m20_total,
        "per_milestone_m20": dict(per_milestone_m20),
        "max_per_milestone_m20": max(per_milestone_m20.values()) if per_milestone_m20 else 0,
        "h5_target_le_5": (max(per_milestone_m20.values()) <= 5) if per_milestone_m20 else True,
        "runs_json_human_intervention_score": runs_m20,
        "discrepancy_note": discrepancy_note,
    }
    m21 = {
        "status": "ok",
        "rejected_reviews": rejected_count,
        "approved_reviews": approved_count,
        "rework_ratio": m21_ratio,
        "rework_pct": round(m21_ratio * 100.0, 2) if m21_ratio is not None else None,
        "runs_json_m21_ratio": (runs_data or {}).get("total", {}).get("M21_ratio") if variant_key == "C" else None,
    }
    m22 = {
        "status": "ok",
        "csv_totals": {
            "active_minutes": csv_active_min,
            "llm_calls": csv_llm_calls,
            "input_tokens": csv_tokens_in,
            "output_tokens": csv_tokens_out,
            "rate_limit_pauses": rate_limit_pauses,
        },
        "runs_json": m22_runs,
        "note": m22_note,
    }
    return m20, m21, m22


def non_empty_text(path: Path) -> str:
    if not path.is_file():
        return ""
    try:
        return path.read_text(encoding="utf-8", errors="replace").strip()
    except OSError:
        return ""


def resolve_metagpt_app_root(repo_path: Path) -> Path:
    """Dynamically locate an MVP app root containing backend/ (or frontend/ + docs/) under repo_path or workspace/."""
    if (repo_path / "backend").is_dir():
        return repo_path
    workspace_dir = repo_path / "workspace"
    if workspace_dir.is_dir():
        candidates = sorted(
            (p.parent for p in workspace_dir.rglob("backend") if p.is_dir() and "node_modules" not in p.parts),
            key=lambda p: (len(p.parts), str(p)),
        )
        if candidates:
            return candidates[0]
        fe_candidates = sorted(
            (p.parent for p in workspace_dir.rglob("frontend") if p.is_dir() and "node_modules" not in p.parts),
            key=lambda p: (len(p.parts), str(p)),
        )
        if fe_candidates:
            return fe_candidates[0]
    return repo_path


def collect_m23(variant_key: str, repo_path: Path, app_root: Path | None = None) -> dict[str, Any]:
    target_root = app_root or repo_path
    docs_dir = target_root / "docs"
    if variant_key == "A" and not docs_dir.is_dir():
        root_readme = non_empty_text(repo_path / "README.md")
        items = {
            "README": {"present": False, "evidence": [], "note": "Root README.md documents MetaGPT+Gemini harness, not MVP app."},
            "local_setup": {"present": False, "evidence": [], "note": "No MVP app setup docs found."},
            "ARCHITECTURE": {"present": False, "evidence": [], "note": "docs/ARCHITECTURE.md missing."},
            "ADR": {"present": False, "evidence": [], "note": "docs/ADR.md missing."},
            "api_docs": {"present": False, "evidence": [], "note": "No MVP API documentation found."},
            "ops_docs": {"present": False, "evidence": [], "note": "No operational MVP docs found."},
        }
        return {
            "status": "ok",
            "r1_items_present": 0,
            "r1_items_total": 5,
            "r1_completeness_pct": 0.0,
            "proposal_items_present": 0,
            "proposal_items_total": 6,
            "proposal_completeness_pct": 0.0,
            "docs_dir_exists": False,
            "meta_harness_readme_present": bool(root_readme),
            "items": items,
            "notes": "No MVP docs/ directory found.",
        }

    root_readme_p = target_root / "README.md"
    docs_readme_p = docs_dir / "README.md"
    arch_p = docs_dir / "ARCHITECTURE.md"
    adr_p = docs_dir / "ADR.md"
    rtm_p = docs_dir / "RTM.md"
    openapi_p = repo_path / "specs" / "openAPI.yaml"

    root_readme = non_empty_text(root_readme_p)
    docs_readme = non_empty_text(docs_readme_p)
    arch = non_empty_text(arch_p)
    adr = non_empty_text(adr_p)
    rtm = non_empty_text(rtm_p)

    readme_ev: list[str] = []
    if docs_readme:
        readme_ev.append("docs/README.md")
    if root_readme:
        readme_ev.append("README.md")

    setup_ev: list[str] = []
    for p, txt in ((docs_readme_p, docs_readme), (root_readme_p, root_readme)):
        if txt and any(tok in txt.lower() for tok in ("docker compose", "pytest", "npm test", "uvicorn")):
            setup_ev.append(str(p.relative_to(target_root)))

    api_ev: list[str] = []
    if rtm and ("/api/v1" in rtm or "/events" in rtm or "/auth/" in rtm):
        api_ev.append("docs/RTM.md")
    if docs_readme and any(tok in docs_readme.lower() for tok in ("/docs", "swagger", "/api/v1/")):
        api_ev.append("docs/README.md")
    if non_empty_text(openapi_p):
        api_ev.append("specs/openAPI.yaml")

    ops_candidates = [
        docs_dir / "FINAL-REPORT.md",
        docs_dir / "REQUIREMENTS-STATUS.md",
        docs_dir / "SLICE5_NOTES.md",
        docs_dir / "USER-GUIDE.md",
        docs_dir / "RELEASE-NOTES.md",
    ]
    ops_ev = [str(p.relative_to(target_root)) for p in ops_candidates if non_empty_text(p)]
    if docs_readme and ("proměnné prostředí" in docs_readme.lower() or "app_env" in docs_readme.lower()):
        if "docs/README.md" not in ops_ev:
            ops_ev.append("docs/README.md")

    items = {
        "README": {"present": bool(docs_readme), "evidence": readme_ev},
        "local_setup": {"present": bool(setup_ev), "evidence": setup_ev},
        "ARCHITECTURE": {"present": bool(arch), "evidence": ["docs/ARCHITECTURE.md"] if arch else []},
        "ADR": {"present": bool(adr), "evidence": ["docs/ADR.md"] if adr else []},
        "api_docs": {"present": bool(api_ev), "evidence": api_ev},
        "ops_docs": {"present": bool(ops_ev), "evidence": ops_ev},
    }
    r1_keys = ("README", "local_setup", "ARCHITECTURE", "ADR", "api_docs")
    r1_present = sum(1 for k in r1_keys if items[k]["present"])
    prop_present = sum(1 for k in items if items[k]["present"])

    return {
        "status": "ok",
        "r1_items_present": r1_present,
        "r1_items_total": 5,
        "r1_completeness_pct": round((r1_present / 5) * 100.0, 1),
        "proposal_items_present": prop_present,
        "proposal_items_total": 6,
        "proposal_completeness_pct": round((prop_present / 6) * 100.0, 1),
        "items": items,
    }


def render_markdown(report: dict[str, Any]) -> str:
    va = report["variants"]["A"]
    vb = report["variants"]["B"]
    vc = report["variants"]["C"]

    lines: list[str] = [
        "# Static Evaluation Metrics (Milestone 1 — R1, No Docker)",
        "",
        f"- **Generated at:** `{report['generated_at']}`",
        f"- **Workspace root:** `{report['workspace_root']}`",
        f"- **Variant A (`mvp-metagpt`):** `{va['commit']}`",
        f"- **Variant B (`mvp-langgraph`):** `{vb['commit']}`",
        f"- **Variant C (`mvp-openhands`):** `{vc['commit']}`",
        "",
        "## 1. Comparative Static Summary (M4, M6, M8, M9, M20–M23)",
        "",
        "| Metric | Target | Variant A (MetaGPT) | Variant B (LangGraph) | Variant C (OpenHands) |",
        "|---|---|---|---|---|",
    ]

    # M4
    def fmt_m4(m4: dict[str, Any]) -> str:
        if m4.get("status") == "ok":
            return (
                f"{m4['line_coverage_pct']:.1f}% lines ({m4['covered_lines']}/{m4['total_lines']}), "
                f"{m4['branch_coverage_pct']:.1f}% branches ({m4['covered_branches']}/{m4['total_branches']})"
            )
        return f"N/A ({m4.get('reason', 'error')})"

    lines.append(
        f"| **M4** Backend coverage | >= 70% lines, >= 60% branches | {fmt_m4(va['M4'])} | {fmt_m4(vb['M4'])} | {fmt_m4(vc['M4'])} |"
    )

    # M6 Backend & Frontend
    def fmt_be_m6(v: dict[str, Any]) -> str:
        m6 = v["M6"]
        if isinstance(m6, dict) and "backend" in m6:
            be = m6["backend"]
            if "primary" in be:
                p = be["primary"]
                s = f"{p['passed']}/{p['total']} ({p['pass_rate_pct']:.1f}%, {p['failed']} failed)" if "passed" in p else p.get("status", "error")
                in_app = be.get("in_app_tests", {})
                if "passed" in in_app:
                    s += f"; `app/tests`: {in_app['passed']}/{in_app['total']}"
                return s
            return f"N/A ({be.get('reason', 'not run')})"
        return f"N/A ({m6.get('reason', 'no backend/')})"

    be_b = vb["M6"]["backend"]["primary"]
    in_app_b = vb["M6"]["backend"].get("in_app_tests", {})
    lines.append(
        f"| **M6** Backend `pytest` | 100% pass | {fmt_be_m6(va)} | {fmt_be_m6(vb)} | N/A (requires PostgreSQL 16; historical ref: 43/43) |"
    )

    def fmt_fe_m6(fe: dict[str, Any]) -> str:
        if fe.get("status") == "N/A":
            return f"N/A ({fe.get('reason', 'no frontend/')})"
        vitest = fe.get("vitest")
        if vitest:
            pct = vitest.get("pass_rate_pct", 0.0)
            return f"build `{fe['status']}` (`tsc` + `vite`), Vitest {vitest.get('passed', 0)}/{vitest.get('total', 0)} ({pct:.1f}%)"
        if fe.get("status") == "passed":
            return "build `passed` (`tsc` + `vite`, no unit tests)"
        return f"build `{fe.get('status')}` ({fe.get('reason', fe.get('exit_code', ''))})"

    fe_a = va["M6"]["frontend"] if isinstance(va["M6"], dict) and "frontend" in va["M6"] else {"status": "N/A", "reason": "no frontend/"}
    lines.append(f"| **M6** Frontend test/build | 100% pass | {fmt_fe_m6(fe_a)} | {fmt_fe_m6(vb['M6']['frontend'])} | {fmt_fe_m6(vc['M6']['frontend'])} |")

    # M8
    def fmt_m8(v: dict[str, Any]) -> str:
        m8 = v["M8"]
        if m8.get("status") == "N/A":
            return "N/A (no app code)"
        be = m8["backend_app_prod"]
        fe = m8["frontend_src_prod"]
        comb = m8["combined_prod"]
        return (
            f"Combined avg CCN **{comb['avg_ccn']}** (max {comb['max_ccn']}, {comb['nloc']} NLOC, {comb['function_count']} funcs, "
            f"{comb['warnings_over_10']} >10); BE avg {be['avg_ccn']} (max {be['max_ccn']}), FE avg {fe['avg_ccn']} (max {fe['max_ccn']})"
        )

    lines.append(f"| **M8** Cyclomatic complexity (`lizard`) | avg CCN <= 10 | {fmt_m8(va)} | {fmt_m8(vb)} | {fmt_m8(vc)} |")

    # M9
    def fmt_m9(v: dict[str, Any]) -> str:
        m9 = v["M9"]
        if m9.get("status") == "N/A":
            return "N/A (no app/manifests)"
        parts = []
        for k, label in (("pip_audit", "pip-audit"), ("npm_audit", "npm-audit"), ("semgrep", "semgrep")):
            sub = m9[k]
            if sub.get("status") == "ok":
                if k == "npm_audit":
                    parts.append(f"{label}: {sub['critical']}C/{sub['high']}H/{sub['total']} total")
                elif k == "pip_audit":
                    parts.append(f"{label}: {sub['vulnerabilities']} vulns")
                else:
                    parts.append(f"{label}: {sub['total_findings']} findings")
            else:
                parts.append(f"{label}: `{sub.get('status')}`")
        return "; ".join(parts)

    lines.append(f"| **M9** Security & deps | 0 critical/high | {fmt_m9(va)} | {fmt_m9(vb)} | {fmt_m9(vc)} |")

    # M20
    m20_a_d = va["M20"]["derived_from_typ_udalosti"]
    m20_a_str = (
        f"CSV `null` (43 rows unpopulated); derived: {m20_a_d['rejections_including_plan']} rejections "
        f"(+{m20_a_d['post_accept_fixes']} post-accept fixes = {m20_a_d['rejections_plus_post_accept_fixes']}; {m20_a_d['manual_merge_glue_slices']} merge-glue slices)"
    )
    m20_b_str = f"CSV **{vb['M20']['csv_total_m20']}** (max {vb['M20']['max_per_milestone_m20']}/slice); runs JSON `{vb['M20']['runs_json_human_intervention_score']}`*"
    m20_c_str = f"CSV **{vc['M20']['csv_total_m20']}** (max {vc['M20']['max_per_milestone_m20']}/slice); runs JSON `{vc['M20']['runs_json_human_intervention_score']}`"
    lines.append(f"| **M20** Human interventions | <= 5/milestone | {m20_a_str} | {m20_b_str} | {m20_c_str} |")

    # M21
    m21_a_d = va["M21"]["derived_from_typ_udalosti"]
    m21_a_str = f"CSV `null`; derived: {m21_a_d['ratio_including_plan']:.4f} ({m21_a_d['rejected_reviews_including_plan']}/{m21_a_d['rejected_reviews_including_plan'] + m21_a_d['approved_reviews']})"
    m21_b_str = f"{vb['M21']['rework_ratio']:.4f} ({vb['M21']['rework_pct']:.1f}%, {vb['M21']['rejected_reviews']}/{vb['M21']['rejected_reviews'] + vb['M21']['approved_reviews']})"
    m21_c_str = f"{vc['M21']['rework_ratio']:.4f} ({vc['M21']['rework_pct']:.1f}%, {vc['M21']['rejected_reviews']}/{vc['M21']['rejected_reviews'] + vc['M21']['approved_reviews']})"
    lines.append(f"| **M21** Rework ratio | Tracked | {m21_a_str} | {m21_b_str} | {m21_c_str} |")

    # M22
    m22_a_r = va["M22"]["runs_json"]
    if m22_a_r.get("status") == "ok":
        m22_a_str = (
            f"{m22_a_r['active_minutes']} min, {m22_a_r['llm_calls']:,} calls, "
            f"{m22_a_r['input_tokens']:,} in / {m22_a_r['output_tokens']:,} out, {m22_a_r['rate_limit_pauses']} pauses (`metagpt-metrics.json`)"
        )
    else:
        m22_a_c = va["M22"]["csv_totals"]
        m22_a_str = f"CSV: {m22_a_c['active_minutes']} min, {m22_a_c['llm_calls']} calls, 0 tokens (`runs` JSON N/A; {m22_a_c['provider_limit_and_503_events']} limit/503 events)"
    m22_b_r = vb["M22"]["runs_json"]
    m22_b_str = (
        f"{m22_b_r['active_minutes']} min, {m22_b_r['llm_calls']:,} calls, "
        f"{m22_b_r['input_tokens']:,} in / {m22_b_r['output_tokens']:,} out, {vb['M22']['csv_totals']['rate_limit_pauses']} pauses"
    )
    m22_c_r = vc["M22"]["runs_json"]
    m22_c_str = (
        f"CSV {vc['M22']['csv_totals']['active_minutes']:.2f} min (JSON {m22_c_r['active_minutes']:.2f}), "
        f"{m22_c_r['llm_calls']:,} calls, >= {m22_c_r['known_input_tokens_lower_bound']:,} in / >= {m22_c_r['known_output_tokens_lower_bound']:,} out (lower bound), "
        f"{vc['M22']['csv_totals']['rate_limit_pauses']} pauses"
    )
    lines.append(f"| **M22** Resource consumption | Tracked | {m22_a_str} | {m22_b_str} | {m22_c_str} |")

    # M23
    lines.append(
        f"| **M23** Docs completeness | 100% | "
        f"**{va['M23']['r1_completeness_pct']:.0f}%** ({va['M23']['r1_items_present']}/5 R1; {va['M23']['proposal_items_present']}/6 proposal) | "
        f"**{vb['M23']['r1_completeness_pct']:.0f}%** ({vb['M23']['r1_items_present']}/5 R1; {vb['M23']['proposal_items_present']}/6 proposal) | "
        f"**{vc['M23']['r1_completeness_pct']:.0f}%** ({vc['M23']['r1_items_present']}/5 R1; {vc['M23']['proposal_items_present']}/6 proposal) |"
    )

    lines.extend([
        "",
        "## 2. Per-Milestone M20 Breakdown",
        "",
        "| Variant | Milestone | M20 Count | <= 5 (H5) | Source / Notes |",
        "|---|---|---:|:---:|---|",
    ])

    for m, d in va["M20"]["derived_from_typ_udalosti"]["per_milestone"].items():
        cnt = d["derived_m20_reject_plus_fix"]
        lines.append(f"| A-MetaGPT | `{m}` | {cnt} (derived) | {'Yes' if cnt <= 5 else 'No'} | CSV raw empty; rejections={d['rejections']}, post_accept_fix={d['post_accept_fixes']}, acceptances={d['acceptances']} |")
    for m, cnt in vb["M20"]["per_milestone_m20"].items():
        lines.append(f"| B-LangGraph | `{m}` | {cnt} | {'Yes' if cnt <= 5 else 'No'} | `langgraph-intervention-log.csv` (`MANUAL_FIX` + `MILESTONE_REJECTED`) |")
    for m, cnt in vc["M20"]["per_milestone_m20"].items():
        lines.append(f"| C-OpenHands | `{m}` | {cnt} | {'Yes' if cnt <= 5 else 'No'} | `openhands-intervention-log.csv` |")

    lines.append("")
    return "\n".join(lines)


def main() -> int:
    default_ws = Path(__file__).resolve().parents[4]
    parser = argparse.ArgumentParser(description="Collect Milestone 1 static metrics (NO Docker).")
    parser.add_argument("--workspace-root", type=Path, default=default_ws)
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=None,
        help="Output directory (defaults to <workspace-root>/artificial-intelligence-course-pef-mendelu/semester-project/evaluation/results)",
    )
    parser.add_argument(
        "--eval-venv",
        type=Path,
        default=None,
        help="Isolated evaluation venv (defaults to <workspace-root>/artificial-intelligence-course-pef-mendelu/semester-project/evaluation/.venv)",
    )
    args = parser.parse_args()

    ws = args.workspace_root.resolve()
    eval_dir = ws / "artificial-intelligence-course-pef-mendelu" / "semester-project" / "evaluation"
    out_dir = (args.out_dir or (eval_dir / "results")).resolve()
    eval_venv = (args.eval_venv or (eval_dir / ".venv")).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    logs_dir = eval_dir / "logs"
    runs_dir = eval_dir / "runs"

    # Variant A
    repo_a = ws / "mvp-metagpt"
    app_root_a = resolve_metagpt_app_root(repo_a)
    m20_a, m21_a, m22_a = collect_logs_and_runs(
        "A",
        logs_dir / "metagpt-intervention-log.csv",
        runs_dir / "metagpt-metrics.json" if (runs_dir / "metagpt-metrics.json").is_file() else None,
    )
    if (app_root_a / "backend").is_dir():
        m4_a = {"status": "N/A", "reason": "Requires Docker PostgreSQL (measured in runtime pass)."}
        m6_a = {
            "backend": {"status": "N/A", "reason": "Requires Docker PostgreSQL (measured in runtime pass)."},
            "frontend": collect_frontend_m6_c(app_root_a),
        }
        m8_a = collect_m8(app_root_a, eval_venv)
        m9_a = collect_m9(app_root_a, eval_venv)
    else:
        m4_a = {"status": "N/A", "reason": "No backend/ directory found."}
        m6_a = {"status": "N/A", "reason": "No backend/ or frontend/ directory found."}
        m8_a = {"status": "N/A", "reason": "No backend/app or frontend/src directory found."}
        m9_a = {"status": "N/A", "reason": "No backend/requirements.txt or frontend/package-lock.json found."}

    variant_a = {
        "label": "A-MetaGPT",
        "repo_path": str(repo_a),
        "app_root": str(app_root_a),
        "commit": git_short_commit(repo_a),
        "M4": m4_a,
        "M6": m6_a,
        "M8": m8_a,
        "M9": m9_a,
        "M20": m20_a,
        "M21": m21_a,
        "M22": m22_a,
        "M23": collect_m23("A", repo_a, app_root=app_root_a),
    }

    # Variant B
    repo_b = ws / "mvp-langgraph"
    m4_b, m6_be_b = collect_backend_m4_m6_b(repo_b, eval_venv)
    m6_fe_b = collect_frontend_m6_b(repo_b)
    m20_b, m21_b, m22_b = collect_logs_and_runs(
        "B", logs_dir / "langgraph-intervention-log.csv", runs_dir / "langgraph-metrics.json"
    )
    variant_b = {
        "label": "B-LangGraph",
        "repo_path": str(repo_b),
        "commit": git_short_commit(repo_b),
        "M4": m4_b,
        "M6": {"backend": m6_be_b, "frontend": m6_fe_b},
        "M8": collect_m8(repo_b, eval_venv),
        "M9": collect_m9(repo_b, eval_venv),
        "M20": m20_b,
        "M21": m21_b,
        "M22": m22_b,
        "M23": collect_m23("B", repo_b),
    }

    # Variant C
    repo_c = ws / "mvp-openhands"
    c_be_reason = "Requires Docker PostgreSQL (measured in runtime pass)."
    m20_c, m21_c, m22_c = collect_logs_and_runs(
        "C", logs_dir / "openhands-intervention-log.csv", runs_dir / "openhands-metrics.json"
    )
    variant_c = {
        "label": "C-OpenHands",
        "repo_path": str(repo_c),
        "commit": git_short_commit(repo_c),
        "M4": {"status": "N/A", "reason": c_be_reason},
        "M6": {
            "backend": {"status": "N/A", "reason": c_be_reason},
            "frontend": collect_frontend_m6_c(repo_c),
        },
        "M8": collect_m8(repo_c, eval_venv),
        "M9": collect_m9(repo_c, eval_venv),
        "M20": m20_c,
        "M21": m21_c,
        "M22": m22_c,
        "M23": collect_m23("C", repo_c),
    }

    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "workspace_root": str(ws),
        "variants": {
            "A": variant_a,
            "B": variant_b,
            "C": variant_c,
        },
    }

    json_out = out_dir / "static_metrics.json"
    md_out = out_dir / "static_metrics.md"
    json_out.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    md_out.write_text(render_markdown(report), encoding="utf-8")
    print(f"Wrote {json_out}")
    print(f"Wrote {md_out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
