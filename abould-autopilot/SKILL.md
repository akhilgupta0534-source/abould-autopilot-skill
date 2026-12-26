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

## Mandatory User Confirmation Gates (read first)

**Always ask for user confirmation first** before locking PRD/plan/stack decisions, design theme/style choices, or starting `BUILD`. Before ending your turn to ask, **always set `state.awaiting_human`** in `runs/<run>/state.json` (so stop-gate hooks let the turn pause cleanly):

- **In orchestrator/daemon mode (`npm run autopilot`):** each gate waits up to `ask_timeout_min` (default **15 min**; set `0` to wait indefinitely). If the user does not respond before the timeout (or explicitly passes `--auto-approve`), it auto-selects recommended defaults and records the decision in `assumptions.md`.
- **In interactive chat mode (Antigravity / Claude):**
  - **If a one-shot timer tool is available (e.g., Antigravity `schedule`):** before ending your turn to ask at a gate, schedule a one-shot timer for `ask_timeout_min * 60` seconds (default **900 s / 15 min**) with `TimerCondition: "any"` so it cancels immediately if the user replies. If the timer fires with no user reply, auto-select the recommended defaults, log the decision in `assumptions.md`, clear `awaiting_human`, and continue automatically.
  - **If no timer tool is available:** end your turn and wait for the user's reply (never simulate a timeout or auto-pick silently unless the user explicitly says `"auto"`, `"skip"`, or `"don't ask"`).

Exact gate order (matches `src/orchestrator.ts`):

1. **Gate 1 — `REQUIREMENTS` (`awaiting_human: "requirements"`):**
   - Present missing `.env` / API keys (`gates/check_requirements.py` via [references/requirements-check.md](references/requirements-check.md)), proposed tech stack summary (`stack.json`, via [references/stack-selection.md](references/stack-selection.md) + `gates/gate_stack.py`), and colour theme (6 researched palettes or custom hex) + visual style options (20 catalogue styles, light/dark).
   - **STOP and wait for the user's choices** (answer via `npm run answer`, the Live Board, or writing `design-choice.json` + optional `stack-override.json` + `REQUIREMENTS_DONE`).
2. **Gate 2 — `APPROVE` (`awaiting_human: "plan_approval"`):**
   - Present the normalized requirements (`R1..Rn`), assumptions, `plan.md`, and `tasks.json`.
   - **STOP and wait for explicit plan approval** (`APPROVED`, Live Board, or `npm run answer`) before starting `DESIGN_CONTRACT`.
3. **Gate 3 — After `DESIGN_CONTRACT` (`awaiting_human: "design_approval"`):**
   - Once both `DESIGN` (`gates/gate_design.py`) and `CONTRACT` (`gates/gate_contract.py`) finish, present `design/handoff.md`, `design/tokens.json`, `design/screens.json`, and `design/preview/index.html` (or Figma link/screenshots).
   - **STOP and wait for explicit design approval** (`DESIGN_APPROVED`, Live Board, or `npm run answer`) before starting `BUILD`.
4. **Autonomous Execution Window (`BUILD` → `INTEGRATE` → `TEST` → `FIX`):**
   - Once Gates 1–3 are cleared, proceed through `BUILD` → `INTEGRATE` → `TEST` → `FIX` without asking "should I continue?" at every task.
   - Stop again at **`RELEASE`** (`awaiting_human: "release_approval"`) for final user sign-off, or earlier if `runs/<run>/STOP` exists, `budget` caps are hit, or an external blocker halts progress.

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

`INTAKE` → `PLAN` → `STACK` → `REQUIREMENTS` (Gate 1: Keys/Stack/Theme/Style) → `APPROVE` (Gate 2: Plan Approval) → (`DESIGN` || `CONTRACT`) → `design_approval` (Gate 3: Complete Design Approval) → `BUILD` → `INTEGRATE` → `TEST` (`+ UIMATCH`) → (`FIX` → `INTEGRATE` → `TEST`)* → `RELEASE`

## Mandatory Artifact & QA Integrity Rules

1. **No skipped run artifacts.** Every run must emit `runs/<run>/{state.json,events.jsonl,tasks.json,plan.md}` and per-task `tasks/<id>/{gate.json,review.json,build.json}`.
2. **Enforced worktrees.** Build tasks run in isolated git worktrees (`wt/data`, `wt/backend`, `wt/frontend`) with disjoint `owns` globs — never bypass with a single direct commit on `integration`.
3. **Design gate compliance.** `design/tokens.json` (`light.{bg,surface,text,muted,primary,border}` + `dark.*`), `design/style-spec.md`, `design/preview/*.html`, `design/handoff.md` (`loading`, `empty`, `error`, `success` states), and `design/screens.json` (with `preview` paths plus `splash`/`onboarding` for mobile) must pass `gates/gate_design.py`.
4. **Fail-closed UI match.** `qa/uimatch.json` and real built screenshots are required and checked by `gates/check_uimatch.py`.
5. **Real UI-interaction tests.** Widget/E2E tests must drive actual UI interactions (tap, type, submit across CRUD, empty, and error states) — controller-only assertions are insufficient.
6. **Re-run QA after post-build edits.** Any change after QA (new screens, theme tweaks, bug fixes) invalidates prior results: re-run affected tests, `gates/gate_build.py`, and QA, and leave a **clean committed git tree** (no uncommitted/untracked drift).
7. **No fake backend wiring or stub "live" handlers.** Never install Firebase/Supabase/Prisma and leave `AppState` / UI mutating in-memory seed lists. Wire every CRUD, auth, storage, and AI method to the real service layer (any mock fallback must be behind an explicit flag and listed under `"Not live yet"`). Never return fake echo strings when an API key is set (e.g., `apiKey ? "Received: " + msg : mock`).
8. **Firestore / RLS security rules & billing integrity.** Forbid `request.resource` in `allow read` / `allow delete` rules. Forbid unrestricted owner `write` on privileged fields (`plan`, `role`, `subscriptionStatus`, `aiSessionsUsed`, `credits`). Never let clients self-upgrade plans without server-side payment/webhook verification. Check with `gates/check_native_tools.py`.
9. **Idempotent toggles & dynamic dates.** Toggling completion, likes, or habit streaks on and off must be reversible/idempotent (never blindly `count + 1`). Compute billing/expiry dates dynamically (never hardcode future dates like `'Sep 30, 2026'`).
10. **Zero-Developer-Followup Release Standard.** Do **not** declare `RELEASE` until a human can clone, configure `.env` from `.env.example`, run the app, and deploy with **zero code fixes**:
    - Real git repo initialized with clean committed tree (no untracked/uncommitted drift).
    - Every installed backend SDK (`firebase_*`, `cloud_firestore`, `@supabase/supabase-js`, `@prisma/client`, `stripe`/`razorpay`) is actually imported and wired into runtime services (`backend_wiring_audit` clean).
    - Zero stub `"Received: ..."` handlers or unwired `TODO`/`FIXME`s in runtime code (`stub_handler_audit` clean).
    - Every screen handles `loading`, `empty`, `error`, and `offline` states with real error recovery (`try/catch`, user-facing messages, retry).
      - **Offline state:** show a dedicated **offline illustration** (vector/SVG/`CustomPaint` or styled graphic) **+ clear offline message** (e.g., *"You're offline. Check your connection and try again."*) **+ Retry button** — never a blank screen, raw exception, or endless spinner (`offline_readiness_audit` clean).
      - **Empty / no-data state:** whenever a list, search, filter, or detail view has no data, show a dedicated **empty-state illustration** (vector/SVG/`CustomPaint` or styled graphic) **+ clear friendly message** (e.g., *"No items yet"* / *"No results found"*) **+ helpful action button** (e.g., *Create / Add / Clear filters*) — never leave a blank container (`empty_state_audit` clean).
      - **Slow-network state:** show layout-matched shimmer skeletons immediately, display a subtle hint if loading exceeds ~3–4 s (*"Still loading… connection seems slow"*), enforce explicit request timeouts (10–15 s) with a friendly **timeout message + Retry button** (never infinite spinners/skeletons), show cached data while refreshing when available, and disable/debounce submit buttons during in-flight requests (`slow_network_audit` clean).
    - **Session expiry & auth recovery:** Handle expired tokens / `401` mid-session by refreshing silently or redirecting cleanly to login (preserving the return route) — never crash or show blank screens.
    - **Forms, destructive actions & accessibility:** Show inline field validation errors while preserving user input on failed submits, confirm destructive actions (delete/cancel/logout), maintain `44–48px` minimum tap targets, add screen-reader labels on icon buttons, support keyboard navigation on web, and respect reduced-motion settings.
    - **Mandatory motion & animation craft ([references/design-craft.md](references/design-craft.md)):** Never add motion tokens and skip the actual animations. Implement compositor-only (`transform`, `opacity`) animations for micro-interactions (button press/card hover `120–180ms`), drawers/modals (`220–300ms`), and page/list/KPI staggered entrances (`250–350ms`), all guarded by `prefers-reduced-motion` / `MediaQuery.disableAnimations` (`motion_animation_audit` clean).
    - **Real production build, crash recovery & store IDs:** Include a global error boundary (`FlutterError.onError` + `ErrorWidget.builder` or `error.tsx`/`ErrorBoundary`), replace placeholder `com.example.*` app/bundle IDs before shipping, and run `gates/check_native_tools.py --with-build` (`next build` / `flutter build apk --debug`) before `RELEASE` so bundler/asset/platform issues never slip through.
    - `.env.example` (names only, no secrets), exact local setup/run/test commands in `README.md`, and deploy/store checklist in `handoff.md` (`env_and_readme_audit` clean).
    - Any external service missing a live key is cleanly isolated behind a typed adapter interface and listed under **"Not live yet (swap key only, zero code edits)"** in the final report.
11. **Windows support.** On Windows PowerShell, use `install.ps1` and `scripts/stop-gate.ps1` (and `modules/design/scripts/stop-gate.ps1`).

## Running

```bash
npm run board                                                          # AI Command & Skills Board (http://127.0.0.1:3400)
npm run autopilot -- --config autopilot.yaml.example --prd examples/canteen-prd.md                 # Interactive (waits for user confirmation gates)
npm run autopilot -- --config autopilot.yaml.example --prd examples/canteen-prd.md --auto-approve  # Opt-in only: skip confirmation waits
npm run answer                                                         # Answer the active gate (requirements, plan_approval, or design_approval)
npm run daemon                                                         # Watch inbox/ for .md/.pdf/.docx PRDs
```

## References

- [references/industry-engineering-playbook.md](references/industry-engineering-playbook.md) — Multi-tenant RBAC, DB indexes, TOCTOU locks, state-machine guards & `V1–V8` chaos checks
- [references/design-style.md](references/design-style.md) — Core visual styles, tokens, and contrast rules
- [references/design-craft.md](references/design-craft.md) — Figma MCP, bespoke illustrations, 3D/shaders, motion choreography & screen-reader QA
- [references/stack-selection.md](references/stack-selection.md) — Tech stack shapes (`A–D`) and template selection
- [references/requirements-check.md](references/requirements-check.md) — Env keys, live-key guard, and requirements gate
- [references/contracts.md](references/contracts.md) — Run folder layout and JSON schemas
- [references/state-machine.md](references/state-machine.md) — Stage transitions and gate scripts
- [references/bug-loop.md](references/bug-loop.md) — Deterministic bug routing and retest rules
- [references/code-review-checklist.md](references/code-review-checklist.md) — 12-area forensic Integrator checklist
- [references/deploy.md](references/deploy.md) — Local/VPS/store deployment notes
