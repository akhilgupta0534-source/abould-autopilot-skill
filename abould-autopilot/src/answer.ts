// Answer a waiting confirmation gate from the terminal:  npm run answer [-- <run-dir>]
// Handles: requirements (design choice / stack override), plan_approval, and design_approval.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { STYLES, readThemes } from "./designChoices.ts";
import { loadState, saveState } from "./state.ts";

const root = path.resolve(import.meta.dirname ?? ".", "..");
function waitingRuns(): string[] {
  const base = path.join(root, "runs");
  if (!fs.existsSync(base)) return [];
  return fs
    .readdirSync(base)
    .map((d) => path.join(base, d))
    .filter((d) => {
      if (fs.existsSync(path.join(d, "requirements-ask.md")) && !fs.existsSync(path.join(d, "REQUIREMENTS_DONE"))) {
        return true;
      }
      try {
        const st = loadState(d);
        return st.awaiting_human === "requirements" || st.awaiting_human === "plan_approval" || st.awaiting_human === "design_approval";
      } catch {
        return false;
      }
    });
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const run = process.argv[2] ? path.resolve(process.argv[2]) : waitingRuns().sort().pop();
if (!run) {
  rl.close();
  console.log("No run is waiting for an answer.");
  process.exit(0);
}

let waiting: string | null = null;
try {
  waiting = loadState(run).awaiting_human;
} catch {
  waiting = null;
}

if (waiting === "design_approval") {
  console.log(`Design ready for review in: ${path.join(run, "design")}`);
  console.log(`- Preview board: ${path.join(run, "design", "preview", "index.html")}`);
  console.log(`- Handoff: ${path.join(run, "design", "handoff.md")}`);
  const ok = (await rl.question("Approve complete design and start BUILD? (y/N): ")).trim().toLowerCase();
  rl.close();
  if (ok === "y" || ok === "yes") {
    fs.writeFileSync(path.join(run, "DESIGN_APPROVED"), new Date().toISOString());
    const st = loadState(run);
    st.awaiting_human = null;
    saveState(run, st);
    console.log("Approved. BUILD continues.");
  } else {
    console.log("Not approved. Edit design/ or create STOP to halt the run.");
  }
  process.exit(0);
}

if (waiting === "plan_approval") {
  console.log(`Plan ready for review in: ${path.join(run, "plan.md")}`);
  console.log(`Stack summary in: ${path.join(run, "stack.md")}`);
  const ok = (await rl.question("Approve plan and start DESIGN + CONTRACT? (y/N): ")).trim().toLowerCase();
  rl.close();
  if (ok === "y" || ok === "yes") {
    fs.writeFileSync(path.join(run, "APPROVED"), new Date().toISOString());
    const st = loadState(run);
    st.awaiting_human = null;
    saveState(run, st);
    console.log("Approved. DESIGN + CONTRACT continue.");
  } else {
    console.log("Not approved. Edit plan.md / stack-override.json or create STOP to halt the run.");
  }
  process.exit(0);
}

console.log(fs.readFileSync(path.join(run, "requirements-ask.md"), "utf-8"));
const themes = readThemes(run);
const colour = (await rl.question(`Colour (1-${themes.length || 6} for a theme, #RRGGBB for your own, Enter = auto): `)).trim();
const style = (await rl.question("Style (key or number 1-20, Enter = auto): ")).trim();
const stackChange = (await rl.question('Change the stack? JSON like {"mobile":"flutter"} or Enter to keep: ')).trim();
rl.close();
const styleKey = /^\d+$/.test(style) ? (STYLES[Number(style) - 1]?.key ?? "auto") : style || "auto";
const colourVal = /^[1-6]$/.test(colour) ? `theme-${colour}` : colour || "auto";
fs.writeFileSync(path.join(run, "design-choice.json"), JSON.stringify({ colour: colourVal, style: styleKey }, null, 2));
if (stackChange) fs.writeFileSync(path.join(run, "stack-override.json"), stackChange);
console.log("\nKeys: put them in the project's .env first (never paste them here). Anything missing is mocked and flagged.");
fs.writeFileSync(path.join(run, "REQUIREMENTS_DONE"), new Date().toISOString());
console.log("Done. The run continues.");
