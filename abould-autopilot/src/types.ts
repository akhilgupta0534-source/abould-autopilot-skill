export type StageName =
  | "INTAKE"
  | "PLAN"
  | "STACK"
  | "REQUIREMENTS"
  | "APPROVE"
  | "DESIGN_CONTRACT"
  | "BUILD"
  | "INTEGRATE"
  | "TEST"
  | "FIX"
  | "RELEASE"
  | "STOPPED"
  | "FAILED";

export type DevOwner = "frontend" | "backend" | "data";
export type AgentRole = "planner" | "designer" | "architect" | DevOwner | "integrator" | "tester" | "reporter";
export type ExecutionMode = "sdk" | "cli" | "antigravity" | "direct-api" | "mock";
export type IntensityLevel = "lite" | "full" | "ultra";
export type Severity = "critical" | "high" | "medium" | "low";
export type PlatformKind = "web" | "backend" | "flutter" | "react-native" | "android" | "ios";

export interface StackConfig {
  platforms?: PlatformKind[];
  frontend?: string;
  mobile?: string;
  backend?: string;
  database?: string;
  orm?: string;
  languages?: string[];
}

export interface QaConfig {
  target_url?: string;
  api_url?: string;
  android_build?: string;
  ios_build?: string;
  emulator_id?: string;
  simulator_id?: string;
  test_cmd?: string;
}

export interface McpServerConfig {
  type?: "stdio" | "http" | "sse";
  command?: string;
  args?: string[];
  url?: string;
  env?: Record<string, string>;
  headers?: Record<string, string>;
}

export interface BudgetConfig {
  max_parallel_dev_agents: number;
  max_turns_per_task: number;
  max_minutes_per_task: number;
  max_fix_loops_per_bug: number;
  max_total_loops: number;
  max_parallel_testers: number;
  max_usd_per_run: number;
  max_usd_design?: number;
  max_minutes_design?: number;
}

export interface AutopilotConfig {
  project: string;
  prd_path: string;
  execution_mode: ExecutionMode;
  level?: IntensityLevel;
  api_provider?: "anthropic" | "gemini" | "openai";
  design_dir?: string;
  brand_colour?: string;
  brand?: Record<string, string>;
  single_palette?: boolean;
  design_style_file?: string;
  brand_logo?: string;
  design?: { colour?: string; style?: string };
  ask_timeout_min?: number;
  stack?: StackConfig;
  stack_override?: Record<string, string>;
  required_env_keys?: string[];
  env_file?: string;
  qa?: QaConfig;
  mcp_servers?: Record<string, McpServerConfig>;
  budget: BudgetConfig;
  human_checkpoints: Array<"plan" | "design" | "release">;
  demo_mode?: {
    enabled?: boolean;
    auto_approve_plan_after_min?: number;
    preset_colour?: string;
    preset_style?: string;
    skip_design_if_prebaked?: boolean;
  };
  notify?: {
    webhook_url?: string;
    notify_on?: Array<"human_wait" | "bug" | "stuck" | "release_ready">;
  };
  whatsapp?: {
    control_dir?: string;
    notify_on?: Array<"human_wait" | "bug" | "stuck" | "release_ready">;
    target?: { type: "group" | "dm"; to: string };
  };
}

export interface TaskItem {
  id: string;
  title: string;
  owner: DevOwner;
  owns: string[];
  reqs: string[];
  depends_on: string[];
  screens?: string[];
  api?: string[];
  done_when: string[];
  verify?: string[];
  estimate_min?: number;
  status: "queued" | "in_progress" | "done" | "failed" | "blocked" | "parked";
  bug_id?: string;
  regression_test?: string;
}

export interface TasksDocument {
  project?: string;
  tasks: TaskItem[];
}

export interface TaskReport {
  task: string;
  agent: DevOwner;
  branch: string;
  commit: string;
  files_changed: string[];
  tests: Array<{ cmd: string; exit: number; log?: string }>;
  done_when: Array<{ item: string; ok: boolean; proof?: string }>;
  notes?: string;
  contract_change_needed: boolean;
  contract_change_reason?: string;
}

export interface BugRecord {
  id: string;
  finding: string;
  title?: string;
  severity: Severity;
  case?: string;
  case_ids?: string[];
  where: string;
  steps: string[];
  expected: string;
  actual: string;
  evidence: string[];
  suspect_files: string[];
  owner: DevOwner | "unclear";
  routing_reason?: string;
  regression_test?: string;
  loop: number;
  status: "sent" | "in_progress" | "fixed" | "confirmed_fixed" | "reopened" | "parked";
}

export interface GateCheck {
  name: string;
  ok: boolean;
  detail?: string;
}

export interface GateResult {
  gate: "plan" | "contract" | "task" | "build" | "release";
  target: string;
  pass: boolean;
  checks: GateCheck[];
  feedback: string;
}

export interface AgentStatusEntry {
  status: "idle" | "busy" | "done" | "failed";
  task?: string | null;
}

export interface RunState {
  run: string;
  project: string;
  stage: StageName;
  loop: number;
  started_at: string;
  updated_at: string;
  agents: Record<string, AgentStatusEntry>;
  tasks: Record<string, string>;
  bugs: Record<string, { owner: string; loops: number; severity: string; status?: string; title?: string }>;
  budget: { usd: number; minutes: number; tokens: number };
  awaiting_human: string | null;
  blocked: string | null;
  verdict?: string;
  task_attempts?: Record<string, number>;
  gateBlocks?: number;
  stack?: StackConfig;
}

export interface AgentRunResult {
  ok: boolean;
  output: string;
  tokens: number;
  cost_usd: number;
  duration_min: number;
  error?: string;
}

export interface AgentSpec {
  role: AgentRole;
  modelTier: "opus" | "sonnet" | "haiku" | "skill-default";
  allowedTools: string[];
  mcpServers: string[];
  cwd: string;
  readPaths: string[];
  writePaths: string[];
  systemPrompt: string;
  mcpOverrides?: Record<string, McpServerConfig>;
}
