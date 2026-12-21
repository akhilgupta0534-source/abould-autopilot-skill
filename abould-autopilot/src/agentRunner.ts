import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { runViaAntigravity } from "./adapters/antigravity.ts";
import { runViaDirectApi } from "./adapters/directApi.ts";
import { normalizeAllowedTools, resolveMcpServers, writeMcpConfigFile } from "./mcp.ts";
import type { AgentRunResult, AgentSpec, ExecutionMode } from "./types.ts";

const MODEL_MAP: Record<AgentSpec["modelTier"], string> = {
  opus: process.env.ABOULD_MODEL_OPUS ?? "claude-opus-4-1",
  sonnet: process.env.ABOULD_MODEL_SONNET ?? "claude-sonnet-4-5",
  haiku: process.env.ABOULD_MODEL_HAIKU ?? "claude-haiku-4-5",
  "skill-default": process.env.ABOULD_MODEL_SONNET ?? "claude-sonnet-4-5",
};

export function loadPromptWithSafety(rootDir: string, promptFile: string, vars: Record<string, string> = {}): string {
  const promptPath = path.join(rootDir, "prompts", promptFile);
  const safetyPath = path.join(rootDir, "prompts", "safety_block.md");
  let text = fs.existsSync(promptPath) ? fs.readFileSync(promptPath, "utf-8") : "";
  for (const [k, v] of Object.entries(vars)) {
    text = text.replaceAll(`{${k}}`, v);
  }
  if (fs.existsSync(safetyPath)) {
    text += "\n\n## SAFETY BLOCK\n" + fs.readFileSync(safetyPath, "utf-8");
  }
  return text;
}

export function buildCliArgs(
  spec: AgentSpec,
  prompt: string,
  maxTurns: number,
  mcpConfigPath?: string | null,
): string[] {
  const args = [
    "-p",
    prompt,
    "--output-format",
    "json",
    "--model",
    MODEL_MAP[spec.modelTier],
    "--max-turns",
    String(maxTurns),
    "--permission-mode",
    process.env.ABOULD_CLAUDE_PERMISSION_MODE ?? "acceptEdits",
  ];
  if (spec.systemPrompt.trim()) {
    args.push("--append-system-prompt", spec.systemPrompt);
  }
  const normalizedTools = normalizeAllowedTools(spec.allowedTools, spec.mcpServers);
  if (normalizedTools.length > 0) {
    args.push("--allowedTools", normalizedTools.join(","));
  }
  if (mcpConfigPath) {
    args.push("--mcp-config", mcpConfigPath);
  }
  return args;
}

async function runViaSdk(spec: AgentSpec, prompt: string, maxTurns: number, timeoutMs: number): Promise<AgentRunResult> {
  const started = Date.now();
  try {
    // Dynamic import so repo works even if @anthropic-ai/claude-agent-sdk is not installed
    const sdk = (await import("@anthropic-ai/claude-agent-sdk")) as {
      query?: (opts: Record<string, unknown>) => AsyncIterable<Record<string, unknown>>;
    };
    if (typeof sdk.query !== "function") {
      throw new Error("Claude Agent SDK query() function not found");
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let output = "";
    let tokens = 0;
    let costUsd = 0;
    const mcpServers = resolveMcpServers(spec.mcpServers, spec.cwd, spec.mcpOverrides);
    const allowedTools = normalizeAllowedTools(spec.allowedTools, spec.mcpServers);

    try {
      for await (const msg of sdk.query({
        prompt,
        options: {
          cwd: spec.cwd,
          model: MODEL_MAP[spec.modelTier],
          systemPrompt: spec.systemPrompt,
          allowedTools,
          ...(Object.keys(mcpServers).length > 0 ? { mcpServers } : {}),
          maxTurns,
          abortController: controller,
        },
      })) {
        if (msg.type === "result") {
          output = String(msg.result ?? output);
          const usage = (msg.usage as Record<string, number> | undefined) ?? {};
          tokens = Number(usage.input_tokens ?? 0) + Number(usage.output_tokens ?? 0);
          costUsd = Number(msg.total_cost_usd ?? 0);
        }
      }
    } finally {
      clearTimeout(timer);
    }

    return {
      ok: true,
      output,
      tokens,
      cost_usd: costUsd,
      duration_min: Number(((Date.now() - started) / 60000).toFixed(3)),
    };
  } catch (err) {
    return {
      ok: false,
      output: "",
      tokens: 0,
      cost_usd: 0,
      duration_min: Number(((Date.now() - started) / 60000).toFixed(3)),
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function runViaCli(spec: AgentSpec, prompt: string, maxTurns: number, timeoutMs: number): Promise<AgentRunResult> {
  const started = Date.now();
  const mcpServers = resolveMcpServers(spec.mcpServers, spec.cwd, spec.mcpOverrides);
  const mcpConfigPath = writeMcpConfigFile(spec.cwd, spec.role, mcpServers);
  const args = buildCliArgs(spec, prompt, maxTurns, mcpConfigPath);

  return new Promise((resolve) => {
    const child = spawn("claude", args, {
      cwd: spec.cwd,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, CI: "true" },
    });

    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
    }, timeoutMs);

    child.stdout.on("data", (d: Buffer) => {
      stdout += d.toString("utf-8");
    });
    child.stderr.on("data", (d: Buffer) => {
      stderr += d.toString("utf-8");
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({
        ok: false,
        output: "",
        tokens: 0,
        cost_usd: 0,
        duration_min: Number(((Date.now() - started) / 60000).toFixed(3)),
        error: err.message,
      });
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      let tokens = 0;
      let costUsd = 0;
      let resultText = stdout;
      let isError = false;
      try {
        const parsed = JSON.parse(stdout) as Record<string, unknown>;
        resultText = String(parsed.result ?? stdout);
        isError = parsed.is_error === true;
        const usage = (parsed.usage as Record<string, number> | undefined) ?? {};
        tokens = Number(usage.input_tokens ?? 0) + Number(usage.output_tokens ?? 0);
        costUsd = Number(parsed.total_cost_usd ?? 0);
      } catch {
        // plain output fallback
      }
      const ok = code === 0 && !isError;
      resolve({
        ok,
        output: resultText,
        tokens,
        cost_usd: costUsd,
        duration_min: Number(((Date.now() - started) / 60000).toFixed(3)),
        error: ok ? undefined : stderr || resultText || `claude exited ${code}`,
      });
    });
  });
}

export async function invokeAgent(
  mode: ExecutionMode,
  spec: AgentSpec,
  prompt: string,
  options: { maxTurns: number; timeoutMin: number; mockHandler?: () => Promise<AgentRunResult> | AgentRunResult },
): Promise<AgentRunResult> {
  if (mode === "mock") {
    if (options.mockHandler) {
      return await options.mockHandler();
    }
    return { ok: true, output: `[mock] ${spec.role} completed`, tokens: 1200, cost_usd: 0.01, duration_min: 0.02 };
  }
  const timeoutMs = Math.max(10_000, options.timeoutMin * 60_000);
  if (mode === "sdk") {
    return runViaSdk(spec, prompt, options.maxTurns, timeoutMs);
  }
  if (mode === "antigravity") {
    return runViaAntigravity(spec, prompt, timeoutMs);
  }
  if (mode === "direct-api") {
    return runViaDirectApi(spec, prompt, timeoutMs);
  }
  return runViaCli(spec, prompt, options.maxTurns, timeoutMs);
}
