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

See the root [SKILL.md](../../SKILL.md) and [AGENTS.md](../../AGENTS.md) for the full state machine, Ponytail Reuse-First Ladder, unified execution adapters (`antigravity`, `claude-sdk`, `claude-cli`, `direct-api`, `mock`), deterministic Python gates (`gates/*.py`), and interactive control board (`npm run board`).
