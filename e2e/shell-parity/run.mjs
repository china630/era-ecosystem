#!/usr/bin/env node
/**
 * Shell-parity gate runner.
 * Usage:
 *   node e2e/shell-parity/run.mjs                  # all apps, then cross-app
 *   node e2e/shell-parity/run.mjs --project=clinic
 *   UPDATE_ALLOWLIST=1 node e2e/shell-parity/run.mjs
 *
 * AUTH_JWT_SECRET is generated in this process and passed only through the
 * environment of the dev server and the Playwright child. It is never written.
 */
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const apps = JSON.parse(fs.readFileSync(path.join(here, "apps.json"), "utf8"));
const artifacts = path.join(here, "artifacts");
const metricsDir = path.join(here, "metrics");
const allowDir = path.join(here, "allowlist");

function argValue(name) {
  const hit = process.argv.find((arg) => arg === name || arg.startsWith(`${name}=`));
  if (!hit) return "";
  if (hit.includes("=")) return hit.slice(name.length + 1);
  const index = process.argv.indexOf(hit);
  return process.argv[index + 1] ?? "";
}

function walk(dir, out) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === "dist") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(tsx?|jsx?|mjs)$/.test(entry.name)) out.push(full);
  }
}

function scrapePerms(cwd) {
  const files = [];
  walk(path.join(root, cwd, "src"), files);
  walk(path.join(root, cwd, "app"), files);
  const found = new Set();
  const re = /["']([a-z][a-z0-9_-]*:[a-z0-9_.:-]+)["']/g;
  for (const file of files) {
    const text = fs.readFileSync(file, "utf8");
    for (const match of text.matchAll(re)) found.add(match[1]);
  }
  return [...found].sort();
}

function dummyEnv(secret) {
  const service = crypto.randomBytes(24).toString("hex");
  return {
    AUTH_JWT_SECRET: secret,
    ERA_JWT_SECRET: secret,
    ERA_SSO_SHARED_SECRET: service,
    SATELLITE_EVENT_SERVICE_TOKEN: service,
    CONTROL_PLANE_SERVICE_TOKEN: service,
    DATABASE_URL: "postgresql://era:era@127.0.0.1:5432/era_shell_parity",
    ORCHESTRATOR_URL: "http://127.0.0.1:9",
    ORCHESTRATOR_EVENT_URL: "http://127.0.0.1:9",
    CONTROL_PLANE_URL: "http://127.0.0.1:9",
    NEXT_PUBLIC_ORCH_API_URL: "http://127.0.0.1:9",
    NEXT_TELEMETRY_DISABLED: "1",
    NODE_ENV: "development",
  };
}

function ensureInstall(app) {
  const installDir = path.join(root, app.installCwd);
  if (!fs.existsSync(path.join(installDir, "node_modules"))) {
    console.log(`==> npm ci ${app.installCwd}`);
    const result = spawnSync("npm", ["ci"], {
      cwd: installDir,
      stdio: "inherit",
      env: { ...process.env, ...dummyEnv(crypto.randomBytes(24).toString("hex")) },
    });
    if (result.status !== 0) throw new Error(`npm ci failed for ${app.installCwd}`);
  }
  const schema = path.join(root, app.cwd, "prisma", "schema.prisma");
  if (fs.existsSync(schema)) {
    console.log(`==> prisma generate ${app.id}`);
    const result = spawnSync("npx", ["prisma", "generate"], {
      cwd: path.join(root, app.cwd),
      stdio: "inherit",
      env: { ...process.env, ...dummyEnv(crypto.randomBytes(24).toString("hex")) },
    });
    if (result.status !== 0) throw new Error(`prisma generate failed for ${app.id}`);
  }
}

async function signSession(secret, cwd) {
  const require = createRequire(path.join(root, cwd, "package.json"));
  const josePath = require.resolve("jose");
  const { SignJWT } = await import(pathToFileURL(josePath).href);
  return new SignJWT({
    login: "owner",
    role: "OrgOwner",
    fullName: "Demo Owner",
    email: "owner@example.test",
    organizationId: "org-demo",
    roles: ["OrgOwner"],
    isOwner: true,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("u-demo")
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(new TextEncoder().encode(secret));
}

function waitForHttp(port, child) {
  const deadline = Date.now() + 180_000;
  return new Promise((resolve, reject) => {
    const tick = () => {
      if (child.exitCode != null) {
        reject(new Error(`server exited ${child.exitCode}`));
        return;
      }
      fetch(`http://127.0.0.1:${port}/login`, { redirect: "manual" })
        .then(() => resolve())
        .catch(() => {
          if (Date.now() > deadline) reject(new Error(`timeout waiting for :${port}`));
          else setTimeout(tick, 1000);
        });
    };
    tick();
  });
}

function startServer(app, secret) {
  fs.mkdirSync(artifacts, { recursive: true });
  const log = fs.createWriteStream(path.join(artifacts, `${app.id}.log`));
  const child = spawn("npx", ["next", "dev", "-p", String(app.port), "-H", "127.0.0.1"], {
    cwd: path.join(root, app.cwd),
    env: { ...process.env, ...dummyEnv(secret) },
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.pipe(log);
  child.stderr.pipe(log);
  return child;
}

function stopServer(child) {
  if (!child?.pid) return;
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    try {
      child.kill("SIGTERM");
    } catch {
      /* already gone */
    }
  }
}

function runPlaywright(extraEnv, spec) {
  const result = spawnSync(
    "npx",
    ["playwright", "test", "-c", "e2e/shell-parity/playwright.config.ts", `e2e/shell-parity/${spec}`, "--workers=1"],
    {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, ...extraEnv },
    },
  );
  return result.status ?? 1;
}

async function main() {
  if (process.argv.includes("--list")) {
    for (const app of apps) console.log(app.id);
    return;
  }
  const only = argValue("--project");
  const selected = only ? apps.filter((app) => app.id === only) : apps;
  if (selected.length === 0) {
    console.error(`unknown project ${only}`);
    process.exit(1);
  }
  const secret = crypto.randomBytes(32).toString("hex");
  fs.mkdirSync(allowDir, { recursive: true });
  fs.mkdirSync(metricsDir, { recursive: true });
  let session = "";
  const summaries = [];
  let failed = 0;
  for (const app of selected) {
    ensureInstall(app);
    if (app.auth === "satellite" && !session) session = await signSession(secret, app.cwd);
    const permsFile = path.join(artifacts, `perms-${app.id}.json`);
    fs.mkdirSync(artifacts, { recursive: true });
    fs.writeFileSync(permsFile, JSON.stringify(scrapePerms(app.cwd)));
    const appFile = path.join(artifacts, `app-${app.id}.json`);
    fs.writeFileSync(appFile, JSON.stringify(app));
    const allowFile = path.join(allowDir, `${app.id}.json`);
    if (!fs.existsSync(allowFile)) fs.writeFileSync(allowFile, "{}\n");
    console.log(`==> ${app.id} :${app.port}`);
    const child = startServer(app, secret);
    let status = 1;
    try {
      await waitForHttp(app.port, child);
      status = runPlaywright(
        {
          SHELL_PARITY_APP: app.id,
          SHELL_PARITY_BASE_URL: `http://127.0.0.1:${app.port}`,
          SHELL_PARITY_APP_JSON: appFile,
          SHELL_PARITY_PERMS: permsFile,
          SHELL_PARITY_ALLOWLIST: allowFile,
          SHELL_PARITY_METRICS: path.join(metricsDir, `${app.id}.json`),
          SHELL_PARITY_SESSION: session,
          SHELL_PARITY_CROSS: "",
        },
        "specs/contract.spec.ts",
      );
    } catch (error) {
      console.error(app.id, error instanceof Error ? error.message : error);
      status = 1;
    } finally {
      stopServer(child);
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    const metricsFile = path.join(metricsDir, `${app.id}.json`);
    let violations = null;
    if (fs.existsSync(metricsFile)) {
      const metrics = JSON.parse(fs.readFileSync(metricsFile, "utf8"));
      violations = metrics.measurements.filter((row) => row.ok === false).length;
    }
    summaries.push({ app: app.id, exit: status, violations });
    if (status !== 0) failed += 1;
  }
  if (!only) {
    const cross = runPlaywright({ SHELL_PARITY_CROSS: "1", SHELL_PARITY_APP: "" }, "specs/cross-app.spec.ts");
    summaries.push({ app: "cross-app", exit: cross, violations: null });
    if (cross !== 0) failed += 1;
  }
  console.log("SHELL_PARITY_REPORT");
  for (const row of summaries) {
    console.log(`${row.app}\texit=${row.exit}\tviolations=${row.violations ?? "-"}`);
  }
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
