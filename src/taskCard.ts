import fs from "node:fs";
import path from "node:path";
import type { BugRecord, TaskItem } from "./types.ts";

export function renderTaskCard(
  runDir: string,
  task: TaskItem,
  bug?: BugRecord,
): string {
  const taskDir = path.join(runDir, "tasks", task.id);
  fs.mkdirSync(taskDir, { recursive: true });

  const readFirst: string[] = [];
  if (task.owner === "frontend") {
    readFirst.push("design/screens.json", "design/tokens.json", "contracts/openapi.yaml", "web/lib/api.ts");
  } else if (task.owner === "backend") {
    readFirst.push("contracts/openapi.yaml", "contracts/schema.prisma", "plan.md");
  } else {
    readFirst.push("contracts/schema.prisma", "design/sample-data.json", "plan.md");
  }
  if (bug) {
    readFirst.unshift(`bugs/${bug.id}.json`, ...(bug.evidence ?? []), ...(bug.suspect_files ?? []));
  }

  const goal = bug
    ? `Fix ${bug.severity} bug ${bug.id}: ${bug.expected}`
    : `${task.title} (${(task.reqs ?? []).join(", ") || "core"})`;

  const doLines: string[] = [];
  if (bug) {
    doLines.push(`Reproduce & fix root cause of ${bug.finding} (${bug.actual}).`);
    if (bug.steps.length > 0) {
      doLines.push(`Steps: ${bug.steps.join(" -> ")}`);
    }
  } else {
    doLines.push(`Implement ${task.title} strictly matching the contract and design tokens.`);
    if (task.screens?.length) doLines.push(`Screens: ${task.screens.join(", ")}`);
    if (task.api?.length) doLines.push(`API operations: ${task.api.join(", ")}`);
  }

  const verifyCmds = (task.verify && task.verify.length > 0)
    ? task.verify
    : [`npm test -- ${task.id.toLowerCase()}`];

  const card = [
    `## ${task.id} · ${task.title}    owner: ${task.owner}  est: ${task.estimate_min ?? 30} min`,
    `Goal:       ${goal}`,
    `Read first: ${readFirst.join("; ")}`,
    `Do:         ${doLines.join(" ")}`,
    `Don't touch: anything outside ${task.owns.join(", ")}. Never edit contracts/ or another agent's folder.`,
    `Done when:  ${task.done_when.map((d, i) => `${i + 1}) ${d}`).join(" ")}`,
    `Verify:     ${verifyCmds.join(" && ")} (save output to tasks/${task.id}/test.log)`,
    `Report back: write tasks/${task.id}/report.json matching schemas/report.schema.json.`,
    `             If the contract is wrong, set contract_change_needed=true and stop. Do not work around it.`,
    "",
  ].join("\n");

  const cardPath = path.join(taskDir, "card.md");
  fs.writeFileSync(cardPath, card, "utf-8");
  return cardPath;
}
