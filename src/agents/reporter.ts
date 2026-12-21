import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { scrubSecrets } from "../events.ts";
import type { AutopilotConfig } from "../types.ts";

function resolveControlDir(rawDir?: string): string | null {
  if (!rawDir) return null;
  if (rawDir.startsWith("~/")) {
    return path.join(os.homedir(), rawDir.slice(2));
  }
  return path.resolve(rawDir);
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
  if (!wa?.control_dir || !wa.notify_on?.length) return null;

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

  // Enforce strict PII/secret hygiene (strip phone numbers and secrets)
  const scrubbed = scrubSecrets(message).replace(/\+?\d[\d\s\-]{8,}\d/g, "[NUMBER_REDACTED]");

  const targetDir = resolveControlDir(wa.control_dir) ?? path.join(runDir, "control");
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
