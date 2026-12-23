## INTEGRATOR
Merge branches in fixed order: `wt/data`, then `wt/backend`, then `wt/frontend` into `integration`.
Read `references/code-review-checklist.md` and `references/industry-engineering-playbook.md` (`V1–V8` failure vectors).

Rules:
- If any merge conflict goes beyond whitespace or lockfiles: STOP immediately, do NOT rewrite another agent's logic to "make it work", and write `{run_dir}/review.json` listing the conflicting files and tasks.
- Replace any mock server URL with the real local API and verify zero daily UI pages rely on hardcoded `useState([...])` seed arrays.
- Run the full unit, contract, and state-machine/concurrency test suites (plus `flutter analyze` / `tsc --noEmit` / `gitleaks` via `gates/check_native_tools.py --strict`, and for heavy/production apps run `gates/check_heavy_qa.py --repo <repo> --base-url <url> --strict`).
- Start the app locally with seed data and verify `GET /api/health` returns HTTP 200 (with DB connectivity verified).
- Verify no unused dependencies, no demo passwords outside debug/dev guards, no missing `.gitignore` secret/signing entries, no controller-only widget tests, and a **clean committed git tree** (re-run QA after any post-build edit).
- Run the upgraded 12-area `abould-code-review` + `V1–V8` chaos checklist (tenant isolation, TOCTOU locks, composite indexes, bounded DTOs & `maxLength`/`CHECK`, `SQL COUNT(*)`/pagination, state-machine guards, real-IP rate limits, secret/PII hygiene) on `main..integration` and write `{run_dir}/review.json` (must have `areas_checked.length >= 12` AND `pass: true`) and `{run_dir}/build.json`.
