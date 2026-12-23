import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HTML_PATH = path.join(__dirname, "public", "index.html");
const MAX_BODY_BYTES = 1024 * 1024; // 1 MiB

interface MockAgentState {
  status: string;
  task: string | null;
}

interface MockTask {
  id: string;
  title: string;
  owner: string;
  owns: string[];
  reqs: string[];
  status: string;
}

interface MockBug {
  id: string;
  finding: string;
  severity: string;
  status: string;
  owner: string;
  title: string;
  where: string;
}

interface MockDiff {
  stat: string;
  diff: string;
}

interface MockRunState {
  run: string;
  project: string;
  stage: string;
  loop: number;
  started_at: string;
  updated_at: string;
  awaiting_human: string | null;
  verdict: string | null;
  blocked: string | null;
  budget: { usd: number; minutes: number; tokens: number };
  agents: Record<string, MockAgentState>;
}

interface MockRun {
  runId: string;
  state: MockRunState;
  stageGates: Record<string, { gate: string; pass: boolean } | null>;
  metrics: { wall_clock_min: number; estimated_human_min: number; avg_reuse_pct: number };
  tasks: MockTask[];
  gates: Record<string, unknown>;
  taskCards: Record<string, string>;
  taskReports: Record<string, unknown>;
  taskLogs: Record<string, string>;
  bugs: MockBug[];
  diffs: Record<string, MockDiff>;
  planMd: string;
  decisionSheet: string;
  events: Array<Record<string, unknown>>;
}

interface MockSkill {
  id: string;
  name: string;
  description: string;
  category: string;
  existsLocally: boolean;
  installedClaude: boolean;
  installedAntigravity: boolean;
  hasHooks: boolean;
  agentsCount: number;
  doc: string;
}

interface MockAgent {
  name: string;
  source: string;
  installedClaude: boolean;
}

interface MockLedgerEntry {
  run_id: string;
  adapter: string;
  agent: string;
  task: string;
  reuse_pct: number;
  cost_usd: number;
}

interface MockEnv {
  tools: Record<string, boolean>;
  envKeys: Record<string, boolean>;
  mcpServers: string[];
  templates: string[];
}

interface MockStore {
  runs: Map<string, MockRun>;
  skills: MockSkill[];
  agents: MockAgent[];
  ledger: MockLedgerEntry[];
  env: MockEnv;
}

function buildDummyState(): MockStore {
  const runs = new Map<string, MockRun>();

  runs.set("campus-canteen-20261221-1945", {
    runId: "campus-canteen-20261221-1945",
    state: {
      run: "campus-canteen-20261221-1945",
      project: "campus-canteen",
      stage: "RELEASE",
      loop: 1,
      started_at: "2026-12-21T19:45:00Z",
      updated_at: "2026-12-21T20:03:00Z",
      awaiting_human: "release_approval",
      verdict: "READY",
      blocked: null,
      budget: { usd: 6.42, minutes: 18.4, tokens: 194500 },
      agents: {
        planner: { status: "done", task: "plan.md + 6 tasks" },
        designer: { status: "done", task: "abould-design (4.3/5)" },
        architect: { status: "done", task: "openapi + prisma" },
        frontend: { status: "done", task: "T05 orders + admin" },
        backend: { status: "done", task: "B01 status filter fix" },
        data: { status: "done", task: "T01 schema + seed" },
        integrator: { status: "done", task: "12-area review clean" },
        tester: { status: "done", task: "P0 100% pass (retest)" },
        reporter: { status: "done", task: "wa-release sent" },
      },
    },
    stageGates: {
      plan: { gate: "plan", pass: true },
      contract: { gate: "contract", pass: true },
      build: { gate: "build", pass: true },
    },
    metrics: { wall_clock_min: 18.4, estimated_human_min: 240, avg_reuse_pct: 94 },
    tasks: [
      { id: "T01", title: "Prisma schema, migrations & campus seed data", owner: "data", owns: ["prisma/**", "db/**", "package.json"], reqs: ["R8"], status: "done" },
      { id: "T02", title: "Student & staff auth endpoints with role guard", owner: "backend", owns: ["api/auth/**"], reqs: ["R1"], status: "done" },
      { id: "T03", title: "Menu catalog, cart checkout & order APIs", owner: "backend", owns: ["api/items/**", "api/orders/**", "api/health/**"], reqs: ["R2", "R3", "R4", "R6"], status: "done" },
      { id: "T04", title: "Design tokens, login & menu catalog UI", owner: "frontend", owns: ["web/app/page.tsx", "web/app/login/**", "web/components/**"], reqs: ["R1", "R2"], status: "done" },
      { id: "T05", title: "Cart, live order tracker & admin queue board", owner: "frontend", owns: ["web/app/orders/**", "web/app/admin/**"], reqs: ["R3", "R4", "R5", "R6", "R7"], status: "done" },
      { id: "B01", title: "Fix HIGH bug B01: Paid filter leaked pending orders", owner: "backend", owns: ["api/orders/list.ts"], reqs: ["R5"], status: "done" },
    ],
    gates: {
      T01: { gate: "task", pass: true, checks: [{ name: "schema_valid", ok: true }, { name: "owns_only", ok: true }, { name: "tests_rerun", ok: true }], diff_stats: { reuse_pct: 98 } },
      T02: { gate: "task", pass: true, checks: [{ name: "owns_only", ok: true }, { name: "no_skipped_tests", ok: true }, { name: "tests_rerun", ok: true }], diff_stats: { reuse_pct: 95 } },
      T03: { gate: "task", pass: true, checks: [{ name: "owns_only", ok: true }, { name: "no_skipped_tests", ok: true }, { name: "tests_rerun", ok: true }], diff_stats: { reuse_pct: 91 } },
      T04: { gate: "task", pass: true, checks: [{ name: "owns_only", ok: true }, { name: "tokens_applied", ok: true }, { name: "tests_rerun", ok: true }], diff_stats: { reuse_pct: 96 } },
      T05: { gate: "task", pass: true, checks: [{ name: "owns_only", ok: true }, { name: "no_skipped_tests", ok: true }, { name: "tests_rerun", ok: true }], diff_stats: { reuse_pct: 90 } },
      B01: { gate: "task", pass: true, checks: [{ name: "regression_test", ok: true }, { name: "owns_only", ok: true }, { name: "tests_rerun", ok: true }], diff_stats: { reuse_pct: 97 } },
    },
    taskCards: {
      T01: "## T01 · Prisma schema, migrations & campus seed data\nowner: data  est: 25 min\nGoal: Define User, MenuItem, Order models & seed 8 canteen items + demo accounts.\nDone when: npx prisma migrate dev && npm run seed pass cleanly.",
      T02: "## T02 · Student & staff auth endpoints\nowner: backend  est: 30 min\nGoal: POST /api/auth/login & /register with HTTP-only session cookie.",
      T03: "## T03 · Menu, order & health endpoints\nowner: backend  est: 40 min\nGoal: Implement OpenAPI operationIds listItems, createOrder, listOrders, updateOrderStatus, getHealth.",
      T04: "## T04 · Design tokens, login & menu UI\nowner: frontend  est: 35 min\nGoal: Apply design/tokens.json (#1C8A6A) with loading/empty/error states.",
      T05: "## T05 · Cart, tracker & admin queue\nowner: frontend  est: 40 min\nGoal: Interactive cart, live pickup status timeline, and one-click admin transitions.",
      B01: "## B01 · Fix HIGH bug: Paid filter leaked pending orders\nowner: backend  est: 20 min\nGoal: Filter Prisma query by req.query.status when supplied & pass qa/regression/F-ORD-001.spec.ts.",
    },
    taskReports: {
      T01: { task: "T01", agent: "data", branch: "wt/data", commit: "a91c4e2", files_changed: ["prisma/schema.prisma", "prisma/seed.ts"], tests: [{ cmd: "npm run test:seed", exit: 0 }], contract_change_needed: false },
      B01: { task: "B01", agent: "backend", branch: "wt/backend", commit: "e4f28a1", files_changed: ["api/orders/list.ts"], tests: [{ cmd: "npx playwright test qa/regression/F-ORD-001.spec.ts", exit: 0 }], contract_change_needed: false },
    },
    taskLogs: {
      T01: "[verify] prisma validate -> OK\n[verify] seeded 2 demo accounts + 8 menu items -> exit 0",
      B01: "[verify] Running 1 test using 1 worker\n  ✓ F-ORD-001: Paid filter returns only paid orders (412ms)\n1 passed",
    },
    bugs: [
      { id: "B01", finding: "F-ORD-001", severity: "high", status: "confirmed_fixed", owner: "backend", title: "GET /api/orders?status=paid returned pending orders", where: "/api/orders?status=paid" },
      { id: "B02", finding: "F-UI-004", severity: "medium", status: "confirmed_fixed", owner: "frontend", title: "Mobile cart badge clipped at 375px width", where: "/cart (375px)" },
    ],
    diffs: {
      frontend: { stat: "4 files changed, 218 insertions(+), 14 deletions(-)", diff: "diff --git a/web/app/orders/page.tsx b/web/app/orders/page.tsx\n+export default function OrdersPage() {\n+  // Uses design/tokens.json and live status filter\n+}" },
      backend: { stat: "3 files changed, 142 insertions(+), 9 deletions(-)", diff: "diff --git a/api/orders/list.ts b/api/orders/list.ts\n-  const orders = await prisma.order.findMany();\n+  const orders = await prisma.order.findMany({ where: status ? { status } : undefined });" },
      data: { stat: "2 files changed, 84 insertions(+)", diff: "diff --git a/prisma/schema.prisma b/prisma/schema.prisma\n+model Order { id String @id @default(cuid()) status String @default(\"pending\") }" },
    },
    planMd: "# Product & Engineering Plan — campus-canteen\n\n- **R1–R8**: 100% covered across T01–T05.\n- **Roles**: Student & Canteen Staff.\n- **Verdict**: READY FOR RELEASE.",
    decisionSheet: "# Owner Decision Sheet\n\n- **Verdict**: READY\n- **Production contacted**: 0\n- **P0 tested**: 100%\n- **Open Critical/High**: 0\n- **Visual Judge Score**: 4.3 / 5.0",
    events: [
      { t: "19:45:02", type: "stage", stage: "INTAKE", reqs: 8, stack: "nextjs + postgresql + prisma" },
      { t: "19:46:18", type: "gate", gate: "plan", pass: true, tasks: 5 },
      { t: "19:46:25", type: "human_ok", what: "plan_approval", mode: "board" },
      { t: "19:50:11", type: "agent_done", agent: "designer", avg_score: 4.3 },
      { t: "19:50:40", type: "gate", gate: "contract", pass: true },
      { t: "19:56:14", type: "agent_done", agent: "backend", task: "T03", reuse_pct: 91 },
      { t: "19:58:02", type: "gate", gate: "build", pass: true },
      { t: "19:59:50", type: "bug", id: "B01", sev: "high", owner: "backend" },
      { t: "20:01:44", type: "bug_fixed", id: "B01", confirmed: true },
      { t: "20:03:00", type: "release_ready", verdict: "READY" },
    ],
  });

  runs.set("fintech-wallet-flutter-20261221-2010", {
    runId: "fintech-wallet-flutter-20261221-2010",
    state: {
      run: "fintech-wallet-flutter-20261221-2010",
      project: "fintech-wallet-flutter",
      stage: "BUILD",
      loop: 0,
      started_at: "2026-12-21T20:10:00Z",
      updated_at: "2026-12-21T20:52:00Z",
      awaiting_human: null,
      verdict: null,
      blocked: null,
      budget: { usd: 3.15, minutes: 9.2, tokens: 98400 },
      agents: {
        planner: { status: "done", task: "plan.md (5 tasks)" },
        designer: { status: "done", task: "tokens + 8 screens" },
        architect: { status: "done", task: "firestore.rules + openapi" },
        frontend: { status: "busy", task: "T05 Transfer UI (Dart)" },
        backend: { status: "busy", task: "T03 Ledger Cloud Fn" },
        data: { status: "done", task: "T01 Firestore Rules" },
        integrator: { status: "idle", task: null },
        tester: { status: "idle", task: null },
        reporter: { status: "idle", task: null },
      },
    },
    stageGates: {
      plan: { gate: "plan", pass: true },
      contract: { gate: "contract", pass: true },
      build: null,
    },
    metrics: { wall_clock_min: 9.2, estimated_human_min: 180, avg_reuse_pct: 92 },
    tasks: [
      { id: "T01", title: "Firestore security rules & emulator seed", owner: "data", owns: ["firestore.rules", "firebase.json"], reqs: ["R1", "R5"], status: "done" },
      { id: "T02", title: "Firebase Auth phone/PIN verification function", owner: "backend", owns: ["functions/auth/**"], reqs: ["R1"], status: "done" },
      { id: "T03", title: "P2P transfer & idempotency Cloud Function", owner: "backend", owns: ["functions/transfers/**"], reqs: ["R2", "R3"], status: "in_progress" },
      { id: "T04", title: "Flutter wallet home & balance card", owner: "frontend", owns: ["lib/screens/home/**"], reqs: ["R2"], status: "parked" },
      { id: "T05", title: "Flutter transfer flow & receipt sheet", owner: "frontend", owns: ["lib/screens/transfer/**"], reqs: ["R3", "R4"], status: "in_progress" },
    ],
    gates: {
      T01: { gate: "task", pass: true, checks: [{ name: "schema_valid", ok: true }, { name: "owns_only", ok: true }], diff_stats: { reuse_pct: 96 } },
      T02: { gate: "task", pass: true, checks: [{ name: "owns_only", ok: true }, { name: "tests_rerun", ok: true }], diff_stats: { reuse_pct: 93 } },
      T04: { gate: "task", pass: false, checks: [{ name: "owns_only", ok: true }, { name: "tests_rerun", ok: false }], diff_stats: { reuse_pct: 87 }, feedback: "flutter test test/home_test.dart exited 1: overflow by 12px on 360dp width" },
    },
    taskCards: {
      T04: "## T04 · Flutter wallet home & balance card\nowner: frontend  est: 30 min\nGoal: Render wallet balance & quick actions from AppTokens.",
    },
    taskReports: {},
    taskLogs: {
      T04: "══╡ EXCEPTION CAUGHT BY RENDERING LIBRARY ╞══\nA RenderFlex overflowed by 12 pixels on the right.",
    },
    bugs: [],
    diffs: {
      frontend: { stat: "2 files changed, 114 insertions(+)", diff: "+class WalletHomeScreen extends StatelessWidget { ... }" },
      backend: { stat: "1 file changed, 76 insertions(+)", diff: "+export const createTransfer = onRequest(...);" },
      data: { stat: "1 file changed, 38 insertions(+)", diff: "+match /transfers/{id} { allow read: if request.auth != null; }" },
    },
    planMd: "# Flutter + Firebase Wallet Plan\n\n- Platforms: flutter, android, ios, backend\n- Emulator: emulator-5554",
    decisionSheet: "",
    events: [
      { t: "20:10:04", type: "stage", stage: "INTAKE", stack: "flutter + firebase" },
      { t: "20:12:30", type: "gate", gate: "contract", pass: true },
      { t: "20:15:10", type: "agent_start", agent: "frontend", task: "T04" },
      { t: "20:20:01", type: "stuck", id: "T04", owner: "frontend", loops: 3 },
    ],
  });

  runs.set("clinic-booking-20261221-1830", {
    runId: "clinic-booking-20261221-1830",
    state: {
      run: "clinic-booking-20261221-1830",
      project: "clinic-booking",
      stage: "APPROVE",
      loop: 0,
      started_at: "2026-12-21T18:30:00Z",
      updated_at: "2026-12-21T18:34:00Z",
      awaiting_human: "plan_approval",
      verdict: null,
      blocked: null,
      budget: { usd: 0.48, minutes: 2.1, tokens: 14200 },
      agents: {
        planner: { status: "done", task: "plan.md + 4 tasks" },
        designer: { status: "idle", task: null },
        architect: { status: "idle", task: null },
        frontend: { status: "idle", task: null },
        backend: { status: "idle", task: null },
        data: { status: "idle", task: null },
        integrator: { status: "idle", task: null },
        tester: { status: "idle", task: null },
        reporter: { status: "idle", task: null },
      },
    },
    stageGates: { plan: { gate: "plan", pass: true }, contract: null, build: null },
    metrics: { wall_clock_min: 2.1, estimated_human_min: 120, avg_reuse_pct: 100 },
    tasks: [
      { id: "T01", title: "Doctor & Appointment Prisma schema", owner: "data", owns: ["prisma/**"], reqs: ["R1"], status: "queued" },
      { id: "T02", title: "Slot availability & booking API", owner: "backend", owns: ["api/appointments/**"], reqs: ["R2", "R3"], status: "queued" },
      { id: "T03", title: "Patient booking & calendar UI", owner: "frontend", owns: ["web/app/book/**"], reqs: ["R2", "R3"], status: "queued" },
      { id: "T04", title: "Doctor daily schedule board", owner: "frontend", owns: ["web/app/doctor/**"], reqs: ["R4"], status: "queued" },
    ],
    gates: {},
    taskCards: {},
    taskReports: {},
    taskLogs: {},
    bugs: [],
    diffs: { frontend: { stat: "No diff yet", diff: "" }, backend: { stat: "No diff yet", diff: "" }, data: { stat: "No diff yet", diff: "" } },
    planMd: "# Clinic Booking Plan\n\nReady for Plan Approval checkpoint.",
    decisionSheet: "",
    events: [
      { t: "18:30:05", type: "stage", stage: "PLAN" },
      { t: "18:33:55", type: "human_wait", what: "plan_approval", tasks: 4 },
    ],
  });

  const skills: MockSkill[] = [
    { id: "abould-autopilot", name: "abould-autopilot", description: "State-machine orchestrator, parallel git-worktree agents, anti-cheat gates, Ponytail reuse discipline & live board.", category: "orchestrator", existsLocally: true, installedClaude: true, installedAntigravity: true, hasHooks: true, agentsCount: 7, doc: "# Abould Autopilot (v2.1)\n\nMock preview doc for abould-autopilot skill." },
    { id: "abould-autopilot-task-to-pr", name: "abould-autopilot-task-to-pr", description: "Fresh-eyes PR review loop (up to 10 rounds) with rejected-decision tracking and gate verification.", category: "workflow", existsLocally: true, installedClaude: true, installedAntigravity: true, hasHooks: false, agentsCount: 0, doc: "# Autopilot Task to PR\n\nMock preview doc." },
    { id: "abould-design", name: "abould-design", description: "Figma MCP design pipeline: tokens, components, visual & UX judges (3.7+ bar), and developer handoff.", category: "design", existsLocally: true, installedClaude: true, installedAntigravity: true, hasHooks: true, agentsCount: 7, doc: "# Abould Design\n\nMock preview doc." },
    { id: "abould-autotest", name: "abould-autotest", description: "Autonomous multi-agent QA across web, API, Flutter, and React Native with verified findings and PDF report.", category: "qa", existsLocally: true, installedClaude: true, installedAntigravity: true, hasHooks: false, agentsCount: 0, doc: "# Abould AutoTest (v2.10)\n\nMock preview doc." },
    { id: "personal-skills", name: "personal-skills", description: "Unified UI design & engineering ladder combining Abould-Design rigor and Ponytail reuse-first engineering.", category: "ui", existsLocally: true, installedClaude: true, installedAntigravity: true, hasHooks: false, agentsCount: 0, doc: "# Personal UI Skills\n\nMock preview doc." },
  ];

  const agents: MockAgent[] = [
    { name: "abould-autopilot-planner", source: "abould-autopilot", installedClaude: true },
    { name: "abould-autopilot-architect", source: "abould-autopilot", installedClaude: true },
    { name: "abould-autopilot-frontend", source: "abould-autopilot", installedClaude: true },
    { name: "abould-autopilot-backend", source: "abould-autopilot", installedClaude: true },
    { name: "abould-autopilot-data", source: "abould-autopilot", installedClaude: true },
    { name: "abould-autopilot-integrator", source: "abould-autopilot", installedClaude: true },
    { name: "abould-autopilot-reporter", source: "abould-autopilot", installedClaude: true },
    { name: "abould-product-planner", source: "abould-design", installedClaude: true },
    { name: "abould-visual-judge", source: "abould-design", installedClaude: true },
    { name: "abould-ux-judge", source: "abould-design", installedClaude: true },
  ];

  const ledger: MockLedgerEntry[] = [
    { run_id: "campus-canteen-20261221-1945", adapter: "cli", agent: "data", task: "T01", reuse_pct: 98, cost_usd: 0.85 },
    { run_id: "campus-canteen-20261221-1945", adapter: "cli", agent: "backend", task: "T02", reuse_pct: 95, cost_usd: 1.12 },
    { run_id: "campus-canteen-20261221-1945", adapter: "cli", agent: "backend", task: "T03", reuse_pct: 91, cost_usd: 1.48 },
    { run_id: "campus-canteen-20261221-1945", adapter: "cli", agent: "frontend", task: "T04", reuse_pct: 96, cost_usd: 1.24 },
    { run_id: "campus-canteen-20261221-1945", adapter: "cli", agent: "frontend", task: "T05", reuse_pct: 90, cost_usd: 1.31 },
    { run_id: "campus-canteen-20261221-1945", adapter: "cli", agent: "backend", task: "B01", reuse_pct: 97, cost_usd: 0.42 },
    { run_id: "fintech-wallet-flutter-20261221-2010", adapter: "cli", agent: "data", task: "T01", reuse_pct: 96, cost_usd: 0.72 },
    { run_id: "fintech-wallet-flutter-20261221-2010", adapter: "cli", agent: "backend", task: "T02", reuse_pct: 93, cost_usd: 1.05 },
    { run_id: "fintech-wallet-flutter-20261221-2010", adapter: "cli", agent: "frontend", task: "T04", reuse_pct: 87, cost_usd: 1.38 },
  ];

  const env: MockEnv = {
    tools: { node: true, python3: true, git: true, claude: true, claudeLoggedIn: true, flutter: true, adb: true, xcrun: true },
    envKeys: { ANTHROPIC_API_KEY: true, GEMINI_API_KEY: true, OPENAI_API_KEY: false, FIGMA_ACCESS_TOKEN: true, ABOULD_OPS_CONTROL_DIR: true },
    mcpServers: ["playwright", "figma"],
    templates: ["next-postgres", "flutter-firebase", "react-native-node"],
  };

  return { runs, skills, agents, ledger, env };
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const store = buildDummyState();

let cachedHtml: string | null = null;
try {
  cachedHtml = fs.readFileSync(HTML_PATH, "utf-8");
} catch (err) {
  console.error(`[abould-board-preview] Warning: failed to preload ${HTML_PATH}:`, err);
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new HttpError(400, `Malformed URL encoding: ${raw}`);
  }
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    req.on("data", (chunk: Buffer) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        settled = true;
        reject(new HttpError(413, `Request body exceeds ${MAX_BODY_BYTES} bytes`));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("error", (err: Error) => {
      if (settled) return;
      settled = true;
      reject(new HttpError(400, `Request stream error: ${err.message}`));
    });

    req.on("end", () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks).toString("utf-8"));
    });
  });
}

async function parseJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const raw = await readBody(req);
  if (!raw.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new HttpError(400, "JSON body must be an object");
    }
    return parsed as Record<string, unknown>;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, `Invalid JSON body: ${(err as Error).message}`);
  }
}

function createFreshRun(runId: string, project: string, autoApprove: boolean): MockRun {
  const now = new Date().toISOString();
  return {
    runId,
    state: {
      run: runId,
      project,
      stage: autoApprove ? "BUILD" : "APPROVE",
      loop: 0,
      started_at: now,
      updated_at: now,
      awaiting_human: autoApprove ? null : "plan_approval",
      verdict: null,
      blocked: null,
      budget: { usd: 0, minutes: 0, tokens: 0 },
      agents: {
        planner: { status: "done", task: "plan.md drafted" },
        designer: { status: "idle", task: null },
        architect: { status: "idle", task: null },
        frontend: { status: "idle", task: null },
        backend: { status: "idle", task: null },
        data: { status: "idle", task: null },
        integrator: { status: "idle", task: null },
        tester: { status: "idle", task: null },
        reporter: { status: "idle", task: null },
      },
    },
    stageGates: { plan: null, contract: null, build: null },
    metrics: { wall_clock_min: 0, estimated_human_min: 120, avg_reuse_pct: 100 },
    tasks: [],
    gates: {},
    taskCards: {},
    taskReports: {},
    taskLogs: {},
    bugs: [],
    diffs: {
      frontend: { stat: "No diff yet", diff: "" },
      backend: { stat: "No diff yet", diff: "" },
      data: { stat: "No diff yet", diff: "" },
    },
    planMd: `# Plan — ${project}\n\nInitialized preview run.`,
    decisionSheet: "",
    events: [{ t: now.slice(11, 19), type: "stage", stage: autoApprove ? "BUILD" : "APPROVE" }],
  };
}

function parsePort(raw: string | undefined, fallback = 3401): number {
  if (!raw || !raw.trim()) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 65535) {
    console.warn(`[abould-board-preview] Invalid PREVIEW_PORT="${raw}", falling back to ${fallback}`);
    return fallback;
  }
  return n;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const p = url.pathname;

    if (req.method === "GET" && (p === "/" || p === "/index.html")) {
      if (cachedHtml === null) {
        sendJson(res, 500, { error: "Preview HTML asset unavailable" });
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(cachedHtml);
      return;
    }

    if (req.method === "GET" && p === "/api/runs") {
      const list = Array.from(store.runs.values()).map((r) => ({
        id: r.runId,
        stage: r.state.stage,
        project: r.state.project,
        agents: r.state.agents,
        tasksTotal: r.tasks.length,
        tasksDone: r.tasks.filter((t) => t.status === "done").length,
      }));
      sendJson(res, 200, { runs: list });
      return;
    }

    if (req.method === "GET" && p === "/api/state") {
      const firstKey = store.runs.keys().next().value;
      const id = url.searchParams.get("run") || firstKey || "";
      const run = store.runs.get(id);
      sendJson(res, run ? 200 : 404, run ?? { error: "Run not found" });
      return;
    }

    if (req.method === "GET" && p === "/api/diff") {
      const firstKey = store.runs.keys().next().value;
      const id = url.searchParams.get("run") || firstKey || "";
      const owner = url.searchParams.get("owner") || "frontend";
      const run = store.runs.get(id);
      if (!run) {
        sendJson(res, 404, { error: "Run not found" });
        return;
      }
      const diff = Object.hasOwn(run.diffs, owner) ? run.diffs[owner] : { stat: "No diff", diff: "" };
      sendJson(res, 200, diff);
      return;
    }

    if (req.method === "GET" && p === "/api/skills") {
      sendJson(res, 200, { skills: store.skills, agents: store.agents });
      return;
    }

    if (req.method === "GET" && p === "/api/skills/doc") {
      const id = url.searchParams.get("id") || "";
      const found = store.skills.find((s) => s.id === id);
      sendJson(res, found ? 200 : 404, found ? { id, content: found.doc } : { error: "Not found" });
      return;
    }

    if (req.method === "POST" && p === "/api/skills/install") {
      const body = await parseJsonBody(req);
      const requestedIds: string[] = [];
      if (typeof body.id === "string" && body.id.trim()) requestedIds.push(body.id.trim());
      if (Array.isArray(body.ids)) {
        for (const item of body.ids) {
          if (typeof item === "string" && item.trim()) requestedIds.push(item.trim());
        }
      }
      const target = typeof body.target === "string" ? body.target.toLowerCase() : "all";
      const toUpdate = requestedIds.length > 0
        ? store.skills.filter((s) => requestedIds.includes(s.id))
        : store.skills;

      if (requestedIds.length > 0 && toUpdate.length === 0) {
        sendJson(res, 404, { error: `No matching skills found for: ${requestedIds.join(", ")}` });
        return;
      }

      for (const s of toUpdate) {
        if (target === "all" || target === "claude") s.installedClaude = true;
        if (target === "all" || target === "antigravity") s.installedAntigravity = true;
      }
      sendJson(res, 200, { ok: true, updated: toUpdate.map((s) => s.id), skills: store.skills, agents: store.agents });
      return;
    }

    if (req.method === "GET" && p === "/api/environment") {
      sendJson(res, 200, store.env);
      return;
    }

    if (req.method === "GET" && p === "/api/ledger") {
      sendJson(res, 200, { entries: store.ledger });
      return;
    }

    const taskMatch = p.match(/^\/api\/runs\/([^/]+)\/tasks\/([^/]+)\/status$/);
    if (req.method === "POST" && taskMatch) {
      const runId = safeDecode(taskMatch[1]);
      const taskId = safeDecode(taskMatch[2]);
      const run = store.runs.get(runId);
      if (!run) {
        sendJson(res, 404, { error: `Run not found: ${runId}` });
        return;
      }
      const task = run.tasks.find((t) => t.id === taskId);
      if (!task) {
        sendJson(res, 404, { error: `Task not found: ${taskId}` });
        return;
      }
      const body = await parseJsonBody(req);
      if (typeof body.status === "string" && body.status.trim()) task.status = body.status.trim();
      if (typeof body.owner === "string" && body.owner.trim()) task.owner = body.owner.trim();
      run.state.updated_at = new Date().toISOString();
      sendJson(res, 200, { ok: true, task });
      return;
    }

    const bugMatch = p.match(/^\/api\/runs\/([^/]+)\/bugs\/([^/]+)\/reroute$/);
    if (req.method === "POST" && bugMatch) {
      const runId = safeDecode(bugMatch[1]);
      const bugId = safeDecode(bugMatch[2]);
      const run = store.runs.get(runId);
      if (!run) {
        sendJson(res, 404, { error: `Run not found: ${runId}` });
        return;
      }
      const bug = run.bugs.find((b) => b.id === bugId);
      if (!bug) {
        sendJson(res, 404, { error: `Bug not found: ${bugId}` });
        return;
      }
      const body = await parseJsonBody(req);
      if (typeof body.owner !== "string" || !body.owner.trim()) {
        sendJson(res, 400, { error: "Missing required string field: owner" });
        return;
      }
      bug.owner = body.owner.trim();
      run.state.updated_at = new Date().toISOString();
      sendJson(res, 200, { ok: true, bug });
      return;
    }

    const approveMatch = p.match(/^\/api\/runs\/([^/]+)\/approve$/);
    if (req.method === "POST" && approveMatch) {
      const runId = safeDecode(approveMatch[1]);
      const run = store.runs.get(runId);
      if (!run) {
        sendJson(res, 404, { error: `Run not found: ${runId}` });
        return;
      }
      if (run.state.stage !== "APPROVE") {
        sendJson(res, 409, { error: `Cannot approve run in stage ${run.state.stage} (expected APPROVE)` });
        return;
      }
      run.state.awaiting_human = null;
      run.state.stage = "DESIGN_CONTRACT";
      run.state.updated_at = new Date().toISOString();
      sendJson(res, 200, { ok: true, stage: run.state.stage });
      return;
    }

    const releaseMatch = p.match(/^\/api\/runs\/([^/]+)\/release$/);
    if (req.method === "POST" && releaseMatch) {
      const runId = safeDecode(releaseMatch[1]);
      const run = store.runs.get(runId);
      if (!run) {
        sendJson(res, 404, { error: `Run not found: ${runId}` });
        return;
      }
      if (run.state.stage !== "RELEASE") {
        sendJson(res, 409, { error: `Cannot release run in stage ${run.state.stage} (expected RELEASE)` });
        return;
      }
      run.state.awaiting_human = null;
      run.state.stage = "RELEASED";
      run.state.updated_at = new Date().toISOString();
      sendJson(res, 200, { ok: true, stage: run.state.stage });
      return;
    }

    const stopMatch = p.match(/^\/api\/runs\/([^/]+)\/stop$/);
    if (req.method === "POST" && stopMatch) {
      const runId = safeDecode(stopMatch[1]);
      const run = store.runs.get(runId);
      if (!run) {
        sendJson(res, 404, { error: `Run not found: ${runId}` });
        return;
      }
      if (run.state.stage === "STOPPED" || run.state.stage === "RELEASED") {
        sendJson(res, 409, { error: `Cannot stop run in stage ${run.state.stage}` });
        return;
      }
      run.state.stage = "STOPPED";
      run.state.updated_at = new Date().toISOString();
      sendJson(res, 200, { ok: true, stage: run.state.stage });
      return;
    }

    const resumeMatch = p.match(/^\/api\/runs\/([^/]+)\/resume$/);
    if (req.method === "POST" && resumeMatch) {
      const runId = safeDecode(resumeMatch[1]);
      const run = store.runs.get(runId);
      if (!run) {
        sendJson(res, 404, { error: `Run not found: ${runId}` });
        return;
      }
      if (run.state.stage !== "STOPPED") {
        sendJson(res, 409, { error: `Cannot resume run in stage ${run.state.stage} (expected STOPPED)` });
        return;
      }
      run.state.stage = "BUILD";
      run.state.updated_at = new Date().toISOString();
      sendJson(res, 200, { ok: true, stage: run.state.stage });
      return;
    }

    if (req.method === "POST" && p === "/api/runs/start") {
      const body = await parseJsonBody(req);
      const rawProject = typeof body.project === "string" ? body.project.trim() : "preview-app";
      const project = rawProject.replace(/[^a-zA-Z0-9_-]/g, "-") || "preview-app";
      const suffix = `${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
      const runId = `${project}-${suffix}`;
      const autoApprove = Boolean(body.autoApprove);
      store.runs.set(runId, createFreshRun(runId, project, autoApprove));
      sendJson(res, 202, { ok: true, runId });
      return;
    }

    sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    if (err instanceof HttpError) {
      sendJson(res, err.status, { error: err.message });
      return;
    }
    console.error("[abould-board-preview] Unhandled request error:", err);
    sendJson(res, 500, { error: "Internal server error" });
  }
});

const PORT = parsePort(process.env.PREVIEW_PORT, 3401);
server.listen(PORT, "127.0.0.1", () => {
  console.log(`[abould-board-preview] Mock UI Preview listening at http://127.0.0.1:${PORT}`);
});
