import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { invokeAgent, loadPromptWithSafety } from "../agentRunner.ts";
import { formatStackSummary } from "../stack.ts";
import type { AgentRunResult, AgentSpec, AutopilotConfig } from "../types.ts";

export function resolveDesignSkillPath(rootDir: string): string | null {
  const candidates = [
    path.resolve(rootDir, "..", "Abould-Design", "SKILL.md"),
    path.join(os.homedir(), ".claude", "skills", "abould-design", "SKILL.md"),
    path.join(os.homedir(), ".gemini", "config", "skills", "abould-design", "SKILL.md"),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

export function buildDesignerSpec(rootDir: string, runDir: string, config?: AutopilotConfig): AgentSpec {
  const designDir = path.join(runDir, "design");
  const skillPath = resolveDesignSkillPath(rootDir);
  const skillHint = skillPath ? `Skill reference: ${skillPath}` : "Skill: abould-design";

  const baseSystem = [
    "Invoke the `abould-design` skill non-interactively.",
    skillHint,
    config?.stack ? `Target stack: ${formatStackSummary(config.stack)}.` : "",
    `Read ${path.join(runDir, "prd.md")} and ${path.join(runDir, "plan.md")}.`,
    `Write all outputs under ${designDir}/ including handoff.md, sample-data.json, tokens.json, and screens.json.`,
  ].filter(Boolean).join("\n");

  const safety = loadPromptWithSafety(rootDir, "safety_block.md");
  return {
    role: "designer",
    modelTier: "skill-default",
    allowedTools: ["Read", "Write", "Bash", "WebSearch", "Agent", "FigmaMCP"],
    mcpServers: ["figma"],
    mcpOverrides: config?.mcp_servers,
    cwd: runDir,
    readPaths: [path.join(runDir, "prd.md"), path.join(runDir, "plan.md")],
    writePaths: [
      path.join(designDir, "handoff.md"),
      path.join(designDir, "tokens.json"),
      path.join(designDir, "screens.json"),
      path.join(designDir, "sample-data.json"),
    ],
    systemPrompt: `${baseSystem}\n\n${safety}`,
  };
}

function copyDirRecursive(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDirRecursive(srcPath, destPath);
    else fs.copyFileSync(srcPath, destPath);
  }
}

export async function runDesigner(
  rootDir: string,
  runDir: string,
  config: AutopilotConfig,
): Promise<AgentRunResult> {
  const designDir = path.join(runDir, "design");
  fs.mkdirSync(path.join(designDir, "shots"), { recursive: true });

  if (config.design_dir && fs.existsSync(path.resolve(config.design_dir))) {
    copyDirRecursive(path.resolve(config.design_dir), designDir);
    return {
      ok: true,
      output: `Copied pre-built design artifacts from ${config.design_dir}`,
      tokens: 0,
      cost_usd: 0,
      duration_min: 0.01,
    };
  }

  const spec = buildDesignerSpec(rootDir, runDir, config);
  const colour = config.demo_mode?.preset_colour ?? config.brand_colour ?? "#1C8A6A";
  const style = config.demo_mode?.preset_style ?? "clean-cards";
  const prompt = [
    `Run abould-design non-interactively with preset colour "${colour}" and preset style "${style}".`,
    config.stack ? `Target stack: ${formatStackSummary(config.stack)}.` : "",
    `Input: ${path.join(runDir, "prd.md")} and ${path.join(runDir, "plan.md")}.`,
    `Export Figma variables to ${path.join(designDir, "tokens.json")} and screen map to ${path.join(designDir, "screens.json")}.`,
  ].filter(Boolean).join("\n");

  return invokeAgent(config.execution_mode, spec, prompt, {
    maxTurns: config.budget.max_turns_per_task,
    timeoutMin: Math.max(config.budget.max_minutes_per_task, 60),
    mockHandler: () => {
      const tokens = {
        brand: colour,
        style,
        light: {
          bg: "#F8FAF9",
          surface: "#FFFFFF",
          text: "#0F172A",
          muted: "#475569",
          primary: colour,
          border: "#E2E8F0",
        },
        dark: {
          bg: "#0B1110",
          surface: "#111A18",
          text: "#F8FAFC",
          muted: "#94A3B8",
          primary: colour,
          border: "#1E293B",
        },
        spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
        radius: { sm: 6, md: 10, lg: 14 },
      };

      const screens = {
        screens: [
          { name: "Login", nodeId: "1:10", route: "/login" },
          { name: "Menu", nodeId: "1:20", route: "/" },
          { name: "Cart", nodeId: "1:30", route: "/cart" },
          { name: "Orders", nodeId: "1:40", route: "/orders" },
          { name: "Admin", nodeId: "1:50", route: "/admin" },
        ],
      };

      const designState = {
        step: 14,
        auditErrors: 0,
        judges: {
          defect: { passStreak: 2 },
          visual: { passStreak: 2, average: 4.1 },
          ux: { passStreak: 2 },
        },
        openFindings: [],
        prototypeUrl: "https://www.figma.com/proto/mock-abould-autopilot",
      };

      fs.writeFileSync(path.join(designDir, "tokens.json"), JSON.stringify(tokens, null, 2), "utf-8");
      fs.writeFileSync(path.join(designDir, "screens.json"), JSON.stringify(screens, null, 2), "utf-8");
      fs.writeFileSync(path.join(designDir, "sample-data.json"), JSON.stringify({ items: [{ id: "m1", name: "Masala Chai", priceInr: 20 }] }, null, 2), "utf-8");
      fs.writeFileSync(path.join(designDir, "state.json"), JSON.stringify(designState, null, 2), "utf-8");
      fs.writeFileSync(path.join(designDir, "handoff.md"), `# Design Handoff\n\n- Brand: ${colour}\n- Style: ${style}\n- Visual Score: 4.1 / 5.0\n`, "utf-8");

      return { ok: true, output: "Designer produced tokens.json, screens.json, handoff.md", tokens: 2100, cost_usd: 0.04, duration_min: 0.04 };
    },
  });
}
