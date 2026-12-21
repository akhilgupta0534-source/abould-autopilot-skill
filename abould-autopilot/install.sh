#!/bin/sh
# Installs abould-autopilot skills, sibling skills (abould-design, abould-autotest, personal-skills),
# subagents, hooks, and rules for Claude Code & Antigravity.
set -e

src="$(cd "$(dirname "$0")" && pwd)"
claude_skill_dest="$HOME/.claude/skills/abould-autopilot"
claude_pr_skill_dest="$HOME/.claude/skills/abould-autopilot-task-to-pr"
claude_agent_dest="$HOME/.claude/agents"

mkdir -p "$claude_skill_dest" "$claude_pr_skill_dest" "$claude_agent_dest"

for item in SKILL.md README.md AGENTS.md references prompts schemas gates scripts hooks; do
  if [ -e "$src/$item" ]; then
    rm -rf "$claude_skill_dest/$item"
    cp -R "$src/$item" "$claude_skill_dest/$item"
  fi
done

cp "$src/skills/abould-autopilot-task-to-pr/SKILL.md" "$claude_pr_skill_dest/SKILL.md"

if [ -d "$src/../personal-skills" ]; then
  sh "$src/../personal-skills/install.sh"
fi

# Install sibling Abould-Design if present
if [ -d "$src/../Abould-Design" ] && [ -f "$src/../Abould-Design/SKILL.md" ]; then
  design_dest="$HOME/.claude/skills/abould-design"
  mkdir -p "$design_dest"
  cp -R "$src/../Abould-Design/." "$design_dest/"
  rm -rf "$design_dest/.git"
  for f in "$src/../Abould-Design"/agents/abould-*.md; do
    [ -e "$f" ] && cp "$f" "$claude_agent_dest/"
  done
  echo "Installed abould-design to $design_dest"
fi

# Install sibling Abould-QA-Skill (abould-autotest) if present
if [ -d "$src/../Abould-QA-Skill/abould-autotest" ] && [ -f "$src/../Abould-QA-Skill/abould-autotest/SKILL.md" ]; then
  qa_dest="$HOME/.claude/skills/abould-autotest"
  mkdir -p "$qa_dest"
  cp -R "$src/../Abould-QA-Skill/abould-autotest/." "$qa_dest/"
  echo "Installed abould-autotest to $qa_dest"
fi

for f in "$src"/agents/abould-autopilot-*.md; do
  [ -e "$f" ] && cp "$f" "$claude_agent_dest/"
done

chmod +x "$claude_skill_dest/scripts/stop-gate.sh" "$claude_skill_dest/hooks/autopilot-statusline.sh" 2>/dev/null || true

if [ -d "$HOME/.gemini/config/skills" ]; then
  gemini_skill_dest="$HOME/.gemini/config/skills/abould-autopilot"
  gemini_pr_dest="$HOME/.gemini/config/skills/abould-autopilot-task-to-pr"
  mkdir -p "$gemini_skill_dest" "$gemini_pr_dest"
  for item in SKILL.md README.md AGENTS.md references prompts schemas gates scripts hooks; do
    if [ -e "$src/$item" ]; then
      rm -rf "$gemini_skill_dest/$item"
      cp -R "$src/$item" "$gemini_skill_dest/$item"
    fi
  done
  cp "$src/skills/abould-autopilot-task-to-pr/SKILL.md" "$gemini_pr_dest/SKILL.md"

  if [ -d "$src/../Abould-Design" ] && [ -f "$src/../Abould-Design/SKILL.md" ]; then
    g_design="$HOME/.gemini/config/skills/abould-design"
    mkdir -p "$g_design"
    cp -R "$src/../Abould-Design/." "$g_design/"
    rm -rf "$g_design/.git"
  fi
  if [ -d "$src/../Abould-QA-Skill/abould-autotest" ] && [ -f "$src/../Abould-QA-Skill/abould-autotest/SKILL.md" ]; then
    g_qa="$HOME/.gemini/config/skills/abould-autotest"
    mkdir -p "$g_qa"
    cp -R "$src/../Abould-QA-Skill/abould-autotest/." "$g_qa/"
  fi
  echo "Installed Antigravity skills to $HOME/.gemini/config/skills"
fi

echo "Installed abould-autopilot skills to $claude_skill_dest and $claude_pr_skill_dest"
echo "Installed subagents to $claude_agent_dest"
