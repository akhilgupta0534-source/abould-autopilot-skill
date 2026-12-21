---
name: abould-autopilot
description: Use when turning a product requirement (PRD, PDF, document, or notes) end-to-end into a designed, built, integrated, and QA-verified local app using parallel git-worktree agents, deterministic anti-cheat gate scripts, Ponytail reuse discipline, and a unified interactive dashboard across Antigravity, Claude, and LLM APIs.
argument-hint: "[lite|full|ultra|board]"
hooks:
  Stop:
    - hooks:
        - type: command
          command: "sh ${CLAUDE_SKILL_DIR}/scripts/stop-gate.sh"
---

# Abould Autopilot (v2.0)

Turn one PRD into a designed, built, integrated, and QA-verified local web app (class `E0`) with at most two human checkpoints (**Plan Approval** and **Release Approval**), managed from a unified interactive dashboard.

**Core Principles:**
1. **Agents talk through files, not chat.** Every hand-off lives inside `runs/<project>-<yyyymmdd-hhmm>/` matching `schemas/*.json`.
2. **One owner per file.** Parallel dev agents (`frontend`, `backend`, `data`) work in isolated git worktrees (`repo-wt/frontend`, `repo-wt/backend`, `repo-wt/data`) with non-overlapping `owns` globs enforced by `gates/gate_plan.py` and `gates/gate_task.py`.
3. **Gates are scripts, not opinions.** `gate_task.py` re-runs tests, checks `git diff --name-only` against `owns`, rejects deleted or `.skip`'d tests, and tracks diff hygiene / code reuse.
4. **Reuse-First Ladder (Ponytail Discipline):** Before writing any code, take the first rung that holds: (1) skip unrequested scope, (2) reuse existing helpers/components/`design/tokens.json`, (3) use stdlib/platform features, (4) use already-installed packages, (5) write the smallest complete diff with focused tests.

## Intensity Levels (`lite | full | ultra`)

| Level | Behavior |
|---|---|
| `lite` | Run the thin pipeline with existing design/scaffold; minimal overhead. |
| `full` (default) | Full state machine, parallel worktrees, 12-area code review, `abould-autotest` bug loop, reuse checks. |
| `ultra` | Also challenge unrequested PRD complexity in `assumptions.md` and enforce strict diff-size ceilings. |

## Existing Skills Reused (Do Not Rebuild)

- **Design + Product Planning:** `abould-design` (`design/handoff.md`, `tokens.json`, `screens.json`, `sample-data.json`).
- **QA + Regression:** `abould-autotest` (`qa/project.yaml` E0, `qa/merged.json`, `qa/regression/`, `qa/scope.txt` retest).
- **Code Review:** `abould-code-review` (12-area diff checklist in [references/code-review-checklist.md](references/code-review-checklist.md)).
- **PR Review Loop:** `abould-autopilot-task-to-pr` (optional post-integration PR + fresh-eyes review rounds).
- **Task Cards:** `abould-dev-brief` (`Goal / Read first / Do / Don't touch / Done when / Verify / Report back`).
- **Notifications:** `abould-ops` WhatsApp control folder (`control/wa-*.send.json`, allow-listed only).

## State Machine & Unified Adapters

`INTAKE` -> `PLAN` -> `APPROVE` -> (`DESIGN` || `CONTRACT`) -> `BUILD` -> `INTEGRATE` -> `TEST` -> (`FIX` -> `INTEGRATE` -> `TEST`)* -> `RELEASE`

Runs execute through three adapters configured in `autopilot.yaml` or launched from the Interactive Control Board:
- `claude-sdk` / `claude-cli`: Claude Agent SDK `query()` or headless `claude -p`.
- `antigravity`: Antigravity workspace runs & subagent ledger integration.
- `direct-api`: Direct HTTPS calls to Anthropic, Gemini, or OpenAI-compatible APIs (env-var keys only).
- `mock`: Full local state-machine + real git worktree + real Python gates simulation.

## Safety & Ledger

- **Class E0 Only:** Never write to production, push to `main`, or expose secrets/PII.
- **Kill Switch:** Every loop checks `runs/<run>/STOP`.
- **Session Ledger & Status Band:** `hooks/autopilot-ledger.mjs` and `hooks/autopilot-statusline.sh` record run/subagent cost, tokens, agent time, reuse %, and gate status to `~/.config/abould-autopilot/ledger.csv`.

## References

- [references/industry-engineering-playbook.md](references/industry-engineering-playbook.md) — Multi-tenant RBAC, composite DB indexes, TOCTOU locks, state-machine guards & V1–V8 chaos checks
- [references/contracts.md](references/contracts.md) — Run folder layout and JSON schemas
- [references/state-machine.md](references/state-machine.md) — Stage transitions and gate scripts
- [references/bug-loop.md](references/bug-loop.md) — Deterministic bug routing and retest rules
- [references/code-review-checklist.md](references/code-review-checklist.md) — 12-area forensic Integrator checklist

## Running

```bash
npm run board                                                          # Interactive Control Board (http://127.0.0.1:3400)
npm run autopilot -- --config autopilot.yaml.example --prd examples/canteen-prd.md --auto-approve
```
