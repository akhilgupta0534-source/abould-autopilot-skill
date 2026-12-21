#!/bin/sh
# Installs personal-skills for Antigravity and Claude Code.
set -e

src="$(cd "$(dirname "$0")" && pwd)"

for dest in \
  "$HOME/.gemini/config/skills/personal-skills" \
  "$HOME/.agents/skills/personal-skills" \
  "$HOME/.claude/skills/personal-skills"; do
  mkdir -p "$dest"
  rm -rf "$dest/SKILL.md" "$dest/README.md" "$dest/references"
  cp "$src/SKILL.md" "$dest/SKILL.md"
  cp "$src/README.md" "$dest/README.md"
  cp -R "$src/references" "$dest/references"
done

echo "Installed personal-skills to ~/.gemini/config/skills, ~/.agents/skills, and ~/.claude/skills"
