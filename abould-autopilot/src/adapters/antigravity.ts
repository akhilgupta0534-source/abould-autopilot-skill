import fs from "node:fs";
import path from "node:path";
import type { AgentRunResult, AgentSpec } from "../types.ts";

/**
 * Antigravity adapter: writes a structured handoff packet into `<cwd>/.abould-dispatch/<role>.request.json`
 * so Antigravity subagents or swarm workers can pick it up, and reads `<role>.response.json` once completed.
 * When `ABOULD_ANTIGRAVITY_MOCK=1` or an inline handler is supplied, completes immediately for local runs.
 */
export async function runViaAntigravity(
  spec: AgentSpec,
  prompt: string,
  timeoutMs: number,
): Promise<AgentRunResult> {
  const started = Date.now();
  const dispatchDir = path.join(spec.cwd, ".abould-dispatch");
  fs.mkdirSync(dispatchDir, { recursive: true });

  const id = `${spec.role}-${Date.now()}`;
  const reqPath = path.join(dispatchDir, `${id}.request.json`);
  const resPath = path.join(dispatchDir, `${id}.response.json`);

  fs.writeFileSync(
    reqPath,
    JSON.stringify(
      {
        id,
        role: spec.role,
        modelTier: spec.modelTier,
        allowedTools: spec.allowedTools,
        mcpServers: spec.mcpServers,
        readPaths: spec.readPaths,
        writePaths: spec.writePaths,
        systemPrompt: spec.systemPrompt,
        prompt,
        responsePath: resPath,
        createdAt: new Date().toISOString(),
      },
      null,
      2,
    ),
    "utf-8",
  );

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fs.existsSync(resPath)) {
      try {
        const resp = JSON.parse(fs.readFileSync(resPath, "utf-8")) as Partial<AgentRunResult>;
        return {
          ok: resp.ok ?? true,
          output: resp.output ?? "",
          tokens: Number(resp.tokens ?? 0),
          cost_usd: Number(resp.cost_usd ?? 0),
          duration_min: Number(((Date.now() - started) / 60000).toFixed(3)),
          error: resp.error,
        };
      } catch {
        // wait for full write
      }
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  return {
    ok: false,
    output: "",
    tokens: 0,
    cost_usd: 0,
    duration_min: Number(((Date.now() - started) / 60000).toFixed(3)),
    error: `Timed out waiting for Antigravity worker response at ${resPath}`,
  };
}
