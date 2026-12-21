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
 * Dual-channel run notifications:
 * 1. Terminal + <run>/notifications.log + optional HTTPS webhook (`notify.webhook_url` / `AUTOPILOT_WEBHOOK_URL`)
 * 2. Optional `abould-ops` WhatsApp control files (`control/wa-*.send.json`) when `whatsapp` is configured.
 */
export function dispatchNotification(
  runDir: string,
  config: AutopilotConfig,
  event: Record<string, unknown>,
): string | null {
  const notifyOn = config.whatsapp?.notify_on ?? config.notify?.notify_on ?? ["human_wait", "bug", "stuck", "release_ready"];
  const evType = String(event.type ?? "");
  if (!notifyOn.includes(evType as "human_wait" | "bug" | "stuck" | "release_ready")) {
    return null;
  }
  if (evType === "bug") {
    const sev = String(event.sev ?? "").toLowerCase();
    if (sev !== "critical" && sev !== "high") return null;
  }

  let message = "";
  if (evType === "human_wait" && event.what === "requirements") {
    const missing = Array.isArray(event.missing) ? (event.missing as string[]).join(", ") : "";
    message = `[${config.project}] Need these before the build continues: ${missing}. Put them in ${event.env_file ?? ".env"} (never in chat), then create ${event.done_file ?? "REQUIREMENTS_DONE"} in the run folder.`;
  } else if (evType === "human_wait") {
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
  const line = `${new Date().toISOString()} [${evType}] ${scrubbed}`;
  const logPath = path.join(runDir, "notifications.log");
  fs.appendFileSync(logPath, line + "\n", "utf-8");
  console.log(`[autopilot] ${scrubbed}`);

  const webhook = config.notify?.webhook_url || process.env.AUTOPILOT_WEBHOOK_URL || "";
  if (webhook.startsWith("https://")) {
    fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: scrubbed, content: scrubbed, project: config.project, event_type: evType }),
    }).catch((err) => {
      fs.appendFileSync(logPath, `${new Date().toISOString()} [webhook_error] ${String(err).slice(0, 200)}\n`, "utf-8");
    });
  }

  const wa = config.whatsapp;
  if (wa?.control_dir || process.env.ABOULD_OPS_CONTROL_DIR) {
    const targetDir = resolveControlDir(wa?.control_dir, runDir) ?? path.join(runDir, "control");
    fs.mkdirSync(targetDir, { recursive: true });
    const filename = `wa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.send.json`;
    const outPath = path.join(targetDir, filename);
    fs.writeFileSync(
      outPath,
      JSON.stringify(
        {
          target: wa?.target ?? { type: "group", to: "<project group>" },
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

  return logPath;
}

export const dispatchWhatsAppNotification = dispatchNotification;
