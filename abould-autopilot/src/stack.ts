import fs from "node:fs";
import path from "node:path";
import type { PlatformKind, StackConfig } from "./types.ts";

export interface DetectedStack {
  platforms: PlatformKind[];
  languages: string[];
  frontend: string[];
  mobile: string[];
  backend: string[];
  databases: string[];
  orm: string[];
  hasWeb: boolean;
  hasMobile: boolean;
  hasBackend: boolean;
  mobileFramework: "flutter" | "react-native" | "native" | "none";
}

function readJsonSafe(filePath: string): Record<string, unknown> | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, "utf-8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function detectStackFromRepo(repoDir: string, configured?: StackConfig): DetectedStack {
  const platforms = new Set<PlatformKind>(configured?.platforms ?? []);
  const languages = new Set<string>(configured?.languages ?? []);
  const frontend = new Set<string>(configured?.frontend ? [configured.frontend] : []);
  const mobile = new Set<string>(configured?.mobile && configured.mobile !== "none" ? [configured.mobile] : []);
  const backend = new Set<string>(configured?.backend && configured.backend !== "none" ? [configured.backend] : []);
  const databases = new Set<string>(configured?.database ? [configured.database] : []);
  const orm = new Set<string>(configured?.orm ? [configured.orm] : []);

  if (repoDir && fs.existsSync(repoDir)) {
    const pubspecPath = path.join(repoDir, "pubspec.yaml");
    if (fs.existsSync(pubspecPath)) {
      languages.add("dart");
      const pub = fs.readFileSync(pubspecPath, "utf-8");
      if (pub.includes("flutter")) {
        mobile.add("flutter");
        platforms.add("flutter");
      }
      if (pub.includes("firebase_")) databases.add("firestore");
      if (pub.includes("supabase_flutter")) databases.add("postgresql");
    }

    if (fs.existsSync(path.join(repoDir, "android"))) platforms.add("android");
    if (fs.existsSync(path.join(repoDir, "ios"))) platforms.add("ios");

    const pkg = readJsonSafe(path.join(repoDir, "package.json"));
    if (pkg) {
      languages.add(fs.existsSync(path.join(repoDir, "tsconfig.json")) ? "typescript" : "javascript");
      const deps = {
        ...((pkg.dependencies as Record<string, string> | undefined) ?? {}),
        ...((pkg.devDependencies as Record<string, string> | undefined) ?? {}),
      };
      if (deps["react-native"] || deps.expo) {
        mobile.add(deps.expo ? "expo" : "react-native");
        platforms.add("react-native");
      }
      if (deps.next) {
        frontend.add("nextjs");
        platforms.add("web");
      } else if (deps.react || deps.vue || deps.svelte) {
        frontend.add(deps.react ? "react" : deps.vue ? "vue" : "svelte");
        platforms.add("web");
      }
      if (deps.express || deps.fastify || deps["@nestjs/core"] || deps.next) {
        if (!backend.size) backend.add(deps["@nestjs/core"] ? "nestjs" : deps.next ? "nextjs-api" : "node");
        platforms.add("backend");
      }
      if (deps.prisma || deps["@prisma/client"] || fs.existsSync(path.join(repoDir, "prisma", "schema.prisma"))) {
        orm.add("prisma");
        databases.add("postgresql");
      }
    }

    if (fs.existsSync(path.join(repoDir, "firebase.json"))) {
      databases.add("firestore");
      if (fs.existsSync(path.join(repoDir, "functions"))) {
        backend.add("firebase-functions");
        platforms.add("backend");
      }
    }
  }

  if (configured?.mobile && configured.mobile !== "none") {
    if (configured.mobile.toLowerCase().includes("flutter")) platforms.add("flutter");
    if (configured.mobile.toLowerCase().includes("react-native") || configured.mobile.toLowerCase().includes("expo")) {
      platforms.add("react-native");
    }
  }
  if (configured?.frontend && configured.frontend !== "none") platforms.add("web");
  if (configured?.backend && configured.backend !== "none") platforms.add("backend");

  if (platforms.size === 0) {
    platforms.add("web");
    platforms.add("backend");
  }

  const platformList = Array.from(platforms);
  const mobileFramework: DetectedStack["mobileFramework"] =
    platformList.includes("flutter") || mobile.has("flutter")
      ? "flutter"
      : platformList.includes("react-native") || mobile.has("react-native") || mobile.has("expo")
        ? "react-native"
        : platformList.includes("android") || platformList.includes("ios")
          ? "native"
          : "none";

  return {
    platforms: platformList,
    languages: Array.from(languages),
    frontend: Array.from(frontend),
    mobile: Array.from(mobile),
    backend: Array.from(backend),
    databases: Array.from(databases),
    orm: Array.from(orm),
    hasWeb: platformList.includes("web") || frontend.size > 0,
    hasMobile: mobileFramework !== "none",
    hasBackend: platformList.includes("backend") || backend.size > 0,
    mobileFramework,
  };
}

export function formatStackSummary(stack?: StackConfig | DetectedStack): string {
  if (!stack) return "web+backend (default Next.js + Postgres)";
  const parts: string[] = [];
  if ("platforms" in stack && Array.isArray(stack.platforms) && stack.platforms.length) {
    parts.push(`platforms=${stack.platforms.join(",")}`);
  }
  const fe = Array.isArray(stack.frontend) ? stack.frontend.join(",") : stack.frontend;
  const mob = Array.isArray(stack.mobile) ? stack.mobile.join(",") : stack.mobile;
  const be = Array.isArray(stack.backend) ? stack.backend.join(",") : stack.backend;
  const db = "databases" in stack ? stack.databases.join(",") : stack.database;
  const orm = Array.isArray(stack.orm) ? stack.orm.join(",") : stack.orm;
  if (fe) parts.push(`frontend=${fe}`);
  if (mob && mob !== "none") parts.push(`mobile=${mob}`);
  if (be && be !== "none") parts.push(`backend=${be}`);
  if (db) parts.push(`db=${db}`);
  if (orm) parts.push(`orm=${orm}`);
  return parts.length > 0 ? parts.join("; ") : "web+backend (default)";
}

export function regressionCommandFor(testPath: string, stack?: DetectedStack): string {
  const clean = testPath.trim();
  if (clean.endsWith(".py")) return `python3 -m unittest ${clean}`;
  if (clean.endsWith("_test.dart")) return `flutter test ${clean}`;
  if (clean.endsWith(".yaml") || clean.endsWith(".yml")) return `maestro test ${clean}`;
  if (stack?.mobileFramework === "react-native" && (clean.endsWith(".test.ts") || clean.endsWith(".test.tsx") || clean.endsWith(".test.js"))) {
    return `npx jest ${clean}`;
  }
  if (clean.endsWith(".test.ts") || clean.endsWith(".test.js")) {
    return `node --no-warnings --experimental-strip-types --test ${clean}`;
  }
  return `npx playwright test ${clean}`;
}

export interface TemplateSelection {
  templateName: "next-postgres" | "flutter-firebase" | "react-native-node";
  templateDir: string;
  schemaFile: "schema.prisma" | "firestore.rules" | "schema.json";
  usesFirebase: boolean;
}

export function selectTemplateForStack(rootDir: string, stack?: StackConfig): TemplateSelection {
  const platforms = new Set(stack?.platforms ?? []);
  const mob = (stack?.mobile ?? "").toLowerCase();
  const db = (stack?.database ?? "").toLowerCase();

  if (platforms.has("flutter") || mob.includes("flutter")) {
    const dir = path.join(rootDir, "templates", "flutter-firebase");
    if (fs.existsSync(dir)) {
      return {
        templateName: "flutter-firebase",
        templateDir: dir,
        schemaFile: "firestore.rules",
        usesFirebase: true,
      };
    }
  }

  if (platforms.has("react-native") || mob.includes("react-native") || mob.includes("expo")) {
    const dir = path.join(rootDir, "templates", "react-native-node");
    if (fs.existsSync(dir)) {
      return {
        templateName: "react-native-node",
        templateDir: dir,
        schemaFile: db.includes("firestore") ? "firestore.rules" : "schema.json",
        usesFirebase: db.includes("firestore"),
      };
    }
  }

  return {
    templateName: "next-postgres",
    templateDir: path.join(rootDir, "templates", "next-postgres"),
    schemaFile: db.includes("firestore") ? "firestore.rules" : "schema.prisma",
    usesFirebase: db.includes("firestore"),
  };
}
