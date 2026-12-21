import fs from "node:fs";
import path from "node:path";

export type EventListener = (event: Record<string, unknown>) => void;

const SECRET_PATTERNS: RegExp[] = [
  /sk-ant-[A-Za-z0-9\-_]{16,}/g,
  /sk-(?:proj-|live-)?[A-Za-z0-9]{20,}/g,
  /(?:sk|rk)_live_[A-Za-z0-9]{16,}/g,
  /(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}/g,
  /AKIA[0-9A-Z]{16}/g,
  /AIza[0-9A-Za-z\-_]{30,}/g,
];

export function scrubSecrets(text: string): string {
  let out = text;
  for (const re of SECRET_PATTERNS) {
    out = out.replace(re, "[REDACTED]");
  }
  return out;
}

export function formatTimeHMS(date = new Date()): string {
  return date.toTimeString().slice(0, 8);
}

export class EventLogger {
  readonly filePath: string;
  private listeners = new Set<EventListener>();

  constructor(runDir: string) {
    this.filePath = path.join(runDir, "events.jsonl");
    fs.mkdirSync(runDir, { recursive: true });
    if (!fs.existsSync(this.filePath)) {
      fs.writeFileSync(this.filePath, "", "utf-8");
    }
  }

  subscribe(fn: EventListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(type: string, fields: Record<string, unknown> = {}): Record<string, unknown> {
    const rawEvent: Record<string, unknown> = {
      t: formatTimeHMS(),
      ts: new Date().toISOString(),
      type,
      ...fields,
    };
    const sanitized = JSON.parse(scrubSecrets(JSON.stringify(rawEvent))) as Record<string, unknown>;
    fs.appendFileSync(this.filePath, JSON.stringify(sanitized) + "\n", "utf-8");
    for (const listener of this.listeners) {
      listener(sanitized);
    }
    return sanitized;
  }

  readAll(): Array<Record<string, unknown>> {
    if (!fs.existsSync(this.filePath)) return [];
    const lines = fs.readFileSync(this.filePath, "utf-8").split(/\r?\n/).filter(Boolean);
    const out: Array<Record<string, unknown>> = [];
    for (const line of lines) {
      try {
        out.push(JSON.parse(line) as Record<string, unknown>);
      } catch {
        // Ignore malformed trailing line if mid-write
      }
    }
    return out;
  }
}

export interface RunMetrics {
  wall_clock_min: number;
  human_prompts: number;
  total_tokens: number;
  total_usd: number;
  tasks_done: number;
  bugs_found: number;
  bugs_fixed: number;
  estimated_human_min: number;
}

export function computeMetrics(events: Array<Record<string, unknown>>): RunMetrics {
  let firstTs = 0;
  let lastTs = 0;
  let humanPrompts = 0;
  let tokens = 0;
  let usd = 0;
  let tasksDone = 0;
  const bugsFound = new Set<string>();
  const bugsFixed = new Set<string>();

  for (const ev of events) {
    if (typeof ev.ts === "string") {
      const ms = Date.parse(ev.ts);
      if (!Number.isNaN(ms)) {
        if (!firstTs || ms < firstTs) firstTs = ms;
        if (ms > lastTs) lastTs = ms;
      }
    }
    if (ev.type === "human_ok") humanPrompts += 1;
    if (ev.type === "agent_done") {
      tokens += Number(ev.tokens ?? 0);
      usd += Number(ev.usd ?? 0);
      if (typeof ev.task === "string" && ev.task.startsWith("T")) tasksDone += 1;
    }
    if (ev.type === "bug" && typeof ev.id === "string") bugsFound.add(ev.id);
    if (ev.type === "bug_fixed" && typeof ev.id === "string") bugsFixed.add(ev.id);
  }

  const wallMin = firstTs && lastTs ? Math.max(0.1, Number(((lastTs - firstTs) / 60000).toFixed(2))) : 0;
  return {
    wall_clock_min: wallMin,
    human_prompts: humanPrompts,
    total_tokens: tokens,
    total_usd: Number(usd.toFixed(4)),
    tasks_done: tasksDone,
    bugs_found: bugsFound.size,
    bugs_fixed: bugsFixed.size,
    // Baseline: ~180 min manual design + dev + QA per small app task cluster
    estimated_human_min: Math.max(120, tasksDone * 45),
  };
}
