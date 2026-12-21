import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { McpServerConfig } from "./types.ts";

const BUILTIN_MCP_DEFAULTS: Record<string, () => McpServerConfig | null> = {
  playwright: () => ({
    command: "npx",
    args: ["-y", "@playwright/mcp@latest", "--headless"],
  }),
  figma: () => {
    if (process.env.ABOULD_FIGMA_MCP_URL) {
      return {
        type: "http",
        url: process.env.ABOULD_FIGMA_MCP_URL,
      };
    }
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

function readJsonMcpFile(filePath: string, cwd?: string): Record<string, McpServerConfig> {
  const result: Record<string, McpServerConfig> = {};
  if (!fs.existsSync(filePath)) return result;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf-8")) as {
      mcpServers?: Record<string, McpServerConfig>;
      projects?: Record<string, { mcpServers?: Record<string, McpServerConfig> }>;
    };
    Object.assign(result, parsed.mcpServers ?? {});
    if (cwd) {
      const projMatch = parsed.projects?.[path.resolve(cwd)]?.mcpServers;
      if (projMatch) Object.assign(result, projMatch);
    }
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
  const fromClaude = readJsonMcpFile(path.join(os.homedir(), ".claude.json"), cwd);
  const fromAutopilot = readJsonMcpFile(path.join(os.homedir(), ".config", "abould-autopilot", "mcp.json"));
  const mergedUser = { ...fromClaude, ...fromAutopilot };
  const resolved: Record<string, McpServerConfig> = {};

  for (const name of requested) {
    if (overrides?.[name]) {
      resolved[name] = overrides[name];
      continue;
    }
    if (mergedUser[name]) {
      resolved[name] = mergedUser[name];
      continue;
    }
    const fuzzyKey = Object.keys(mergedUser).find((k) => k.toLowerCase().includes(name.toLowerCase()));
    if (fuzzyKey) {
      resolved[name] = mergedUser[fuzzyKey];
      continue;
    }
    const builtin = BUILTIN_MCP_DEFAULTS[name.toLowerCase()];
    const cfg = builtin ? builtin() : null;
    if (cfg) {
      resolved[name] = cfg;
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
