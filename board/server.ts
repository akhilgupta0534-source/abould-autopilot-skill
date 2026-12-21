import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { computeMetrics, EventLogger } from "../src/events.ts";
import { runAutopilot } from "../src/orchestrator.ts";
import { loadState, saveState } from "../src/state.ts";
import type { BugRecord, GateResult, RunState, TaskItem } from "../src/types.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");

function safeReadJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf-8")) as T;
  } catch {
    return fallback;
  }
}

export function getRunSnapshot(runsDir: string, runId: string) {
  const runDir = path.join(runsDir, runId);
  if (!fs.existsSync(runDir)) return null;

  const state = safeReadJson<RunState | null>(path.join(runDir, "state.json"), null);
  const tasksDoc = safeReadJson<{ tasks: TaskItem[] }>(path.join(runDir, "tasks.json"), { tasks: [] });
  const bugsDir = path.join(runDir, "bugs");
  const bugs: BugRecord[] = [];
  if (fs.existsSync(bugsDir)) {
    for (const f of fs.readdirSync(bugsDir).sort()) {
      if (f.endsWith(".json")) {
        const b = safeReadJson<BugRecord | null>(path.join(bugsDir, f), null);
        if (b) bugs.push(b);
      }
    }
  }

  const gates: Record<string, GateResult> = {};
  for (const t of tasksDoc.tasks) {
    const gPath = path.join(runDir, "tasks", t.id, "gate.json");
    const g = safeReadJson<GateResult | null>(gPath, null);
    if (g) gates[t.id] = g;
  }

  const logger = new EventLogger(runDir);
  const events = logger.readAll();
  const metrics = computeMetrics(events);
  const decisionSheetPath = path.join(runDir, "qa", "decision-sheet.md");
  const decisionSheet = fs.existsSync(decisionSheetPath)
    ? fs.readFileSync(decisionSheetPath, "utf-8")
    : "";

  return { runId, state, tasks: tasksDoc.tasks, bugs, gates, events, metrics, decisionSheet };
}

export function listRuns(runsDir: string) {
  if (!fs.existsSync(runsDir)) return [];
  const entries = fs.readdirSync(runsDir, { withFileTypes: true }).filter((d) => d.isDirectory());
  const out = entries
    .map((d) => {
      const state = safeReadJson<RunState | null>(path.join(runsDir, d.name, "state.json"), null);
      const mtime = fs.statSync(path.join(runsDir, d.name)).mtimeMs;
      return { id: d.name, stage: state?.stage ?? "UNKNOWN", project: state?.project ?? d.name, mtime };
    })
    .sort((a, b) => b.mtime - a.mtime);
  return out;
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(json);
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk: Buffer) => {
      data += chunk.toString("utf-8");
      if (data.length > 1_000_000) reject(new Error("Payload too large"));
    });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

export function createBoardServer(runsDir = path.join(PROJECT_ROOT, "runs")): http.Server {
  fs.mkdirSync(runsDir, { recursive: true });
  const htmlPath = path.join(__dirname, "public", "index.html");

  return http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const pathname = url.pathname;

    if (req.method === "GET" && (pathname === "/" || pathname === "/index.html")) {
      if (!fs.existsSync(htmlPath)) {
        res.writeHead(404);
        res.end("Board HTML missing");
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(fs.readFileSync(htmlPath, "utf-8"));
      return;
    }

    if (req.method === "GET" && pathname === "/api/runs") {
      sendJson(res, 200, { runs: listRuns(runsDir) });
      return;
    }

    if (req.method === "GET" && pathname === "/api/state") {
      const runId = url.searchParams.get("run") || listRuns(runsDir)[0]?.id;
      if (!runId) {
        sendJson(res, 200, { runId: null, state: null, tasks: [], bugs: [], gates: {}, events: [], metrics: null });
        return;
      }
      const snap = getRunSnapshot(runsDir, runId);
      if (!snap) {
        sendJson(res, 404, { error: "Run not found" });
        return;
      }
      sendJson(res, 200, snap);
      return;
    }

    if (req.method === "GET" && pathname === "/api/events") {
      const runId = url.searchParams.get("run") || listRuns(runsDir)[0]?.id;
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });

      if (!runId || !fs.existsSync(path.join(runsDir, runId))) {
        res.write(`event: snapshot\ndata: ${JSON.stringify({ runId: null, events: [] })}\n\n`);
        const heartbeat = setInterval(() => res.write(": keepalive\n\n"), 5000);
        req.on("close", () => clearInterval(heartbeat));
        return;
      }

      const snap = getRunSnapshot(runsDir, runId);
      let sentCount = snap?.events.length ?? 0;
      let lastStateJson = JSON.stringify(snap?.state ?? null);
      res.write(`event: snapshot\ndata: ${JSON.stringify(snap)}\n\n`);

      const timer = setInterval(() => {
        const nextSnap = getRunSnapshot(runsDir, runId);
        if (!nextSnap) return;
        while (sentCount < nextSnap.events.length) {
          res.write(`event: run_event\ndata: ${JSON.stringify(nextSnap.events[sentCount])}\n\n`);
          sentCount += 1;
        }
        const nextStateJson = JSON.stringify(nextSnap.state ?? null);
        if (nextStateJson !== lastStateJson) {
          lastStateJson = nextStateJson;
          res.write(`event: snapshot\ndata: ${JSON.stringify(nextSnap)}\n\n`);
        }
      }, 300);

      req.on("close", () => clearInterval(timer));
      return;
    }

    const approveMatch = pathname.match(/^\/api\/runs\/([^/]+)\/approve$/);
    if (req.method === "POST" && approveMatch) {
      const runId = decodeURIComponent(approveMatch[1]);
      const runDir = path.join(runsDir, runId);
      if (!fs.existsSync(runDir)) {
        sendJson(res, 404, { error: "Run not found" });
        return;
      }
      fs.writeFileSync(path.join(runDir, "APPROVED"), new Date().toISOString(), "utf-8");
      try {
        const st = loadState(runDir);
        st.awaiting_human = null;
        saveState(runDir, st);
      } catch {
        // ignore if state not ready
      }
      sendJson(res, 200, { ok: true, runId });
      return;
    }

    const stopMatch = pathname.match(/^\/api\/runs\/([^/]+)\/stop$/);
    if (req.method === "POST" && stopMatch) {
      const runId = decodeURIComponent(stopMatch[1]);
      const runDir = path.join(runsDir, runId);
      if (!fs.existsSync(runDir)) {
        sendJson(res, 404, { error: "Run not found" });
        return;
      }
      fs.writeFileSync(path.join(runDir, "STOP"), `Requested from board at ${new Date().toISOString()}\n`, "utf-8");
      sendJson(res, 200, { ok: true, runId });
      return;
    }

    if (req.method === "POST" && pathname === "/api/runs/start") {
      try {
        const bodyRaw = await readBody(req);
        const body = bodyRaw ? (JSON.parse(bodyRaw) as { configPath?: string; prdPath?: string; autoApprove?: boolean }) : {};
        const configPath = body.configPath
          ? path.resolve(PROJECT_ROOT, body.configPath)
          : path.join(PROJECT_ROOT, "autopilot.yaml.example");
        const prdPath = body.prdPath
          ? path.resolve(PROJECT_ROOT, body.prdPath)
          : path.join(PROJECT_ROOT, "examples", "canteen-prd.md");

        // Launch orchestrator asynchronously so SSE immediately picks up the new run
        void runAutopilot({
          configPath,
          prdPath,
          runsBaseDir: runsDir,
          autoApprove: body.autoApprove ?? false,
          pollIntervalMs: 150,
        });
        sendJson(res, 202, { ok: true, message: "Autopilot run started" });
      } catch (err) {
        sendJson(res, 400, { error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    sendJson(res, 404, { error: "Not found" });
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT ?? 3400);
  const server = createBoardServer();
  server.listen(port, "127.0.0.1", () => {
    console.log(`[abould-board] Live telemetry board listening at http://127.0.0.1:${port}`);
  });
}
