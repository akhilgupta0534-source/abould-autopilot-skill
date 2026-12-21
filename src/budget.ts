import fs from "node:fs";
import path from "node:path";
import type { BudgetConfig, RunState } from "./types.ts";

export interface BudgetCheckResult {
  ok: boolean;
  reason?: string;
}

export function isStopRequested(runDir: string): boolean {
  return fs.existsSync(path.join(runDir, "STOP"));
}

export function checkBudgetAndStop(
  runDir: string,
  state: RunState,
  caps: BudgetConfig,
): BudgetCheckResult {
  if (isStopRequested(runDir)) {
    return { ok: false, reason: "Kill switch STOP file detected in run folder" };
  }
  if (state.budget.usd >= caps.max_usd_per_run) {
    return {
      ok: false,
      reason: `Budget cap reached: $${state.budget.usd.toFixed(2)} >= $${caps.max_usd_per_run}`,
    };
  }
  if (state.loop > caps.max_total_loops) {
    return {
      ok: false,
      reason: `Max total fix loops exceeded (${state.loop} > ${caps.max_total_loops})`,
    };
  }
  return { ok: true };
}

export function recordSpend(
  state: RunState,
  tokens: number,
  usd: number,
  minutes: number,
): void {
  state.budget.tokens = (state.budget.tokens ?? 0) + Math.max(0, Math.round(tokens));
  state.budget.usd = Number(((state.budget.usd ?? 0) + Math.max(0, usd)).toFixed(4));
  state.budget.minutes = Number(((state.budget.minutes ?? 0) + Math.max(0, minutes)).toFixed(2));
}
