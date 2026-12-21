import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { DevOwner } from "./types.ts";

export const AGENT_PORTS: Record<DevOwner | "integration" | "mock", number> = {
  integration: 3000,
  frontend: 3101,
  backend: 3201,
  data: 3301,
  mock: 4010,
};

export const MERGE_ORDER: DevOwner[] = ["data", "backend", "frontend"];

function git(cwd: string, args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

export function initGitRepoIfNeeded(repoDir: string): string {
  fs.mkdirSync(repoDir, { recursive: true });
  if (!fs.existsSync(path.join(repoDir, ".git"))) {
    git(repoDir, ["init", "-b", "main"]);
    git(repoDir, ["config", "user.name", "Abould Autopilot"]);
    git(repoDir, ["config", "user.email", "autopilot@abould.local"]);
  }
  const hasCommit = (() => {
    try {
      git(repoDir, ["rev-parse", "HEAD"]);
      return true;
    } catch {
      return false;
    }
  })();

  if (!hasCommit) {
    const readme = path.join(repoDir, "README.md");
    if (!fs.existsSync(readme)) {
      fs.writeFileSync(readme, "# Abould Autopilot Product Repo\n", "utf-8");
    }
    git(repoDir, ["add", "-A"]);
    git(repoDir, ["commit", "-m", "chore: initial scaffold commit"]);
  }
  return git(repoDir, ["rev-parse", "HEAD"]);
}

export function createAgentWorktrees(
  runDir: string,
  repoDir: string,
  owners: DevOwner[] = ["frontend", "backend", "data"],
): Record<DevOwner, string> {
  const baseSha = initGitRepoIfNeeded(repoDir);
  const wtRoot = path.join(runDir, "repo-wt");
  fs.mkdirSync(wtRoot, { recursive: true });

  const worktrees = {} as Record<DevOwner, string>;
  for (const owner of owners) {
    const wtPath = path.join(wtRoot, owner);
    const branch = `wt/${owner}`;
    worktrees[owner] = wtPath;
    if (fs.existsSync(wtPath)) {
      continue;
    }
    try {
      git(repoDir, ["worktree", "add", wtPath, "-b", branch, baseSha]);
    } catch {
      // Branch might already exist on resume
      git(repoDir, ["worktree", "add", wtPath, branch]);
    }
  }
  return worktrees;
}

export function getHeadCommit(repoOrWorktree: string): string {
  return git(repoOrWorktree, ["rev-parse", "HEAD"]);
}

export function commitWorktreeChanges(worktreeDir: string, message: string): string {
  const status = git(worktreeDir, ["status", "--porcelain"]);
  if (status) {
    git(worktreeDir, ["add", "-A"]);
    git(worktreeDir, ["commit", "-m", message]);
  }
  return getHeadCommit(worktreeDir);
}

export interface MergeResult {
  ok: boolean;
  mergedBranches: string[];
  conflicts: Array<{ branch: string; files: string[] }>;
}

const TRIVIAL_CONFLICT_FILES = new Set(["package-lock.json", "pnpm-lock.yaml", "yarn.lock"]);

export function mergeBranchesInOrder(repoDir: string): MergeResult {
  // Ensure integration branch exists from main
  const branches = git(repoDir, ["branch", "--list", "integration"]);
  if (!branches) {
    git(repoDir, ["checkout", "-B", "integration", "main"]);
  } else {
    git(repoDir, ["checkout", "integration"]);
  }

  const mergedBranches: string[] = [];
  const conflicts: Array<{ branch: string; files: string[] }> = [];

  for (const owner of MERGE_ORDER) {
    const branch = `wt/${owner}`;
    const exists = git(repoDir, ["branch", "--list", branch]);
    if (!exists) continue;

    try {
      git(repoDir, ["merge", "--no-ff", branch, "-m", `merge(${owner}): integrate ${branch}`]);
      mergedBranches.push(branch);
    } catch {
      const unmerged = git(repoDir, ["diff", "--name-only", "--diff-filter=U"])
        .split(/\r?\n/)
        .filter(Boolean);
      const onlyTrivial =
        unmerged.length > 0 && unmerged.every((f) => TRIVIAL_CONFLICT_FILES.has(path.basename(f)));

      if (onlyTrivial) {
        for (const f of unmerged) {
          git(repoDir, ["checkout", "--theirs", f]);
          git(repoDir, ["add", f]);
        }
        git(repoDir, ["commit", "--no-edit"]);
        mergedBranches.push(branch);
      } else {
        try {
          git(repoDir, ["merge", "--abort"]);
        } catch {
          // ignore
        }
        conflicts.push({ branch, files: unmerged });
        return { ok: false, mergedBranches, conflicts };
      }
    }
  }

  return { ok: true, mergedBranches, conflicts };
}

export function removeWorktrees(runDir: string, repoDir: string): void {
  const wtRoot = path.join(runDir, "repo-wt");
  if (!fs.existsSync(wtRoot)) return;
  for (const owner of ["frontend", "backend", "data"] as DevOwner[]) {
    const wtPath = path.join(wtRoot, owner);
    if (fs.existsSync(wtPath)) {
      try {
        git(repoDir, ["worktree", "remove", "--force", wtPath]);
      } catch {
        // ignore cleanup errors
      }
    }
  }
}
