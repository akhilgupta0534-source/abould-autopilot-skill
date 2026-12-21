import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { scrubSecrets } from "../events.ts";
import type { AutopilotConfig } from "../types.ts";

export function resolveControlDir(rawDir?: string, runDir?: string): string | null {
  const envOverride = process.env.ABOULD_OPS_CONTROL_DIR;
  if (envOverride && envOverride.trim()) {
    return envOverride.startsWith("~/")
      ? path.join(os.homedir(), envOverride.slice(2))
      : path.resolve(envOverride);
  }

  const trimmed = (rawDir ?? "").trim();
  if (trimmed && trimmed !== "auto" && trimmed !== "./runs/control") {
    return trimmed.startsWith("~/")
      ? path.join(os.homedir(), trimmed.slice(2))
      : path.resolve(trimmed);
  }

  // Auto-discover active abould-ops control directory before falling back to runDir/control
  const candidates = [
    path.join(os.homedir(), "Projects", "abould-ops", "control"),
    path.resolve(process.cwd(), "..", "abould-ops", "control"),
    path.resolve(process.cwd(), "..", "..", "abould-ops", "control"),
  ];
  const existing = candidates.find((p) => fs.existsSync(p));
  if (existing) return existing;

  return runDir ? path.join(runDir, "control") : path.resolve("./runs/control");
}

/**
 * Formats allow-listed run events into short human-readable WhatsApp control files
 * for the Abould Ops agent (control/wa-<ts>.send.json), scrubbing any secrets.
 */
export function dispatchWhatsAppNotification(
  runDir: string,
  config: AutopilotConfig,
  event: Record<string, unknown>,
): string | null {
  const wa = config.whatsapp;
  if (!wa?.notify_on?.length) return null;
  if (!wa.control_dir && !process.env.ABOULD_OPS_CONTROL_DIR) return null;

  const evType = String(event.type ?? "");
  if (!wa.notify_on.includes(evType as "human_wait" | "bug" | "stuck" | "release_ready")) {
    return null;
  }
  if (evType === "bug") {
    const sev = String(event.sev ?? "").toLowerCase();
    if (sev !== "critical" && sev !== "high") return null;
  }

  let message = "";
  if (evType === "human_wait") {
    message = `[${config.project}] Plan ready (${event.tasks ?? "?"} tasks). Approve on the live board?`;
  } else if (evType === "bug") {
    message = `[${config.project}] ${String(event.sev ?? "").toUpperCase()} bug ${event.id}: ${event.title ?? ""} -> routed to ${event.owner}`;
  } else if (evType === "stuck") {
    message = `[${config.project}] Item ${event.id ?? ""} failed ${event.loops ?? 3} loops and needs human review.`;
  } else if (evType === "release_ready") {
    message = `[${config.project}] QA verdict: ${event.verdict ?? "READY"}. Owner decision sheet & report ready for release approval.`;
  }

  if (!message) return null;

  const scrubbed = scrubSecrets(message).replace(/\+?\d[\d\s\-]{8,}\d/g, "[NUMBER_REDACTED]");

  const targetDir = resolveControlDir(wa.control_dir, runDir) ?? path.join(runDir, "control");
  fs.mkdirSync(targetDir, { recursive: true });
  const filename = `wa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.send.json`;
  const outPath = path.join(targetDir, filename);

  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        target: wa.target ?? { type: "group", to: "<project group>" },
        event_type: evType,
        message: scrubbed,
        created_at: new Date().toISOString(),
      },
      null,
      2,
    ),
    "utf-8",
  );
  return outPath;
}
