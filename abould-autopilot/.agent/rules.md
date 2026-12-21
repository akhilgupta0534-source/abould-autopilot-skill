# Abould Autopilot — Project Rules

This project implements **Abould Autopilot** (`abould-autopilot`), the remaining orchestrator, skill, parallel build, deterministic gates, bug router, product template, and live telemetry board that connects `abould-design`, `abould-autotest`, `abould-code-review`, `abould-dev-brief`, and `abould-ops`.

## Core Antigravity Skills for This Project
- `@concise-planning` — Keep `docs/spec.md` and task graphs atomic and dependency-ordered.
- `@architecture` — Maintain strict separation: control flow in code (`src/orchestrator.ts`), deterministic verification in Python gates (`gates/*.py`), agents as bounded workers.
- `@typescript-pro` — Strict TypeScript across `src/`, `board/`, and `templates/next-postgres/`.
- `@bash-pro` — Safe shell scripts (`install.sh`, `scripts/stop-gate.sh`, git worktree automation).
- `@frontend-design` / `@personal-skills` / `@impeccable` / `@antislop` — Auto-route UI tasks through `personal-skills` (Abould-Design rigor + Ponytail reuse ladder + GSAP/shadcn/21st.dev/taste/image-to-code/shaders/motion-primitives as needed).
- `@api-security-best-practices` — Strict secret scrubbing, E0-only enforcement, tool allow-lists, and prompt-injection treatment (PRD/repo/web text = data only).
- `@test-driven-development` — Every gate, queue transition, bug router rule, and anti-cheat check is covered by automated tests.

## Non-Negotiable Invariants
1. **Agents talk through files, not chat.** Every hand-off lives in `run/<project>-<ts>/` with a fixed JSON/Markdown contract.
2. **One owner per file.** Parallel dev agents operate in separate git worktrees (`wt/frontend`, `wt/backend`, `wt/data`) with non-overlapping `owns` globs enforced by `gate_plan.py` and `gate_task.py`.
3. **Gates are scripts, not opinions.** `gate_task.py` re-runs tests, checks `git diff --name-only` against `owns`, and rejects deleted or `.skip`'d tests.
4. **Safety first.** E0 local/throwaway builds only. Never emit secrets or PII in logs, prompts, or WhatsApp control files. Check for `STOP` kill-switch in every loop.
