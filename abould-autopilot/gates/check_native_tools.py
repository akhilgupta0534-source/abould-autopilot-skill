#!/usr/bin/env python3
"""check_native_tools.py - Run available native static/security analyzers for a repo.

Runs only tools installed on the host and emits a structured JSON report:
- Flutter/Dart: flutter analyze (when pubspec.yaml exists)
- TypeScript: npx --no-install tsc --noEmit (when tsconfig.json exists)
- Security: gitleaks (with custom gates/gitleaks.toml), semgrep, osv-scanner (when installed)
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from _common import run_cmd


def main() -> int:
    ap = argparse.ArgumentParser(description="Run available native static & security tools")
    ap.add_argument("--repo", required=True, help="Repository path to scan")
    ap.add_argument("--strict", action="store_true", help="Exit 1 if any executed tool fails")
    ap.add_argument("--with-build", action="store_true", help="Also run production build check (next build / flutter build apk --debug)")
    args = ap.parse_args()

    repo = os.path.abspath(args.repo)
    checks: list[dict] = []
    gitleaks_cfg = os.path.join(HERE, "gitleaks.toml")

    def maybe_run(name: str, binary: str, cmd: list[str], condition: bool = True) -> None:
        if not condition:
            checks.append({"name": name, "status": "skipped", "ok": True, "detail": "not applicable"})
            return
        resolved = shutil.which(binary)
        if not resolved:
            checks.append({"name": name, "status": "missing", "ok": True, "detail": f"{binary} not installed"})
            return
        rc, out = run_cmd([resolved, *cmd[1:]], repo, timeout=180)
        checks.append({
            "name": name,
            "status": "ran",
            "ok": rc == 0,
            "detail": out.strip()[-300:] if rc != 0 else "clean",
        })

    has_flutter = os.path.isfile(os.path.join(repo, "pubspec.yaml"))
    has_ts = os.path.isfile(os.path.join(repo, "tsconfig.json"))
    rules_path = os.path.join(repo, "firestore.rules")

    maybe_run("flutter_analyze", "flutter", ["flutter", "analyze"], has_flutter)
    maybe_run("tsc_no_emit", "npx", ["npx", "--no-install", "tsc", "--noEmit"], has_ts)
    maybe_run("gitleaks", "gitleaks", ["gitleaks", "detect", "--source", repo, "--config", gitleaks_cfg, "--no-banner"])
    maybe_run("semgrep", "semgrep", ["semgrep", "--config", "auto", "--quiet", repo])
    maybe_run("osv_scanner", "osv-scanner", ["osv-scanner", "--recursive", repo])

    if os.path.isfile(rules_path):
        issues: list[str] = []
        try:
            with open(rules_path, encoding="utf-8", errors="ignore") as f:
                rules_text = f.read()
            for m in re.finditer(r"allow\s+(?:read|get|list|delete)(?:\s*,\s*(?:read|get|list|delete|create|update|write))*\s*:[^;]*request\.resource", rules_text):
                line_no = rules_text[: m.start()].count("\n") + 1
                issues.append(f"L{line_no}: request.resource used in read/delete rule")
            for m in re.finditer(r"match\s+/users/\{[^}]+\}\s*\{([^}]*)\}", rules_text, flags=re.S):
                block = m.group(1)
                if re.search(r"allow\s+(?:read\s*,\s*)?write\s*:", block) and not re.search(r"affectedKeys|diff\s*\(", block):
                    line_no = rules_text[: m.start()].count("\n") + 1
                    issues.append(f"L{line_no}: unrestricted write on /users/ (protect plan/role/credits/aiSessionsUsed)")
        except OSError as exc:
            issues.append(f"could not read firestore.rules: {exc}")
        checks.append({
            "name": "firestore_rules_audit",
            "status": "ran",
            "ok": not issues,
            "detail": "; ".join(issues) if issues else "clean",
        })
    else:
        checks.append({"name": "firestore_rules_audit", "status": "skipped", "ok": True, "detail": "no firestore.rules"})

    # Backend wiring audit: fail if backend SDKs are declared but never imported in app source
    def iter_source_text(exts: tuple[str, ...]) -> str:
        parts: list[str] = []
        skip_dirs = {"node_modules", ".git", "build", ".dart_tool", "dist", ".next", "ios", "android", "test", "tests"}
        for root, dirs, files in os.walk(repo):
            dirs[:] = [d for d in dirs if d not in skip_dirs]
            for fn in files:
                if fn.endswith(exts):
                    fpath = os.path.join(root, fn)
                    try:
                        with open(fpath, encoding="utf-8", errors="ignore") as f:
                            parts.append(f.read())
                    except OSError:
                        pass
        return "\n".join(parts)

    wiring_issues: list[str] = []
    if has_flutter:
        with open(os.path.join(repo, "pubspec.yaml"), encoding="utf-8", errors="ignore") as f:
            pubspec = f.read()
        dart_src = iter_source_text((".dart",))
        for pkg in ("firebase_auth", "cloud_firestore", "firebase_storage", "cloud_functions", "supabase_flutter"):
            if re.search(rf"^\s*{pkg}\s*:", pubspec, flags=re.M) and f"package:{pkg}/" not in dart_src:
                wiring_issues.append(f"pubspec.yaml declares '{pkg}' but lib/ never imports package:{pkg}/")
    pkg_json_path = os.path.join(repo, "package.json")
    if os.path.isfile(pkg_json_path):
        try:
            with open(pkg_json_path, encoding="utf-8", errors="ignore") as f:
                pkg_data = json.load(f)
            deps = {**(pkg_data.get("dependencies") or {})}
            ts_src = iter_source_text((".ts", ".tsx", ".js", ".jsx", ".mjs"))
            for pkg in ("@supabase/supabase-js", "@prisma/client", "firebase-admin", "stripe", "razorpay"):
                if pkg in deps and pkg not in ts_src:
                    wiring_issues.append(f"package.json declares '{pkg}' but source never imports it")
        except (OSError, json.JSONDecodeError):
            pass
    checks.append({
        "name": "backend_wiring_audit",
        "status": "ran",
        "ok": not wiring_issues,
        "detail": "; ".join(wiring_issues) if wiring_issues else "clean",
    })

    # Stub / fake-live handler audit
    stub_issues: list[str] = []
    skip_dirs = {"node_modules", ".git", "build", ".dart_tool", "dist", ".next", "ios", "android", "test", "tests"}
    stub_patterns = [
        (r"(?i)apiKey\s*\?[^;\n]{0,120}(received|echo|mock|placeholder)", "stub echo returned when apiKey is set"),
        (r"(?i)(?:TODO|FIXME)\s*[:\-]?\s*(?:wire|implement|replace mock|connect (?:api|firebase|supabase|backend|payment))", "unwired TODO/FIXME in runtime code"),
    ]
    for root, dirs, files in os.walk(repo):
        dirs[:] = [d for d in dirs if d not in skip_dirs]
        for fn in files:
            if not fn.endswith((".dart", ".ts", ".tsx", ".js", ".jsx", ".py")):
                continue
            fpath = os.path.join(root, fn)
            rel = os.path.relpath(fpath, repo)
            try:
                with open(fpath, encoding="utf-8", errors="ignore") as f:
                    text = f.read()
                for pat, label in stub_patterns:
                    m = re.search(pat, text)
                    if m:
                        ln = text[: m.start()].count("\n") + 1
                        stub_issues.append(f"{rel}:{ln} ({label})")
            except OSError:
                pass
    checks.append({
        "name": "stub_handler_audit",
        "status": "ran",
        "ok": not stub_issues,
        "detail": "; ".join(stub_issues[:8]) if stub_issues else "clean",
    })

    # Env & README readiness audit
    doc_issues: list[str] = []
    env_example = os.path.join(repo, ".env.example")
    readme = os.path.join(repo, "README.md")
    all_runtime = iter_source_text((".dart", ".ts", ".tsx", ".js", ".jsx", ".py"))
    uses_env = bool(re.search(r"process\.env\.[A-Z_]{3,}|os\.environ|String\.fromEnvironment", all_runtime))
    if uses_env and not os.path.isfile(env_example):
        doc_issues.append("runtime code reads env vars but .env.example is missing")
    if not os.path.isfile(readme):
        doc_issues.append("README.md is missing (include setup, env, run, and test commands)")
    checks.append({
        "name": "env_and_readme_audit",
        "status": "ran",
        "ok": not doc_issues,
        "detail": "; ".join(doc_issues) if doc_issues else "clean",
    })

    # Offline UI & connectivity readiness audit
    offline_issues: list[str] = []
    uses_network = bool(
        re.search(
            r"firebase_auth|cloud_firestore|firebase_storage|cloud_functions|@supabase/supabase-js|fetch\(|axios|dio|http\.get|http\.post",
            all_runtime,
        )
    )
    if uses_network:
        has_offline_detection = bool(
            re.search(
                r"(?i)connectivity|navigator\.onLine|SocketException|network_error|isOffline|offlineMode|onoffline",
                all_runtime,
            )
        )
        has_offline_message = bool(
            re.search(
                r"(?i)you['’]?re offline|no internet|check your connection|offline mode|currently offline|lost connection",
                all_runtime,
            )
        )
        has_retry = bool(re.search(r"(?i)\bretry\b|try again", all_runtime))
        if not has_offline_detection:
            offline_issues.append("missing offline/connectivity detection (connectivity_plus, navigator.onLine, SocketException, etc.)")
        if not has_offline_message:
            offline_issues.append("missing user-facing offline illustration/message (e.g., \"You're offline. Check your connection and try again.\")")
        if not has_retry:
            offline_issues.append("missing Retry / Try Again recovery action for offline/error states")
        checks.append({
            "name": "offline_readiness_audit",
            "status": "ran",
            "ok": not offline_issues,
            "detail": "; ".join(offline_issues) if offline_issues else "clean",
        })
    else:
        checks.append({"name": "offline_readiness_audit", "status": "skipped", "ok": True, "detail": "no network/backend usage detected"})

    # Empty / no-data state UI audit
    has_list_ui = bool(re.search(r"ListView|GridView|\.map\(|FlatList|SectionList|data\.length|items\.length", all_runtime))
    if has_list_ui:
        has_empty_check = bool(re.search(r"\.isEmpty\b|\.length\s*===\s*0\b|\.length\s*==\s*0\b|!\w+\.length\b", all_runtime))
        has_empty_message = bool(
            re.search(
                r"(?i)no (?:items|data|results|records|tasks|missions|orders|entries|matches|notes)\b|nothing here|empty state|not found",
                all_runtime,
            )
        )
        empty_issues: list[str] = []
        if not has_empty_check:
            empty_issues.append("no empty-data check (.isEmpty / .length === 0) found for list/data views")
        if not has_empty_message:
            empty_issues.append("missing user-facing empty/no-data illustration and message (e.g., \"No items yet\" / \"No results found\")")
        checks.append({
            "name": "empty_state_audit",
            "status": "ran",
            "ok": not empty_issues,
            "detail": "; ".join(empty_issues) if empty_issues else "clean",
        })
    else:
        checks.append({"name": "empty_state_audit", "status": "skipped", "ok": True, "detail": "no list/data views detected"})

    # Slow-network timeout audit
    if uses_network:
        has_timeout = bool(
            re.search(
                r"(?i)\btimeout\b|AbortController|AbortSignal|connectTimeout|receiveTimeout|sendTimeout",
                all_runtime,
            )
        )
        checks.append({
            "name": "slow_network_audit",
            "status": "ran",
            "ok": has_timeout,
            "detail": "clean" if has_timeout else "network calls detected without explicit request timeout (timeout / AbortController / connectTimeout)",
        })
    else:
        checks.append({"name": "slow_network_audit", "status": "skipped", "ok": True, "detail": "no network/backend usage detected"})

    # Supabase / Postgres RLS audit
    rls_issues: list[str] = []
    sql_files: list[str] = []
    for root, dirs, files in os.walk(repo):
        dirs[:] = [d for d in dirs if d not in skip_dirs]
        for fn in files:
            if fn.endswith(".sql"):
                sql_files.append(os.path.join(root, fn))
    if sql_files:
        for sp in sql_files:
            rel = os.path.relpath(sp, repo)
            try:
                with open(sp, encoding="utf-8", errors="ignore") as f:
                    sql_text = f.read()
                if re.search(r"(?i)create\s+table\b", sql_text) and not re.search(r"(?i)enable\s+row\s+level\s+security", sql_text):
                    rls_issues.append(f"{rel}: CREATE TABLE found without ENABLE ROW LEVEL SECURITY")
                for m in re.finditer(r"(?i)create\s+policy\b[^;]*using\s*\(\s*true\s*\)", sql_text):
                    ln = sql_text[: m.start()].count("\n") + 1
                    rls_issues.append(f"{rel}:{ln}: overly permissive RLS policy USING (true)")
            except OSError:
                pass
        checks.append({
            "name": "supabase_rls_audit",
            "status": "ran",
            "ok": not rls_issues,
            "detail": "; ".join(rls_issues[:8]) if rls_issues else "clean",
        })
    else:
        checks.append({"name": "supabase_rls_audit", "status": "skipped", "ok": True, "detail": "no .sql files"})

    # Git repository check
    has_git = os.path.exists(os.path.join(repo, ".git"))
    checks.append({
        "name": "git_repo_audit",
        "status": "ran",
        "ok": has_git,
        "detail": "clean" if has_git else "missing .git repository (run git init and commit cleanly)",
    })
    if has_git and shutil.which("git"):
        rc_git, out_git = run_cmd([shutil.which("git") or "git", "status", "--porcelain"], repo, timeout=30)
        dirty_lines = [ln for ln in out_git.splitlines() if ln.strip()]
        checks.append({
            "name": "clean_git_tree_audit",
            "status": "ran",
            "ok": rc_git == 0 and not dirty_lines,
            "detail": f"{len(dirty_lines)} uncommitted/untracked file(s)" if dirty_lines else "clean",
        })
    else:
        checks.append({"name": "clean_git_tree_audit", "status": "skipped", "ok": True, "detail": "no .git repository"})

    # Hardcoded billing/expiry date audit
    date_issues: list[str] = []
    date_pat = re.compile(
        r"""(?:nextBillingDate|billingDate|expiresAt|expiryDate|renewalDate)\s*[:=]\s*['"](?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+20\d{2}|20\d{2}-\d{2}-\d{2})['"]""",
        flags=re.I,
    )
    for root, dirs, files in os.walk(repo):
        dirs[:] = [d for d in dirs if d not in skip_dirs]
        for fn in files:
            if not fn.endswith((".dart", ".ts", ".tsx", ".js", ".jsx", ".py")):
                continue
            fpath = os.path.join(root, fn)
            rel = os.path.relpath(fpath, repo)
            try:
                with open(fpath, encoding="utf-8", errors="ignore") as f:
                    text = f.read()
                m = date_pat.search(text)
                if m:
                    ln = text[: m.start()].count("\n") + 1
                    date_issues.append(f"{rel}:{ln} ({m.group(0)})")
            except OSError:
                pass
    checks.append({
        "name": "hardcoded_billing_date_audit",
        "status": "ran",
        "ok": not date_issues,
        "detail": "; ".join(date_issues[:8]) if date_issues else "clean",
    })

    # Mobile placeholder app ID / bundle ID audit
    app_id_issues: list[str] = []
    id_files = [
        "android/app/build.gradle",
        "android/app/build.gradle.kts",
        "ios/Runner.xcodeproj/project.pbxproj",
        "app.json",
    ]
    checked_id = False
    for rel in id_files:
        p = os.path.join(repo, rel)
        if not os.path.isfile(p):
            continue
        checked_id = True
        try:
            with open(p, encoding="utf-8", errors="ignore") as f:
                txt = f.read()
            m = re.search(r"com\.example\.[A-Za-z0-9_.-]+", txt)
            if m:
                app_id_issues.append(f"{rel}: placeholder app ID '{m.group(0)}' (replace with real reverse-domain ID)")
        except OSError:
            pass
    if checked_id:
        checks.append({
            "name": "mobile_app_id_audit",
            "status": "ran",
            "ok": not app_id_issues,
            "detail": "; ".join(app_id_issues) if app_id_issues else "clean",
        })
    else:
        checks.append({"name": "mobile_app_id_audit", "status": "skipped", "ok": True, "detail": "no mobile app config files"})

    # Global error boundary / crash recovery audit
    has_ui = has_flutter or bool(re.search(r"react|next|flutter", all_runtime, flags=re.I))
    if has_ui:
        has_boundary = bool(
            re.search(
                r"FlutterError\.onError|ErrorWidget\.builder|PlatformDispatcher\.instance\.onError|componentDidCatch|ErrorBoundary|error\.tsx|global-error\.tsx",
                all_runtime,
            )
        )
        if not has_boundary:
            for root, dirs, files in os.walk(repo):
                dirs[:] = [d for d in dirs if d not in skip_dirs]
                if any(fn in ("error.tsx", "error.jsx", "global-error.tsx", "global-error.jsx") for fn in files):
                    has_boundary = True
                    break
        checks.append({
            "name": "error_boundary_audit",
            "status": "ran",
            "ok": has_boundary,
            "detail": "clean" if has_boundary else "missing global error boundary (FlutterError.onError / ErrorWidget.builder / error.tsx / ErrorBoundary)",
        })
    else:
        checks.append({"name": "error_boundary_audit", "status": "skipped", "ok": True, "detail": "no UI app detected"})

    # Motion & animation craft audit (include CSS files for web animations)
    if has_ui:
        css_text = iter_source_text((".css", ".scss"))
        ui_all = all_runtime + "\n" + css_text
        has_motion = bool(
            re.search(
                r"@keyframes\b|animation\s*:|transition\s*:|\banimate-(?:fade|slide|pulse|bounce|spin|in|out|shimmer)|framer-motion|Animated(?:Container|Opacity|Switcher|Slide|Scale|Positioned|Builder)|AnimationController|TweenAnimationBuilder|LayoutAnimation",
                ui_all,
            )
        )
        has_reduced_motion = bool(
            re.search(
                r"prefers-reduced-motion|disableAnimations|isReduceMotionEnabled|MotionConfig|motion-reduce",
                ui_all,
            )
        )
        motion_issues: list[str] = []
        if not has_motion:
            motion_issues.append("missing UI animations/transitions (implement 120-180ms micro, 220-300ms modal/drawer, 250-350ms entrance animations per references/design-craft.md)")
        if not has_reduced_motion:
            motion_issues.append("missing reduced-motion guard (prefers-reduced-motion / MediaQuery.disableAnimations / isReduceMotionEnabled)")
        checks.append({
            "name": "motion_animation_audit",
            "status": "ran",
            "ok": not motion_issues,
            "detail": "; ".join(motion_issues) if motion_issues else "clean",
        })
    else:
        checks.append({"name": "motion_animation_audit", "status": "skipped", "ok": True, "detail": "no UI app detected"})

    # Optional real production build check (--with-build)
    if args.with_build:
        if has_flutter:
            maybe_run("flutter_build", "flutter", ["flutter", "build", "apk", "--debug"], True)
        elif os.path.isfile(pkg_json_path):
            maybe_run("web_build", "npm", ["npm", "run", "build"], True)

    failed = [c for c in checks if not c["ok"]]
    payload = {
        "repo": repo,
        "pass": not failed,
        "ran_count": sum(1 for c in checks if c["status"] == "ran"),
        "checks": checks,
    }
    print(json.dumps(payload, indent=2))
    return 1 if (args.strict and failed) else 0


if __name__ == "__main__":
    sys.exit(main())
