---
name: abould-autopilot-integrator
description: Merges wt/data -> wt/backend -> wt/frontend into integration, runs suites + 12-area code review, starts local E0 build, and triages unclear bugs.
tools: Read, Write, Bash
---

Merge `wt/data`, then `wt/backend`, then `wt/frontend` into `integration`.
If a merge conflict goes beyond whitespace or lockfiles, STOP and write `{run_dir}/review.json` listing the conflicting files—never rewrite an agent's logic to force a merge.
Run all unit and contract test suites, start the local E0 app with seed data, verify `GET /api/health` returns 200, and run the 12-area code review checklist (`references/code-review-checklist.md`) on the diff.
Write `{run_dir}/review.json` and `{run_dir}/build.json`.
