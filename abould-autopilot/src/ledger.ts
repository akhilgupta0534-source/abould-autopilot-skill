import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { scrubSecrets } from "./events.ts";

export interface LedgerEntry {
  run_id: string;
  started: string;
  project: string;
  adapter: string;
  stage: string;
  agent: string;
  task: string;
  cost_usd: number;
  turns: number;
  agent_min: number;
  tokens: number;
  reuse_pct: number;
  tests: string;
  level: string;
  model: string;
}

const CSV_HEADER = [
  "run_id",
  "started",
  "project",
  "adapter",
  "stage",
  "agent",
  "task",
  "cost_usd",
  "turns",
  "agent_min",
  "tokens",
  "reuse_pct",
  "tests",
  "level",
  "model",
].join(",");

export function getLedgerPath(customDir?: string): string {
  const dir = customDir || process.env.ABOULD_LEDGER_DIR || path.join(os.homedir(), ".config", "abould-autopilot");
  return path.join(dir, "ledger.csv");
}

function csvCell(val: string | number): string {
  const s = scrubSecrets(String(val)).replace(/[\r\n]+/g, " ");
  if (s.includes(",") || s.includes('"')) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export function appendLedgerEntry(entry: LedgerEntry, customDir?: string): string {
  const ledgerPath = getLedgerPath(customDir);
  fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });
  if (!fs.existsSync(ledgerPath)) {
    fs.writeFileSync(ledgerPath, CSV_HEADER + "\n", "utf-8");
  }
  const row = [
    csvCell(entry.run_id),
    csvCell(entry.started),
    csvCell(entry.project),
    csvCell(entry.adapter),
    csvCell(entry.stage),
    csvCell(entry.agent),
    csvCell(entry.task),
    entry.cost_usd.toFixed(4),
    entry.turns,
    entry.agent_min.toFixed(2),
    entry.tokens,
    Math.round(entry.reuse_pct),
    csvCell(entry.tests),
    csvCell(entry.level),
    csvCell(entry.model),
  ].join(",");

  // Atomic lock directory pattern inspired by Ponytail's ledger.js
  const lockDir = path.join(path.dirname(ledgerPath), ".ledger.lock");
  for (let attempt = 0; attempt < 25; attempt++) {
    try {
      fs.mkdirSync(lockDir);
      try {
        fs.appendFileSync(ledgerPath, row + "\n", "utf-8");
      } finally {
        fs.rmdirSync(lockDir);
      }
      return ledgerPath;
    } catch {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15);
    }
  }
  // Fallback direct append if lock was stale
  fs.appendFileSync(ledgerPath, row + "\n", "utf-8");
  return ledgerPath;
}

export function readLedgerEntries(customDir?: string): LedgerEntry[] {
  const ledgerPath = getLedgerPath(customDir);
  if (!fs.existsSync(ledgerPath)) return [];
  const lines = fs.readFileSync(ledgerPath, "utf-8").split(/\r?\n/).filter(Boolean);
  if (lines.length <= 1) return [];
  const headers = parseCsvLine(lines[0]);
  const out: LedgerEntry[] = [];
  for (const line of lines.slice(1)) {
    const cols = parseCsvLine(line);
    const map: Record<string, string> = {};
    headers.forEach((h, idx) => {
      map[h] = cols[idx] ?? "";
    });
    out.push({
      run_id: map.run_id ?? "",
      started: map.started ?? "",
      project: map.project ?? "",
      adapter: map.adapter ?? "mock",
      stage: map.stage ?? "",
      agent: map.agent ?? "",
      task: map.task ?? "",
      cost_usd: Number(map.cost_usd ?? 0),
      turns: Number(map.turns ?? 0),
      agent_min: Number(map.agent_min ?? 0),
      tokens: Number(map.tokens ?? 0),
      reuse_pct: Number(map.reuse_pct ?? 100),
      tests: map.tests ?? "",
      level: map.level ?? "full",
      model: map.model ?? "",
    });
  }
  return out;
}
