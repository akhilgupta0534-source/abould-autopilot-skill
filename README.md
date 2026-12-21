# Abould Autopilot

One product requirement in. A designed, built, integrated, and QA-verified local app out.

`abould-autopilot` is the orchestration skill, deterministic gate suite, parallel git-worktree runner, bug-loop router, and live telemetry board that connects the existing Abould skills:

- **`abould-design`** (`Abould-Design`) — product planner, plan verifier, Figma MCP design, tokens, and screens
- **`abould-autotest`** (`Abould-QA-Skill`) — E0 autonomous QA, verified findings, regression generator, PDF report
- **`abould-code-review`** — 12-area integration diff review
- **`abould-dev-brief`** — structured `Goal / Read first / Do / Don't touch / Done when / Verify / Report back` task cards
- **`abould-ops`** — WhatsApp control-folder updates (`control/wa-*.send.json`)

## Repository Layout

```
abould-autopilot/
├── SKILL.md                  # Claude/Agent skill entry point + Stop hook
├── install.sh                # Installs skill + subagents into ~/.claude & ~/.gemini
├── autopilot.yaml.example    # Budget caps, demo mode, WhatsApp allow-list
├── src/
│   ├── orchestrator.ts       # State machine: INTAKE -> PLAN -> ... -> RELEASE
│   ├── agents/               # planner, designer, architect, dev, integrator, tester, reporter
│   ├── queue.ts              # Dependency-aware task queue & severity-ordered fix tasks
│   ├── worktrees.ts          # Git worktree isolation & fixed merge order (data -> backend -> frontend)
│   ├── events.ts             # Append-only events.jsonl, secret scrubbing, metrics
│   └── budget.ts             # Token/USD/loop caps + STOP kill-switch
├── gates/                    # Python 3 stdlib-only deterministic gate scripts
│   ├── gate_plan.py          # R1..Rn coverage, disjoint ownership globs, acyclic DAG
│   ├── gate_contract.py      # OpenAPI 3.x lint, operationId mapping, schema, mock probe
│   ├── gate_task.py          # Anti-cheat: owns-only diff, no deleted/.skip tests, re-runs Verify cmds
│   ├── gate_build.py         # Merge check, 12-area review, suite run, /api/health 200
│   └── route_bug.py          # Routes confirmed findings to frontend | backend | data
├── prompts/                  # System prompts (Appendix A) + task-card template
├── schemas/                  # JSON Schemas for tasks, report, bug, state, gate, config
├── agents/                   # Claude Code subagent specs (Option B)
├── templates/next-postgres/  # Product scaffold the Architect starts from
├── board/                    # Live SSE telemetry board & Plan Approval / STOP controls
└── tests/                    # Python gate tests + TypeScript orchestrator & board tests
```

## Quick Start (Node 22 + Python 3.11+)

```bash
# 1. Run all deterministic gate and orchestrator tests
npm run test:all

# 2. Start the Live Telemetry Board (http://127.0.0.1:3400)
npm run board

# 3. Run a full end-to-end Autopilot dry run (in another terminal)
npm run autopilot -- --config autopilot.yaml.example --prd examples/canteen-prd.md --auto-approve

# 4. Install as a Claude Code / Antigravity skill
sh install.sh
```

## Execution Modes

Set `execution_mode` in `autopilot.yaml`:
- `mock`: Full local state-machine + real git worktree + real Python gates + simulated bug loop (ideal for CI and dry-run verification).
- `sdk`: Uses `@anthropic-ai/claude-agent-sdk` `query()` per agent with per-role model tiers, `cwd`, and tool allow-lists.
- `cli`: Invokes headless `claude -p` subprocesses with `--allowedTools` and `--max-turns`.
