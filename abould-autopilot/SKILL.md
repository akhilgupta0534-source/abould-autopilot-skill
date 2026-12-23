---
name: abould-autopilot
description: Use when turning a product requirement (PRD, PDF, DOCX, or notes) end-to-end into a designed, built, integrated, and QA-verified local app using parallel git-worktree agents, deterministic anti-cheat gate scripts, industry engineering standards, and a unified interactive dashboard across Antigravity, Claude, and LLM APIs. Also covers opening/reviewing GitHub PRs via references/task-to-pr.md.
argument-hint: "[lite|full|ultra|board]"
hooks:
  Stop:
    - hooks:
        - type: command
          command: "sh ${CLAUDE_SKILL_DIR}/scripts/stop-gate.sh"
---

# Abould Autopilot (v2.1)

Turn one PRD into a designed, built, integrated, and QA-verified local app (class `E0`), managed from a unified interactive dashboard. All core modules (`design`, `autotest`, `code-review`, `task-to-pr`) are bundled inside `modules/` and `references/` as one unified skill.

## Non-Stop Rule (read first)

One PRD in, one finished local app and report out. Do not stop to ask "should I continue?" while any stage can still move forward.
- Right after `PLAN`, the **`STACK`** stage ([references/stack-selection.md](references/stack-selection.md)) picks the optimal tech stack and architecture shape (`A–D`, keeping any client/config overrides) and passes `gates/gate_stack.py`.
- Next, **`REQUIREMENTS`** ([references/requirements-check.md](references/requirements-check.md)) checks `.env` / shell env keys via `gates/check_requirements.py` and asks once (`npm run answer`) for any missing keys or colour/style picks (anything still missing is mocked and flagged).
- Stop only when `state.json` reaches `RELEASE`, `runs/<run>/STOP` exists, `budget` caps are hit, or an external blocker halts all progress.

**Core Principles:**
1. **Agents talk through files, not chat.** Every hand-off lives inside `runs/<project>-<yyyymmdd-hhmm>/` matching `schemas/*.json`.
2. **One owner per file.** Parallel dev agents (`frontend`, `backend`, `data`) work in isolated git worktrees (`repo-wt/frontend`, `repo-wt/backend`, `repo-wt/data`) with non-overlapping `owns` globs enforced by `gates/gate_plan.py` and `gates/gate_task.py`.
3. **Gates are scripts, not opinions.** `gate_task.py` re-runs tests, checks `git diff --name-only` against `owns`, rejects `.skip`/deleted tests, runs `code_hygiene`, and tracks reuse %.
4. **Industry Engineering Rigor:** Enforce row-level tenant isolation, composite DB indexes, atomic `$transaction` / TOCTOU locks, legal state-machine transitions, client+server Zod/DTO parity, and `V1–V8` chaos checks ([references/industry-engineering-playbook.md](references/industry-engineering-playbook.md)).
5. **Reuse-First Ladder (Ponytail Discipline):** Skip unrequested scope → reuse existing helpers/tokens → stdlib → installed deps → minimal complete diff.

## Bundled Modules

| Stage | Module | Writes |
|---|---|---|
| `DESIGN` | [modules/design/GUIDE.md](modules/design/GUIDE.md) + [references/design-style.md](references/design-style.md) + `gates/gate_design.py` | `design/handoff.md`, `tokens.json`, `screens.json`, `preview/*.html` |
| `TEST` / `UIMATCH` | [modules/autotest/GUIDE.md](modules/autotest/GUIDE.md) + [references/mobile-testing.md](references/mobile-testing.md) + `gates/check_uimatch.py` | `qa/project.yaml`, `qa/merged.json`, `qa/uimatch.json`, `qa/regression/` |
| `INTEGRATE` | [modules/code-review/GUIDE.md](modules/code-review/GUIDE.md) + [references/code-review-checklist.md](references/code-review-checklist.md) | `review.json`, `build.json` |
| PR Review | [references/task-to-pr.md](references/task-to-pr.md) | Fresh-eyes PR review rounds |

## State Machine

`INTAKE` → `PLAN` → `STACK` → `REQUIREMENTS` → `APPROVE` → (`DESIGN` || `CONTRACT`) → `BUILD` → `INTEGRATE` → `TEST` (`+ UIMATCH`) → (`FIX` → `INTEGRATE` → `TEST`)* → `RELEASE`

## Mandatory Artifact & QA Integrity Rules

1. **No skipped run artifacts.** Every run must emit `runs/<run>/{state.json,events.jsonl,tasks.json,plan.md}` and per-task `tasks/<id>/{gate.json,review.json,build.json}`.
2. **Enforced worktrees.** Build tasks run in isolated git worktrees (`wt/data`, `wt/backend`, `wt/frontend`) with disjoint `owns` globs — never bypass with a single direct commit on `integration`.
3. **Design gate compliance.** `design/tokens.json` (`light.{bg,surface,text,muted,primary,border}` + `dark.*`), `design/style-spec.md`, `design/preview/*.html`, `design/handoff.md` (`loading`, `empty`, `error`, `success` states), and `design/screens.json` (with `preview` paths plus `splash`/`onboarding` for mobile) must pass `gates/gate_design.py`.
4. **Fail-closed UI match.** `qa/uimatch.json` and real built screenshots are required and checked by `gates/check_uimatch.py`.
5. **Real UI-interaction tests.** Widget/E2E tests must drive actual UI interactions (tap, type, submit across CRUD, empty, and error states) — controller-only assertions are insufficient.
6. **Re-run QA after post-build edits.** Any change after QA (new screens, theme tweaks, bug fixes) invalidates prior results: re-run affected tests, `gates/gate_build.py`, and QA, and leave a **clean committed git tree** (no uncommitted/untracked drift).
7. **Windows support.** On Windows PowerShell, use `install.ps1` and `scripts/stop-gate.ps1` (and `modules/design/scripts/stop-gate.ps1`).

## Running

```bash
npm run board                                                          # AI Command & Skills Board (http://127.0.0.1:3400)
npm run autopilot -- --config autopilot.yaml.example --prd examples/canteen-prd.md --auto-approve
npm run answer                                                         # Answer the one-time requirements / design ask
npm run daemon                                                         # Watch inbox/ for .md/.pdf/.docx PRDs
```

## References

- [references/industry-engineering-playbook.md](references/industry-engineering-playbook.md) — Multi-tenant RBAC, DB indexes, TOCTOU locks, state-machine guards & `V1–V8` chaos checks
- [references/design-style.md](references/design-style.md) — Core visual styles, tokens, and contrast rules
- [references/design-craft.md](references/design-craft.md) — Figma MCP, bespoke illustrations, 3D/shaders, motion choreography & screen-reader QA
- [references/stack-selection.md](references/stack-selection.md) — Tech stack shapes (`A–D`) and template selection
- [references/requirements-check.md](references/requirements-check.md) — Env keys, live-key guard, and one-time ask
- [references/contracts.md](references/contracts.md) — Run folder layout and JSON schemas
- [references/state-machine.md](references/state-machine.md) — Stage transitions and gate scripts
- [references/bug-loop.md](references/bug-loop.md) — Deterministic bug routing and retest rules
- [references/code-review-checklist.md](references/code-review-checklist.md) — 12-area forensic Integrator checklist
- [references/deploy.md](references/deploy.md) — Local/VPS/store deployment notes
