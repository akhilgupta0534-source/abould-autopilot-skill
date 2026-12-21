import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { McpServerConfig } from "./types.ts";

const BUILTIN_MCP_DEFAULTS: Record<string, () => McpServerConfig> = {
  playwright: () => ({
    command: "npx",
    args: ["-y", "@playwright/mcp@latest"],
  }),
  figma: () => {
    if (process.env.FIGMA_ACCESS_TOKEN) {
      return {
        command: "npx",
        args: ["-y", "figma-developer-mcp", "--stdio"],
        env: { FIGMA_ACCESS_TOKEN: "${FIGMA_ACCESS_TOKEN}" },
      };
    }
    return {
      type: "http",
      url: process.env.FIGMA_MCP_URL || "https://mcp.figma.com/mcp",
    };
  },
};

function readClaudeMcpServers(cwd: string): Record<string, McpServerConfig> {
  const result: Record<string, McpServerConfig> = {};
  const claudeJson = path.join(os.homedir(), ".claude.json");
  if (!fs.existsSync(claudeJson)) return result;
  try {
    const parsed = JSON.parse(fs.readFileSync(claudeJson, "utf-8")) as {
      mcpServers?: Record<string, McpServerConfig>;
      projects?: Record<string, { mcpServers?: Record<string, McpServerConfig> }>;
    };
    Object.assign(result, parsed.mcpServers ?? {});
    const projMatch = parsed.projects?.[path.resolve(cwd)]?.mcpServers;
    if (projMatch) Object.assign(result, projMatch);
  } catch {
    // Ignore malformed user config
  }
  return result;
}

export function resolveMcpServers(
  requested: string[],
  cwd: string,
  overrides?: Record<string, McpServerConfig>,
): Record<string, McpServerConfig> {
  if (requested.length === 0) return {};
  const fromClaude = readClaudeMcpServers(cwd);
  const resolved: Record<string, McpServerConfig> = {};

  for (const name of requested) {
    if (overrides?.[name]) {
      resolved[name] = overrides[name];
      continue;
    }
    if (fromClaude[name]) {
      resolved[name] = fromClaude[name];
      continue;
    }
    // Match partial suffix/prefix like figma-mcp or playwright-mcp in ~/.claude.json
    const fuzzyKey = Object.keys(fromClaude).find((k) => k.toLowerCase().includes(name.toLowerCase()));
    if (fuzzyKey) {
      resolved[name] = fromClaude[fuzzyKey];
      continue;
    }
    const builtin = BUILTIN_MCP_DEFAULTS[name.toLowerCase()];
    if (builtin) {
      resolved[name] = builtin();
    }
  }
  return resolved;
}

export function writeMcpConfigFile(targetDir: string, role: string, servers: Record<string, McpServerConfig>): string | null {
  if (Object.keys(servers).length === 0) return null;
  fs.mkdirSync(targetDir, { recursive: true });
  const outPath = path.join(targetDir, `.abould-mcp-${role}.json`);
  fs.writeFileSync(outPath, JSON.stringify({ mcpServers: servers }, null, 2), "utf-8");
  return outPath;
}

const TOOL_ALIASES: Record<string, string> = {
  PlaywrightMCP: "mcp__playwright__*",
  FigmaMCP: "mcp__figma__*",
};

export function normalizeAllowedTools(allowedTools: string[], mcpServers: string[]): string[] {
  const out = new Set<string>();
  for (const t of allowedTools) {
    if (TOOL_ALIASES[t]) out.add(TOOL_ALIASES[t]);
    else out.add(t);
  }
  for (const srv of mcpServers) {
    out.add(`mcp__${srv}__*`);
  }
  return Array.from(out);
}
