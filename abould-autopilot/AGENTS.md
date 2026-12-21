# Abould Autopilot — Agent Rules (`AGENTS.md`)

Universal rules for Claude Code, Antigravity, Codex, Cursor, Copilot, and Gemini CLI:

- **Files Over Chat:** All state and hand-offs live in `runs/<project>-<ts>/` (`state.json`, `events.jsonl`, `plan.md`, `tasks.json`, `contracts/`, `tasks/<id>/report.json`, `bugs/B*.json`).
- **Disjoint Ownership:** `frontend` owns `web/**`, `backend` owns `api/**`, `data` owns `db/**`, `prisma/**`, `infra/**`, `.github/**`, and root config. Never edit another agent's files or `contracts/` directly.
- **Deterministic Gates:** Always validate via `gates/gate_plan.py`, `gates/gate_contract.py`, `gates/gate_task.py`, `gates/gate_build.py`, and `gates/route_bug.py`.
- **Reuse-First Ladder (Ponytail Discipline):**
  1. Skip unrequested features, wrappers, and boilerplate.
  2. Reuse existing helpers, UI components, and `design/tokens.json` before creating new files.
  3. Prefer stdlib / platform APIs / already-installed dependencies; never add dependencies without a `data` task.
  4. Write the smallest diff that passes edge cases, trust-boundary checks, and regression tests.
- **E0 Safety:** Never touch production, push to `main`, or expose secrets/PII. Check `runs/<run>/STOP` before every step. Report skipped checks and residual risks explicitly.
