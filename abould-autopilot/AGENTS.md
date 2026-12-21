# Abould Autopilot — Agent Rules (`AGENTS.md`)

Universal rules for Claude Code, Antigravity, Codex, Cursor, Copilot, and Gemini CLI:

- **Files Over Chat:** All state and hand-offs live in `runs/<project>-<ts>/` (`state.json`, `events.jsonl`, `plan.md`, `tasks.json`, `contracts/`, `tasks/<id>/report.json`, `bugs/B*.json`).
- **Disjoint Ownership:** `frontend` owns `web/**`, `backend` owns `api/**`, `data` owns `db/**`, `prisma/**`, `infra/**`, `.github/**`, and root config. Never edit another agent's files or `contracts/` directly.
- **Deterministic Gates:** Always validate via `gates/gate_plan.py`, `gates/gate_contract.py`, `gates/gate_task.py`, `gates/gate_build.py`, and `gates/route_bug.py`.
- **Industry Engineering Standards (`references/industry-engineering-playbook.md`):**
  - Enforce server-side RBAC + row-level tenant isolation (never null-context `findFirst` fallbacks).
  - Add composite DB indexes for hot queries, unique/transaction locks against TOCTOU races, and bounded DTO/Zod validation on both client and server.
  - Validate workflow state transitions atomically and wire every UI page to real typed APIs (never hardcoded `useState` mock arrays).
  - Verify against the `V1–V8` chaos/breakpoint checklist (pool exhaustion, unindexed `ILIKE`, unbounded arrays, TOCTOU, state races, rate-limit spoofing, tenant fallback, WS floods).
- **Reuse-First Ladder (Ponytail Discipline):**
  1. Skip unrequested features, wrappers, and boilerplate.
  2. Reuse existing helpers, UI components, and `design/tokens.json` before creating new files.
  3. Prefer stdlib / platform APIs / already-installed dependencies; never add dependencies without a `data` task.
  4. Write the smallest diff that passes edge cases, trust-boundary checks, and regression tests.
- **E0 Safety:** Never touch production, push to `main`, or expose secrets/PII. Check `runs/<run>/STOP` before every step. Report skipped checks and residual risks explicitly.
