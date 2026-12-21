#!/bin/sh
# Installs the abould-autopilot skill and its subagents for Claude Code and Antigravity.
set -e

src="$(cd "$(dirname "$0")" && pwd)"
claude_skill_dest="$HOME/.claude/skills/abould-autopilot"
claude_agent_dest="$HOME/.claude/agents"

mkdir -p "$claude_skill_dest" "$claude_agent_dest"

for item in SKILL.md README.md references prompts schemas gates scripts; do
  if [ -e "$src/$item" ]; then
    rm -rf "$claude_skill_dest/$item"
    cp -R "$src/$item" "$claude_skill_dest/$item"
  fi
done

for f in "$src"/agents/abould-autopilot-*.md; do
  [ -e "$f" ] && cp "$f" "$claude_agent_dest/"
done

chmod +x "$claude_skill_dest/scripts/stop-gate.sh" 2>/dev/null || true

if [ -d "$HOME/.gemini/config/skills" ]; then
  gemini_skill_dest="$HOME/.gemini/config/skills/abould-autopilot"
  mkdir -p "$gemini_skill_dest"
  for item in SKILL.md README.md references prompts schemas gates scripts; do
    if [ -e "$src/$item" ]; then
      rm -rf "$gemini_skill_dest/$item"
      cp -R "$src/$item" "$gemini_skill_dest/$item"
    fi
  done
  echo "Installed Antigravity skill copy to $gemini_skill_dest"
fi

echo "Installed abould-autopilot skill to $claude_skill_dest"
echo "Installed subagents to $claude_agent_dest"
