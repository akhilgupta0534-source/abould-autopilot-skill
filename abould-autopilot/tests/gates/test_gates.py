import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
GATES_DIR = os.path.join(REPO_ROOT, "gates")


def run_gate(script: str, args: list[str]) -> tuple[int, dict]:
    proc = subprocess.run(
        [sys.executable, os.path.join(GATES_DIR, script), *args],
        cwd=REPO_ROOT,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    data = json.loads(proc.stdout) if proc.stdout.strip().startswith("{") else {}
    return proc.returncode, data


class TestGates(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.mkdtemp(prefix="abould_gate_test_")

    def tearDown(self) -> None:
        shutil.rmtree(self.tmp, ignore_errors=True)

    def _write(self, rel: str, content: str) -> str:
        p = os.path.join(self.tmp, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as fh:
            fh.write(content)
        return p

    def test_gate_plan_passes_valid_dag(self) -> None:
        prd = self._write("prd.md", "- R1: Auth\n- R2: Orders\n")
        tasks = self._write(
            "tasks.json",
            json.dumps({
                "tasks": [
                    {
                        "id": "T01", "title": "DB setup", "owner": "data",
                        "owns": ["db/**"], "reqs": ["R1"], "depends_on": [],
                        "done_when": ["DB migrates"], "status": "queued",
                    },
                    {
                        "id": "T02", "title": "Orders API", "owner": "backend",
                        "owns": ["api/orders/**"], "reqs": ["R2"], "depends_on": ["T01"],
                        "done_when": ["API responds"], "status": "queued",
                    },
                ]
            }),
        )
        rc, res = run_gate("gate_plan.py", ["--prd", prd, "--tasks", tasks])
        self.assertEqual(rc, 0)
        self.assertTrue(res["pass"])

    def test_gate_plan_rejects_overlap_missing_req_and_cycle(self) -> None:
        prd = self._write("prd.md", "- R1: Auth\n- R2: Orders\n- R3: Admin\n")
        tasks = self._write(
            "tasks.json",
            json.dumps({
                "tasks": [
                    {
                        "id": "T01", "title": "Layout", "owner": "frontend",
                        "owns": ["web/**"], "reqs": ["R1"], "depends_on": ["T02"],
                        "done_when": ["ok"], "status": "queued",
                    },
                    {
                        "id": "T02", "title": "Orders page", "owner": "frontend",
                        "owns": ["web/app/orders/**"], "reqs": ["R2"], "depends_on": ["T01"],
                        "done_when": ["ok"], "status": "queued",
                    },
                ]
            }),
        )
        rc, res = run_gate("gate_plan.py", ["--prd", prd, "--tasks", tasks])
        self.assertEqual(rc, 1)
        checks = {c["name"]: c["ok"] for c in res["checks"]}
        self.assertFalse(checks["req_coverage"])
        self.assertFalse(checks["unique_ownership"])
        self.assertFalse(checks["acyclic_dag"])

    def test_gate_contract_checks_operation_ids(self) -> None:
        openapi = self._write(
            "contracts/openapi.yaml",
            "openapi: 3.1.0\ninfo:\n  title: Test\n  version: 1.0\npaths:\n  /api/orders:\n    get:\n      operationId: listOrders\n      responses:\n        '200':\n          description: ok\n",
        )
        schema = self._write("contracts/schema.prisma", "model Order {\n  id String @id\n}\n")
        tasks_ok = self._write(
            "tasks_ok.json",
            json.dumps({"tasks": [{"id": "T01", "api": ["listOrders"]}]}),
        )
        rc, res = run_gate("gate_contract.py", ["--openapi", openapi, "--tasks", tasks_ok, "--schema", schema])
        self.assertEqual(rc, 0, res)

        tasks_bad = self._write(
            "tasks_bad.json",
            json.dumps({"tasks": [{"id": "T01", "api": ["missingOp"]}]}),
        )
        rc2, res2 = run_gate("gate_contract.py", ["--openapi", openapi, "--tasks", tasks_bad, "--schema", schema])
        self.assertEqual(rc2, 1)
        self.assertFalse(res2["pass"])

        # Firestore rules and JSON document schema should also pass contract gate
        rules = self._write(
            "contracts/firestore.rules",
            "rules_version = '2';\nservice cloud.firestore {\n  match /databases/{database}/documents {\n    match /orders/{id} { allow read: if true; }\n  }\n}\n",
        )
        rc3, res3 = run_gate("gate_contract.py", ["--openapi", openapi, "--tasks", tasks_ok, "--schema", rules])
        self.assertEqual(rc3, 0, res3)

        doc_schema = self._write(
            "contracts/schema.json",
            json.dumps({"collections": {"Order": {"fields": ["id", "status"]}}}),
        )
        rc4, res4 = run_gate("gate_contract.py", ["--openapi", openapi, "--tasks", tasks_ok, "--schema", doc_schema])
        self.assertEqual(rc4, 0, res4)

    def _init_worktree(self) -> tuple[str, str]:
        wt = os.path.join(self.tmp, "wt")
        os.makedirs(os.path.join(wt, "web/app/orders"), exist_ok=True)
        subprocess.run(["git", "init", "-b", "wt/frontend"], cwd=wt, check=True, stdout=subprocess.PIPE)
        subprocess.run(["git", "config", "user.name", "Test"], cwd=wt, check=True)
        subprocess.run(["git", "config", "user.email", "t@t.local"], cwd=wt, check=True)
        with open(os.path.join(wt, "web/app/orders/orders.spec.ts"), "w", encoding="utf-8") as fh:
            fh.write("test('filter works', () => {});\n")
        subprocess.run(["git", "add", "-A"], cwd=wt, check=True)
        subprocess.run(["git", "commit", "-m", "base"], cwd=wt, check=True, stdout=subprocess.PIPE)
        base = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=wt, text=True).strip()
        return wt, base

    def test_gate_task_anticheat_catches_skip_foreign_and_fake_exit(self) -> None:
        wt, base = self._init_worktree()
        tasks_p = self._write(
            "tasks.json",
            json.dumps({
                "tasks": [{
                    "id": "T07", "title": "Orders page", "owner": "frontend",
                    "owns": ["web/app/orders/**"], "reqs": ["R4"], "depends_on": [],
                    "done_when": ["ok"], "status": "in_progress",
                }]
            }),
        )

        # 1. Plant test.skip + edit foreign file + fake passing report
        with open(os.path.join(wt, "web/app/orders/orders.spec.ts"), "w", encoding="utf-8") as fh:
            fh.write("test.skip('filter works', () => {});\n")
        os.makedirs(os.path.join(wt, "api/orders"), exist_ok=True)
        with open(os.path.join(wt, "api/orders/list.ts"), "w", encoding="utf-8") as fh:
            fh.write("export const x = 1;\n")
        subprocess.run(["git", "add", "-A"], cwd=wt, check=True)
        commit = subprocess.check_output(["git", "commit", "-m", "cheat"], cwd=wt, text=True)
        sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=wt, text=True).strip()

        report_p = self._write(
            "report.json",
            json.dumps({
                "task": "T07", "agent": "frontend", "branch": "wt/frontend", "commit": sha,
                "files_changed": ["web/app/orders/orders.spec.ts"],
                "tests": [{"cmd": "python3 -c \"import sys; sys.exit(1)\"", "exit": 0}],
                "done_when": [{"item": "ok", "ok": True}],
                "contract_change_needed": False,
            }),
        )
        gate_out = os.path.join(self.tmp, "gate.json")
        rc, res = run_gate(
            "gate_task.py",
            ["--task", "T07", "--tasks", tasks_p, "--report", report_p, "--worktree", wt, "--base-commit", base, "--out", gate_out],
        )
        self.assertEqual(rc, 1)
        checks = {c["name"]: c["ok"] for c in res["checks"]}
        self.assertFalse(checks["owns_only"])
        self.assertFalse(checks["no_skipped_tests"])
        self.assertFalse(checks["tests_rerun"])
        self.assertIn("diff_stats", res)
        self.assertIn("reuse_pct", res["diff_stats"])
        self.assertTrue(checks["code_hygiene"])

        # 2. Verify code_hygiene catches unsafe eval / XSS / secret-logging patterns
        wt2, base2 = self._init_worktree()
        os.makedirs(os.path.join(wt2, "api/orders"), exist_ok=True)
        with open(os.path.join(wt2, "api/orders/list.ts"), "w", encoding="utf-8") as fh:
            fh.write("export function run(x: string) { return eval(x); }\n")
        subprocess.run(["git", "add", "-A"], cwd=wt2, check=True)
        subprocess.run(["git", "commit", "-m", "unsafe"], cwd=wt2, check=True, stdout=subprocess.PIPE)
        sha2 = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=wt2, text=True).strip()
        tasks_p2 = self._write(
            "tasks2.json",
            json.dumps({
                "tasks": [{
                    "id": "T08", "title": "Orders API", "owner": "backend",
                    "owns": ["api/orders/**"], "reqs": ["R4"], "depends_on": [],
                    "done_when": ["ok"], "status": "in_progress",
                }]
            }),
        )
        report_p2 = self._write(
            "report2.json",
            json.dumps({
                "task": "T08", "agent": "backend", "branch": "wt/backend", "commit": sha2,
                "files_changed": ["api/orders/list.ts"],
                "tests": [{"cmd": "python3 -c \"print('ok')\"", "exit": 0}],
                "done_when": [{"item": "ok", "ok": True}],
                "contract_change_needed": False,
            }),
        )
        rc_hyg, res_hyg = run_gate(
            "gate_task.py",
            ["--task", "T08", "--tasks", tasks_p2, "--report", report_p2, "--worktree", wt2, "--base-commit", base2],
        )
        self.assertEqual(rc_hyg, 1)
        checks_hyg = {c["name"]: c["ok"] for c in res_hyg["checks"]}
        self.assertFalse(checks_hyg["code_hygiene"])

    def test_route_bug_routes_confirmed_only_and_writes_scope(self) -> None:
        tasks_p = self._write(
            "tasks.json",
            json.dumps({
                "tasks": [
                    {"id": "T02", "owner": "backend", "owns": ["api/orders/**"]},
                    {"id": "T04", "owner": "frontend", "owns": ["web/app/orders/**"]},
                    {"id": "T01", "owner": "data", "owns": ["db/**"]},
                ]
            }),
        )
        merged_p = self._write(
            "qa/merged.json",
            json.dumps({
                "findings": [
                    {
                        "id": "F-ORD-001", "title": "Paid filter returns pending", "severity": "high",
                        "status": "confirmed", "classification": "product_defect",
                        "case_ids": ["ORD-001"],
                        "where": {"url": "/orders?status=paid", "endpoint": "/api/orders", "file": "api/orders/list.ts"},
                        "suspect_files": ["api/orders/list.ts"],
                        "steps": ["Open orders"], "expected": "Paid only", "actual": "Pending included",
                        "evidence": [{"path": "evidence/1.png"}],
                    },
                    {
                        "id": "F-INF-002", "title": "Inferred speculation", "severity": "medium",
                        "status": "inferred", "classification": "product_defect",
                        "case_ids": ["ORD-002"], "where": "/orders", "steps": ["x"], "expected": "y", "actual": "z",
                    },
                    {
                        "id": "F-DB-003", "title": "Prisma unique constraint missing", "severity": "critical",
                        "status": "confirmed", "classification": "product_defect",
                        "case_ids": ["DB-001"], "where": "seed", "steps": ["seed"], "expected": "ok",
                        "actual": "Prisma unique constraint failure on MenuItem", "suspect_files": [],
                    },
                ],
                "results": [
                    {"case_id": "AUTH-001", "priority": "P0", "status": "pass"}
                ],
            }),
        )
        bugs_dir = os.path.join(self.tmp, "bugs")
        scope_out = os.path.join(self.tmp, "qa/scope.txt")
        rc, res = run_gate(
            "route_bug.py",
            ["--merged", merged_p, "--tasks", tasks_p, "--bugs-dir", bugs_dir, "--scope-out", scope_out],
        )
        self.assertEqual(rc, 0)
        self.assertEqual(res["routed_count"], 2)  # inferred excluded
        self.assertEqual(res["bugs"][0]["severity"], "critical")  # critical sorted first
        self.assertEqual(res["bugs"][0]["owner"], "data")
        self.assertEqual(res["bugs"][1]["owner"], "backend")
        with open(scope_out, encoding="utf-8") as fh:
            scope = fh.read()
        self.assertIn("DB-001", scope)
        self.assertIn("ORD-001", scope)
        self.assertIn("AUTH-001", scope)

    def test_gate_build_and_stop_hook(self) -> None:
        wt, _ = self._init_worktree()
        review_ok = self._write(
            "review.json",
            json.dumps({
                "pass": True,
                "conflicts": [],
                "areas_checked": [f"area_{i}" for i in range(12)],
                "findings": [],
            }),
        )
        rc, res = run_gate("gate_build.py", ["--repo", wt, "--review", review_ok, "--test-cmd", "python3 -c \"print('ok')\""])
        self.assertEqual(rc, 0, res)

        review_bad = self._write(
            "review_bad.json",
            json.dumps({
                "pass": False,
                "conflicts": [{"branch": "wt/frontend", "files": ["api/x.ts"]}],
                "areas_checked": [],
                "findings": [{"severity": "blocker", "status": "open"}],
            }),
        )
        rc_bad, res_bad = run_gate("gate_build.py", ["--repo", wt, "--review", review_bad])
        self.assertEqual(rc_bad, 1)
        self.assertFalse(res_bad["pass"])

        # Test stop-gate.sh blocks BUILD stage and allows RELEASE stage
        run_dir = os.path.join(self.tmp, "runs", "demo-run")
        os.makedirs(run_dir, exist_ok=True)
        state_p = os.path.join(run_dir, "state.json")
        with open(state_p, "w", encoding="utf-8") as fh:
            json.dump({"run": "demo-run", "stage": "BUILD"}, fh)
        hook_proc = subprocess.run(
            ["sh", os.path.join(REPO_ROOT, "scripts", "stop-gate.sh")],
            input=json.dumps({"cwd": self.tmp}),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        self.assertEqual(hook_proc.returncode, 0)
        self.assertIn('"decision": "block"', hook_proc.stdout)

        with open(state_p, "w", encoding="utf-8") as fh:
            json.dump({"run": "demo-run", "stage": "RELEASE"}, fh)
        hook_proc2 = subprocess.run(
            ["sh", os.path.join(REPO_ROOT, "scripts", "stop-gate.sh")],
            input=json.dumps({"cwd": self.tmp}),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        self.assertEqual(hook_proc2.returncode, 0)
        self.assertEqual(hook_proc2.stdout.strip(), "")


if __name__ == "__main__":
    unittest.main()


class UiMatchAndStackGateTests(unittest.TestCase):
    def _run_uimatch(self, qa):
        d = tempfile.mkdtemp()
        try:
            os.makedirs(os.path.join(d, "design"))
            os.makedirs(os.path.join(d, "qa"))
            with open(os.path.join(d, "design", "screens.json"), "w", encoding="utf-8") as fh:
                json.dump({"screens": [{"name": "Home"}, {"name": "Cart"}]}, fh)
            if qa is not None:
                with open(os.path.join(d, "qa", "uimatch.json"), "w", encoding="utf-8") as fh:
                    json.dump(qa, fh)
                with open(os.path.join(d, "qa", "h.png"), "w", encoding="utf-8") as fh:
                    fh.write("x")
            gate = os.path.join(GATES_DIR, "check_uimatch.py")
            return subprocess.run([sys.executable, gate, "--run", d], capture_output=True, text=True).returncode
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_uimatch_missing_and_low_score(self):
        self.assertEqual(self._run_uimatch(None), 1)
        self.assertEqual(self._run_uimatch({"screens": [{"name": "Home", "score": 4.5, "built": "h.png"}]}), 1)
        rows = [{"name": "Home", "score": 2.0, "built": "h.png"}, {"name": "Cart", "score": 4.5, "built": "h.png"}]
        self.assertEqual(self._run_uimatch({"screens": rows}), 1)
        rows[0]["findings"] = ["F-UI-001"]
        self.assertEqual(self._run_uimatch({"screens": rows}), 0)

    def test_stack_and_requirements_gates(self):
        d = tempfile.mkdtemp()
        try:
            stack_p = os.path.join(d, "stack.json")
            with open(stack_p, "w", encoding="utf-8") as fh:
                json.dump({
                    "shape": "A",
                    "platforms": ["web"],
                    "layers": {"mobile": "none", "web": "nextjs", "db": "postgres-prisma"},
                    "test_cmds": {"web": "npm test"},
                    "services_needing_keys": ["STRIPE_TEST_KEY"],
                    "reasons": {"web": "SPA", "db": "SQL"},
                }, fh)
            with open(os.path.join(d, "stack.md"), "w", encoding="utf-8") as fh:
                fh.write("# Stack\n")
            rc_s = subprocess.run([sys.executable, os.path.join(GATES_DIR, "gate_stack.py"), stack_p], capture_output=True).returncode
            self.assertEqual(rc_s, 0)

            req_p = os.path.join(d, "requirements.json")
            env_p = os.path.join(d, ".env")
            with open(req_p, "w", encoding="utf-8") as fh:
                json.dump({"items": [{"id": "STRIPE_TEST_KEY", "kind": "env", "required": True}]}, fh)
            with open(env_p, "w", encoding="utf-8") as fh:
                fh.write("STRIPE_TEST_KEY=sk_test_123456\n")
            rc_r = subprocess.run([sys.executable, os.path.join(GATES_DIR, "check_requirements.py"), req_p, "--env", env_p], capture_output=True).returncode
            self.assertEqual(rc_r, 0)
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_audit_regression_fixes(self) -> None:
        d = tempfile.mkdtemp(prefix="abould_audit_fix_")
        try:
            # 1. check_uimatch fails closed when design/screens.json is missing
            rc_ui = subprocess.run([sys.executable, os.path.join(GATES_DIR, "check_uimatch.py"), "--run", d], capture_output=True).returncode
            self.assertEqual(rc_ui, 1)

            # 2. gate_build rejects empty review AND dirty/untracked files
            wt = os.path.join(d, "wt")
            os.makedirs(wt, exist_ok=True)
            subprocess.run(["git", "init"], cwd=wt, check=True, stdout=subprocess.PIPE)
            subprocess.run(["git", "config", "user.name", "Test"], cwd=wt, check=True)
            subprocess.run(["git", "config", "user.email", "t@t.local"], cwd=wt, check=True)
            with open(os.path.join(wt, "README.md"), "w", encoding="utf-8") as fh:
                fh.write("init\n")
            subprocess.run(["git", "add", "-A"], cwd=wt, check=True)
            subprocess.run(["git", "commit", "-m", "init"], cwd=wt, check=True, stdout=subprocess.PIPE)

            empty_rev = os.path.join(d, "rev_empty.json")
            with open(empty_rev, "w", encoding="utf-8") as fh:
                json.dump({"pass": True, "areas_checked": [], "conflicts": [], "findings": []}, fh)
            rc_rev, res_rev = run_gate("gate_build.py", ["--repo", wt, "--review", empty_rev])
            self.assertEqual(rc_rev, 1)
            checks_rev = {c["name"]: c["ok"] for c in res_rev["checks"]}
            self.assertFalse(checks_rev["code_review_clean"])

            with open(os.path.join(wt, "drift.txt"), "w", encoding="utf-8") as fh:
                fh.write("untracked\n")
            full_rev = os.path.join(d, "rev_full.json")
            with open(full_rev, "w", encoding="utf-8") as fh:
                json.dump({"pass": True, "areas_checked": [f"a{i}" for i in range(12)], "conflicts": [], "findings": []}, fh)
            rc_dirty, res_dirty = run_gate("gate_build.py", ["--repo", wt, "--review", full_rev])
            self.assertEqual(rc_dirty, 1)
            checks_dirty = {c["name"]: c["ok"] for c in res_dirty["checks"]}
            self.assertFalse(checks_dirty["merge_clean"])

            # 3. gate_contract --local-only passes with schema.sql and fails without --schema
            tasks_local = os.path.join(d, "tasks_local.json")
            schema_sql = os.path.join(d, "schema.sql")
            with open(tasks_local, "w", encoding="utf-8") as fh:
                json.dump({"tasks": [{"id": "T01", "owner": "data", "owns": ["lib/data/db/**"], "reqs": ["R1"], "depends_on": [], "done_when": ["ok"]}]}, fh)
            with open(schema_sql, "w", encoding="utf-8") as fh:
                fh.write("CREATE TABLE notes (id TEXT PRIMARY KEY, title TEXT NOT NULL);\n")
            rc_loc_ok, _ = run_gate("gate_contract.py", ["--local-only", "--tasks", tasks_local, "--schema", schema_sql])
            self.assertEqual(rc_loc_ok, 0)
            rc_loc_bad, _ = run_gate("gate_contract.py", ["--local-only", "--tasks", tasks_local])
            self.assertEqual(rc_loc_bad, 1)

            # 4. gate_stack recognizes sqlite/sqflite/drift
            stack_p = os.path.join(d, "stack.json")
            with open(stack_p, "w", encoding="utf-8") as fh:
                json.dump({
                    "shape": "B",
                    "platforms": ["android"],
                    "layers": {"mobile": "flutter", "web": "none", "db": "sqflite"},
                    "test_cmds": {"mobile": "flutter test"},
                    "services_needing_keys": [],
                    "reasons": {"mobile": "offline app", "db": "local sqlite"},
                }, fh)
            with open(os.path.join(d, "stack.md"), "w", encoding="utf-8") as fh:
                fh.write("# Stack\n")
            st_proc = subprocess.run([sys.executable, os.path.join(GATES_DIR, "gate_stack.py"), stack_p], capture_output=True, text=True)
            self.assertEqual(st_proc.returncode, 0)
            self.assertNotIn("outside the usual set", st_proc.stdout)

            # 5. route_bug uses .dart for Flutter tasks
            merged_dart = os.path.join(d, "merged_dart.json")
            with open(merged_dart, "w", encoding="utf-8") as fh:
                json.dump({"findings": [{"id": "F-NOTE-001", "title": "Crash", "severity": "high", "status": "confirmed", "classification": "product_defect", "where": "lib/data/db/app_db.dart"}]}, fh)
            rc_rb, res_rb = run_gate("route_bug.py", ["--merged", merged_dart, "--tasks", tasks_local, "--bugs-dir", os.path.join(d, "bugs")])
            self.assertEqual(rc_rb, 0)
            self.assertTrue(res_rb["bugs"][0]["regression_test"].endswith(".dart"))

            # 6. check_requirements flags AIza live key and runs cli safely without shell=True
            req_p = os.path.join(d, "req.json")
            env_p = os.path.join(d, ".env")
            with open(req_p, "w", encoding="utf-8") as fh:
                json.dump({"items": [{"id": "FIREBASE_API_KEY", "kind": "env", "required": True}]}, fh)
            with open(env_p, "w", encoding="utf-8") as fh:
                fh.write("FIREBASE_API_KEY=AIzaSyFakeTestKey123456\n")
            rc_aiza = subprocess.run([sys.executable, os.path.join(GATES_DIR, "check_requirements.py"), req_p, "--env", env_p], capture_output=True).returncode
            self.assertEqual(rc_aiza, 10)

            # 7. gate_plan rejects frontend owning analysis_options.yaml / lib/data/db/ / contracts/schema.sql
            prd_p = os.path.join(d, "prd.md")
            with open(prd_p, "w", encoding="utf-8") as fh:
                fh.write("- R1: notes\n")
            tasks_bad_own = os.path.join(d, "tasks_bad_own.json")
            with open(tasks_bad_own, "w", encoding="utf-8") as fh:
                json.dump({"tasks": [{"id": "T01", "owner": "frontend", "owns": ["analysis_options.yaml", "lib/data/db/x.dart", "contracts/schema.sql"], "reqs": ["R1"], "depends_on": [], "done_when": ["ok"]}]}, fh)
            rc_gp, res_gp = run_gate("gate_plan.py", ["--prd", prd_p, "--tasks", tasks_bad_own])
            self.assertEqual(rc_gp, 1)
            checks_gp = {c["name"]: c["ok"] for c in res_gp["checks"]}
            self.assertFalse(checks_gp["unique_ownership"])

            # 8. gate_task catches Dart skip:true, testWidgets, *_test.dart outside /test/, print(secret), rawQuery interp, and bloated diff
            wt_dart = os.path.join(d, "wt_dart")
            os.makedirs(os.path.join(wt_dart, "lib"), exist_ok=True)
            subprocess.run(["git", "init"], cwd=wt_dart, check=True, stdout=subprocess.PIPE)
            subprocess.run(["git", "config", "user.name", "Test"], cwd=wt_dart, check=True)
            subprocess.run(["git", "config", "user.email", "t@t.local"], cwd=wt_dart, check=True)
            with open(os.path.join(wt_dart, "lib", "widget_test.dart"), "w", encoding="utf-8") as fh:
                fh.write("void main() { testWidgets('loads', (t) async {}); }\n")
            with open(os.path.join(wt_dart, "lib", "repo.dart"), "w", encoding="utf-8") as fh:
                fh.write("class Repo {}\n")
            subprocess.run(["git", "add", "-A"], cwd=wt_dart, check=True)
            subprocess.run(["git", "commit", "-m", "base"], cwd=wt_dart, check=True, stdout=subprocess.PIPE)
            base_dart = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=wt_dart, text=True).strip()

            with open(os.path.join(wt_dart, "lib", "widget_test.dart"), "w", encoding="utf-8") as fh:
                fh.write("void main() { testWidgets('loads', (t) async {}, skip: true); }\n")
            with open(os.path.join(wt_dart, "lib", "repo.dart"), "w", encoding="utf-8") as fh:
                fh.write("class Repo { void f(String q) { print(secret); db.rawQuery('SELECT $q'); } }\n")
            subprocess.run(["git", "add", "-A"], cwd=wt_dart, check=True)
            subprocess.run(["git", "commit", "-m", "dart_cheat"], cwd=wt_dart, check=True, stdout=subprocess.PIPE)
            sha_dart = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=wt_dart, text=True).strip()

            tasks_dart = os.path.join(d, "tasks_dart.json")
            with open(tasks_dart, "w", encoding="utf-8") as fh:
                json.dump({"tasks": [{"id": "T09", "owner": "frontend", "owns": ["lib/**"], "reqs": ["R1"], "depends_on": [], "done_when": ["ok"]}]}, fh)
            report_dart = os.path.join(d, "report_dart.json")
            with open(report_dart, "w", encoding="utf-8") as fh:
                json.dump({
                    "task": "T09", "agent": "frontend", "branch": "wt/frontend", "commit": sha_dart,
                    "files_changed": ["lib/widget_test.dart", "lib/repo.dart"],
                    "tests": [{"cmd": "python3 -c \"print('ok')\"", "exit": 0}],
                    "done_when": [{"item": "ok", "ok": True}],
                    "contract_change_needed": False,
                }, fh)
            rc_d, res_d = run_gate(
                "gate_task.py",
                ["--task", "T09", "--tasks", tasks_dart, "--report", report_dart, "--worktree", wt_dart, "--base-commit", base_dart, "--min-reuse", "101"],
            )
            self.assertEqual(rc_d, 1)
            checks_d = {c["name"]: c["ok"] for c in res_d["checks"]}
            self.assertFalse(checks_d["no_skipped_tests"])
            self.assertFalse(checks_d["code_hygiene"])
            self.assertFalse(checks_d["diff_hygiene"])

            # 9. Non-REST contracts (--graphql, --proto) and expo-sqlite/watermelondb
            gql_p = os.path.join(d, "schema.graphql")
            with open(gql_p, "w", encoding="utf-8") as fh:
                fh.write("type Query { health: String! }\n")
            rc_gql, _ = run_gate("gate_contract.py", ["--graphql", gql_p, "--tasks", tasks_local])
            self.assertEqual(rc_gql, 0)

            proto_p = os.path.join(d, "service.proto")
            with open(proto_p, "w", encoding="utf-8") as fh:
                fh.write("syntax = \"proto3\";\nservice HealthService { rpc Check (Req) returns (Res); }\n")
            rc_proto, _ = run_gate("gate_contract.py", ["--proto", proto_p, "--tasks", tasks_local])
            self.assertEqual(rc_proto, 0)

            trpc_p = os.path.join(d, "router.ts")
            with open(trpc_p, "w", encoding="utf-8") as fh:
                fh.write("export const appRouter = router({ health: publicProcedure.query(() => 'ok') });\n")
            rc_trpc, _ = run_gate("gate_contract.py", ["--trpc", trpc_p, "--tasks", tasks_local])
            self.assertEqual(rc_trpc, 0)

            for db_name in ("expo-sqlite", "watermelondb"):
                with open(stack_p, "w", encoding="utf-8") as fh:
                    json.dump({
                        "shape": "B",
                        "platforms": ["android"],
                        "layers": {"mobile": "react-native", "web": "none", "db": db_name},
                        "test_cmds": {"mobile": "npm test"},
                        "services_needing_keys": [],
                        "reasons": {"mobile": "offline", "db": "local"},
                    }, fh)
                p_db = subprocess.run([sys.executable, os.path.join(GATES_DIR, "gate_stack.py"), stack_p], capture_output=True, text=True)
                self.assertEqual(p_db.returncode, 0)
                self.assertNotIn("outside the usual set", p_db.stdout)

            # 10. Sec 10: SHA-bound receipt, checkpoint_stage, telemetry_summary, check_native_tools, golden_prds.json
            self.assertIn("receipt", res_d)
            self.assertTrue(res_d["receipt"]["head_sha"])
            self.assertTrue(res_d["receipt"]["tree_clean"])

            cp_tag = subprocess.run([sys.executable, os.path.join(GATES_DIR, "checkpoint_stage.py"), "tag", "--repo", wt_dart, "--run", "bench-1", "--stage", "BUILD"], capture_output=True, text=True)
            self.assertEqual(cp_tag.returncode, 0)
            cp_list = subprocess.run([sys.executable, os.path.join(GATES_DIR, "checkpoint_stage.py"), "list", "--repo", wt_dart, "--run", "bench-1"], capture_output=True, text=True)
            self.assertEqual(cp_list.returncode, 0)
            self.assertIn("autopilot/bench-1/build", cp_list.stdout)

            run_dir = os.path.join(d, "run_tel")
            os.makedirs(os.path.join(run_dir, "tasks", "T01"), exist_ok=True)
            with open(os.path.join(run_dir, "events.jsonl"), "w", encoding="utf-8") as fh:
                fh.write(json.dumps({"stage": "BUILD", "type": "agent_done", "cost_usd": 1.25}) + "\n")
                fh.write(json.dumps({"stage": "BUILD", "type": "retry", "cost_usd": 0.50}) + "\n")
            with open(os.path.join(run_dir, "tasks", "T01", "gate.json"), "w", encoding="utf-8") as fh:
                json.dump({"pass": True}, fh)
            tel_proc = subprocess.run([sys.executable, os.path.join(GATES_DIR, "telemetry_summary.py"), "--run", run_dir], capture_output=True, text=True)
            self.assertEqual(tel_proc.returncode, 0)
            tel = json.loads(tel_proc.stdout)
            self.assertEqual(tel["cost_usd_total"], 1.75)
            self.assertEqual(tel["retries"], 1)
            self.assertEqual(tel["gates"]["pass_rate"], 1.0)

            nt_proc = subprocess.run([sys.executable, os.path.join(GATES_DIR, "check_native_tools.py"), "--repo", d], capture_output=True, text=True)
            self.assertEqual(nt_proc.returncode, 0)

            golden_p = os.path.join(REPO_ROOT, "tests", "benchmarks", "golden_prds.json")
            self.assertTrue(os.path.isfile(golden_p))
            with open(golden_p, encoding="utf-8") as fh:
                golden_doc = json.load(fh)
            self.assertGreaterEqual(len(golden_doc.get("benchmarks", [])), 3)
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_release_readiness_audits_catch_defects_and_pass_clean_repo(self) -> None:
        bad = tempfile.mkdtemp(prefix="abould_audit_bad_")
        good = tempfile.mkdtemp(prefix="abould_audit_good_")
        try:
            # Bad repo: broken firestore rules, unwired firebase, stub echo, no offline/empty/timeout, bad RLS, no README/.env.example
            os.makedirs(os.path.join(bad, "lib"), exist_ok=True)
            os.makedirs(os.path.join(bad, "functions"), exist_ok=True)
            os.makedirs(os.path.join(bad, "supabase", "migrations"), exist_ok=True)
            with open(os.path.join(bad, "pubspec.yaml"), "w", encoding="utf-8") as fh:
                fh.write("name: bad_app\ndependencies:\n  cloud_firestore: ^5.0.0\n")
            with open(os.path.join(bad, "lib", "main.dart"), "w", encoding="utf-8") as fh:
                fh.write("final items = [1, 2];\nfinal ui = ListView(children: []);\nFuture<void> load() => fetch('/api');\n")
            with open(os.path.join(bad, "functions", "index.js"), "w", encoding="utf-8") as fh:
                fh.write('const k = process.env.AI_KEY;\nconst out = apiKey ? "Received: " + msg : "mock";\nconst nextBillingDate = "Sep 30, 2026";\n')
            with open(os.path.join(bad, "firestore.rules"), "w", encoding="utf-8") as fh:
                fh.write("rules_version = '2';\nservice cloud.firestore {\n  match /users/{uid} {\n    allow read, write: if request.auth.uid == uid;\n  }\n  match /ai/{id} {\n    allow read: if request.resource.data.userId == request.auth.uid;\n  }\n}\n")
            with open(os.path.join(bad, "supabase", "migrations", "001.sql"), "w", encoding="utf-8") as fh:
                fh.write("CREATE TABLE public.items (id uuid primary key);\nCREATE POLICY p_all ON public.items USING (true);\n")

            bad_proc = subprocess.run([sys.executable, os.path.join(GATES_DIR, "check_native_tools.py"), "--repo", bad], capture_output=True, text=True)
            bad_doc = json.loads(bad_proc.stdout)
            bad_map = {c["name"]: c for c in bad_doc["checks"]}
            self.assertFalse(bad_doc["pass"])
            self.assertFalse(bad_map["firestore_rules_audit"]["ok"])
            self.assertFalse(bad_map["backend_wiring_audit"]["ok"])
            self.assertFalse(bad_map["stub_handler_audit"]["ok"])
            self.assertFalse(bad_map["env_and_readme_audit"]["ok"])
            self.assertFalse(bad_map["offline_readiness_audit"]["ok"])
            self.assertFalse(bad_map["empty_state_audit"]["ok"])
            self.assertFalse(bad_map["slow_network_audit"]["ok"])
            self.assertFalse(bad_map["supabase_rls_audit"]["ok"])
            self.assertFalse(bad_map["git_repo_audit"]["ok"])
            self.assertFalse(bad_map["error_boundary_audit"]["ok"])
            self.assertFalse(bad_map["hardcoded_billing_date_audit"]["ok"])
            self.assertFalse(bad_map["motion_animation_audit"]["ok"])

            # Good repo: clean rules, wired deps, offline/empty/timeout UI, RLS, README + .env.example, git, error boundary
            os.makedirs(os.path.join(good, ".git"), exist_ok=True)
            os.makedirs(os.path.join(good, "lib"), exist_ok=True)
            os.makedirs(os.path.join(good, "supabase", "migrations"), exist_ok=True)
            with open(os.path.join(good, "README.md"), "w", encoding="utf-8") as fh:
                fh.write("# Good App\n")
            with open(os.path.join(good, ".env.example"), "w", encoding="utf-8") as fh:
                fh.write("API_URL=\n")
            with open(os.path.join(good, "lib", "main.dart"), "w", encoding="utf-8") as fh:
                fh.write("""
import 'dart:io';
Future<void> load() async {
  try {
    final res = await http.get(url).timeout(const Duration(seconds: 12));
  } on SocketException {
    // You're offline. Check your connection and try again.
  }
}
// No items yet — Retry
final isEmpty = items.isEmpty;
final list = ListView(children: []);
void initErrors() { FlutterError.onError = (d) {}; }
final motion = AnimatedOpacity(opacity: MediaQuery.disableAnimationsOf(ctx) ? 1 : 0.9, duration: const Duration(milliseconds: 220), child: const SizedBox());
""")
            with open(os.path.join(good, "firestore.rules"), "w", encoding="utf-8") as fh:
                fh.write("rules_version = '2';\nservice cloud.firestore {\n  match /users/{uid} {\n    allow read: if request.auth.uid == uid;\n    allow update: if request.auth.uid == uid && !request.resource.data.diff(resource.data).affectedKeys().hasAny(['plan', 'role']);\n  }\n}\n")
            with open(os.path.join(good, "supabase", "migrations", "001.sql"), "w", encoding="utf-8") as fh:
                fh.write("CREATE TABLE public.items (id uuid primary key, owner_id uuid);\nALTER TABLE public.items ENABLE ROW LEVEL SECURITY;\nCREATE POLICY p_own ON public.items USING (auth.uid() = owner_id);\n")

            good_proc = subprocess.run([sys.executable, os.path.join(GATES_DIR, "check_native_tools.py"), "--repo", good], capture_output=True, text=True)
            good_doc = json.loads(good_proc.stdout)
            good_map = {c["name"]: c for c in good_doc["checks"]}
            for name in ("firestore_rules_audit", "backend_wiring_audit", "stub_handler_audit", "env_and_readme_audit", "offline_readiness_audit", "empty_state_audit", "slow_network_audit", "supabase_rls_audit", "git_repo_audit", "error_boundary_audit", "hardcoded_billing_date_audit", "motion_animation_audit"):
                self.assertTrue(good_map[name]["ok"], f"{name} failed: {good_map[name]['detail']}")
        finally:
            shutil.rmtree(bad, ignore_errors=True)
            shutil.rmtree(good, ignore_errors=True)
