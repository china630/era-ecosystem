#!/usr/bin/env node
/**
 * Bundle quality gates used before PR / in CI packages job.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const strict = process.argv.includes("--strict");

function run(label, cmd, args) {
  console.log(`\n==> ${label}`);
  const r = spawnSync(cmd, args, { cwd: root, encoding: "utf8", shell: true, stdio: "inherit" });
  if ((r.status ?? 1) !== 0) {
    console.error(`FAIL: ${label}`);
    process.exit(r.status ?? 1);
  }
}

run("acceptance consistency", "node", [
  "scripts/check-acceptance-consistency.mjs",
  ...(strict ? ["--strict"] : []),
]);
run("satellite raw SQL ban", "node", ["scripts/check-satellite-raw-sql.mjs"]);
run("bridge tenant bind", "node", ["scripts/check-bridge-tenant-bind.mjs"]);
run("satellite session standard", "node", ["scripts/check-satellite-session-standard.mjs"]);
run("mutation audit belt hooks", "node", ["scripts/check-mutation-audit-belt.mjs"]);
run("integration audit strict", "npm", ["run", "audit:integration:strict"]);
run("design tokens", "npm", ["run", "lint:design-tokens"]);
run("token layers", "npm", ["run", "lint:token-layers"]);
run("clinic seed org ban", "npm", ["run", "lint:clinic-seed-org"]);
run("satellite seed org ban", "npm", ["run", "lint:satellite-seed-org"]);
run("satellite install contract", "npm", ["run", "lint:install-contract"]);
run("baku clock", "node", [
  "scripts/lint-baku-clock.mjs",
  ...(strict ? ["--strict"] : []),
]);
run("cursor rules lint", "node", ["scripts/lint-cursor-rules.mjs"]);

console.log("\nPASS — quality gates");
