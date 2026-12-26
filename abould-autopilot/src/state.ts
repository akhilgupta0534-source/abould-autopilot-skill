import fs from "node:fs";
import path from "node:path";
import type { RunState, StageName } from "./types.ts";

export function formatRunId(project: string, date = new Date()): string {
  const safe = project.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || "app";
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
  return `${safe}-${stamp}`;
}

export function createInitialState(runId: string, project: string): RunState {
  const now = new Date().toISOString();
  return {
    run: runId,
    project,
    stage: "INTAKE",
    loop: 0,
    started_at: now,
    updated_at: now,
    agents: {
      planner: { status: "idle", task: null },
      designer: { status: "idle", task: null },
      architect: { status: "idle", task: null },
      frontend: { status: "idle", task: null },
      backend: { status: "idle", task: null },
      data: { status: "idle", task: null },
      integrator: { status: "idle", task: null },
      tester: { status: "idle", task: null },
      reporter: { status: "idle", task: null },
    },
    tasks: {},
    bugs: {},
    budget: { usd: 0, minutes: 0, tokens: 0 },
    awaiting_human: null,
    blocked: null,
    task_attempts: {},
  };
}

export function saveState(runDir: string, state: RunState): void {
  state.updated_at = new Date().toISOString();
  fs.mkdirSync(runDir, { recursive: true });
  const target = path.join(runDir, "state.json");
  const tmp = path.join(runDir, `state.json.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), "utf-8");
  fs.renameSync(tmp, target);
}

export function loadState(runDir: string): RunState {
  const p = path.join(runDir, "state.json");
  if (!fs.existsSync(p)) {
    throw new Error(`state.json not found in ${runDir}`);
  }
  return JSON.parse(fs.readFileSync(p, "utf-8")) as RunState;
}

export function setStage(runDir: string, state: RunState, stage: StageName): void {
  state.stage = stage;
  saveState(runDir, state);
}

/**
 * Ensures PRD text has explicit requirement IDs R1..Rn so Planner & gate_plan.py can track 100% coverage.
 */
export function normalizePrdWithReqIds(rawPrd: string): { text: string; reqIds: string[] } {
  const existing = Array.from(new Set(rawPrd.match(/\bR\d+\b/g) ?? []));
  if (existing.length > 0) {
    return { text: rawPrd, reqIds: existing };
  }
  const lines = rawPrd.split(/\r?\n/);
  const out: string[] = [];
  const reqIds: string[] = [];
  let counter = 1;
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^[-*]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      const id = `R${counter++}`;
      reqIds.push(id);
      const body = trimmed.replace(/^(?:[-*]|\d+\.)\s+/, "");
      out.push(`- **${id}**: ${body}`);
    } else {
      out.push(line);
    }
  }
  if (reqIds.length === 0) {
    reqIds.push("R1");
    out.push("\n- **R1**: Core product flow from PRD.");
  }
  return { text: out.join("\n"), reqIds };
}
