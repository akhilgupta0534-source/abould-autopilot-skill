# State Machine & Gate Transitions

| Stage | Runs | Gate Script (`exit 0` = pass) | On Fail |
|---|---|---|---|
| `INTAKE` | Orchestrator | Normalizes PRD into `R1..Rn`, writes `state.json` | Fails fast if PRD missing |
| `PLAN` | Planner + `abould-plan-verifier` | `gates/gate_plan.py` | Re-plan with gate feedback (max 3), then human |
| `APPROVE` | Human checkpoint (`plan`) | `state.json` `awaiting_human == null` | Wait (or auto-approve in `demo_mode`) |
| `DESIGN_CONTRACT` | `abould-design` \|\| Architect | `design/state.json` + `gates/gate_contract.py` | Skill fixes itself; Architect retries |
| `BUILD` | 3 parallel dev agents (`wt/frontend`, `wt/backend`, `wt/data`) | `gates/gate_task.py` per task | Back to same agent with `gate.json` (max 3), then park |
| `INTEGRATE` | Integrator (`data -> backend -> frontend`) | `gates/gate_build.py` | Merge conflict -> Planner/human; failing test -> owner |
| `TEST` | `abould-autotest` (E0 local) | `qa_stopgate.py` DONE + verdict | Confirmed Critical/High/Medium bugs -> `FIX` |
| `FIX` | Owner dev agents in parallel | `gates/gate_task.py` + bug regression test | Loop counter +1; after 3 loops on one bug -> human queue |
| `RELEASE` | Human approves report & decision sheet | 0 open Critical/High, P0 100% tested | Stay in `FIX` (never auto-release) |
