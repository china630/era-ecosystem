#!/usr/bin/env node
/**
 * Local ship gates before git push / -PublishDev.
 * Not a substitute for GitHub CI or docker compose healthchecks.
 *
 *   node scripts/era-ship-prepush.mjs
 *   node scripts/era-ship-prepush.mjs --strict
 *   node scripts/era-ship-prepush.mjs --quality-only
 *   node scripts/era-ship-prepush.mjs --base origin/dev
 *
 * Skip (explicit only): ERA_SHIP_SKIP_GATES=1
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isCiCdPausedDir } from "./ci-cd-pause.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const strict = argv.includes("--strict");
const qualityOnly = argv.includes("--quality-only");
const baseIdx = argv.indexOf("--base");
const baseArg = baseIdx >= 0 ? argv[baseIdx + 1] : "";

function porcelainPaths() {
  const files = [];
  for (const line of gitLines(["status", "--porcelain"])) {
    if (line.length < 4) continue;
    let rest = line.slice(3);
    if (rest.startsWith('"') && rest.endsWith('"')) rest = rest.slice(1, -1);
    if (rest.includes(" -> ")) rest = rest.split(" -> ").pop();
    files.push(rest.replace(/\\/g, "/"));
  }
  return files;
}

function isNeverCommitPath(p) {
  const n = p.replace(/\\/g, "/").replace(/^\.\//, "");
  if (n.startsWith(".cursor/rules/") || n.startsWith(".cursor/skills/")) return false;
  if (n === ".env" || n.endsWith("/.env")) return true;
  const prefixes = [
    "docker-data/",
    ".env.local",
    ".cursor/",
    "node_modules/",
    "test-results/",
    "tmp/",
    "tools/__pycache__/",
    "data/",
  ];
  for (const pre of prefixes) {
    if (pre === ".env.local" && (n === ".env.local" || n.endsWith("/.env.local"))) return true;
    if (n === pre.replace(/\/$/, "") || n.startsWith(pre)) return true;
  }
  if (n.includes("/node_modules/") || n.includes("/npm-cache/")) return true;
  return false;
}

/**
 * First path bucket: `era-clinic`, `packages/satellite-kit`, `docs`, …
 * Product acceptance / product ADR files get their own bucket so a clinic ship
 * does not treat dirty Hotel-* docs as in-scope (and the reverse).
 */
function shipBucket(file) {
  const n = file.replace(/\\/g, "/").replace(/^\.\//, "");
  const parts = n.split("/");
  if (parts[0] === "packages" && parts[1]) return `packages/${parts[1]}`;
  if (parts[0] === "docs" && parts[1] === "acceptance" && parts[2]) {
    const m = parts[2].match(
      /^(Hotel|Clinic|Finance|Bank-DBO|Bank|Platform|Fnb|Retail|Crm|Logistics|Wholesale|Construction|Auto|Data-Hub)-/i,
    );
    if (m) return `docs/acceptance/${m[1].toLowerCase()}`;
  }
  if (parts[0] === "docs" && parts[1] === "adr" && parts[2]) {
    if (parts[2] === "clinic" || /^clinic[-_]/.test(parts[2])) return "docs/adr/clinic";
    if (/^hotel[-_]/.test(parts[2])) return "docs/adr/hotel";
    if (/^finance[-_]/.test(parts[2])) return "docs/adr/finance";
    if (/^bank[-_]/.test(parts[2])) return "docs/adr/bank";
  }
  if (parts[0] === "docs" && parts[1] === "editions" && parts[2]) {
    return `docs/editions/${parts[2]}`;
  }
  return parts[0] || n;
}

/**
 * Buckets touched by commits on this branch vs the ship base.
 * Empty when HEAD is not ahead (nothing scoped yet) — callers then treat the whole tree as in scope.
 */
function committedShipBuckets(base) {
  if (!base) return null;
  const names = gitLines(["diff", "--name-only", `${base}...HEAD`]);
  if (names.length === 0) return null;
  return new Set(names.map(shipBucket));
}

function isInShipScope(file, buckets) {
  if (!buckets) return true;
  return buckets.has(shipBucket(file));
}

/** Prisma generate on Windows rewrites tracked *.d.ts as CRLF. That is not a content change. */
function restoreEolOnlyDirt(files) {
  const restored = [];
  for (const file of files) {
    const content = spawnSync("git", ["diff", "--ignore-cr-at-eol", "--numstat", "--", file], {
      cwd: root,
      encoding: "utf8",
    });
    const known = spawnSync("git", ["ls-files", "--error-unmatch", "--", file], {
      cwd: root,
      encoding: "utf8",
    });
    if (content.status !== 0 || known.status !== 0) continue;
    if ((content.stdout ?? "").trim() !== "") continue;
    const back = spawnSync("git", ["checkout", "--", file], { cwd: root, encoding: "utf8" });
    if (back.status === 0) restored.push(file);
  }
  if (restored.length > 0) {
    console.log(
      `Restored ${restored.length} file(s) whose only change was Windows CRLF.`,
    );
  }
}

function assertWorkingTreeShipClean(buckets = committedShipBuckets(resolveBase())) {
  const relevant = porcelainPaths().filter((f) => !isNeverCommitPath(f));
  const inScope = relevant.filter((f) => isInShipScope(f, buckets));
  const foreign = relevant.filter((f) => !isInShipScope(f, buckets));
  restoreEolOnlyDirt(inScope);
  const dirty = porcelainPaths().filter((f) => !isNeverCommitPath(f) && isInShipScope(f, buckets));
  if (foreign.length > 0) {
    const dirs = [...new Set(foreign.map(shipBucket))].slice(0, 12).join(", ");
    console.log(
      `Protected ${foreign.length} uncommitted file(s) outside this ship's commits (${dirs}). ` +
        `Not restored, not tested, not a push blocker.`,
    );
  }
  if (dirty.length === 0) return;
  console.error(
    `FAIL: working tree dirty inside this ship's scope (${dirty.length} files). ` +
      `Commit generate/build output, clear ERA_SHIP_GATES_DONE, re-run. Do not push. ` +
      `Do not git checkout/restore/stash/reset paths outside this scope.`,
  );
  for (const f of dirty.slice(0, 20)) console.error(`  ${f}`);
  process.exit(1);
}

if (process.env.ERA_SHIP_SKIP_GATES === "1") {
  console.warn("ERA_SHIP_SKIP_GATES=1 — skipping local ship gates.");
  process.exit(0);
}
if (process.env.ERA_SHIP_GATES_DONE === "1") {
  console.log("ERA_SHIP_GATES_DONE=1 — gates already ran in this ship session.");
  assertWorkingTreeShipClean();
  process.exit(0);
}

function run(label, cmd, args, cwd = root) {
  console.log(`\n==> ${label}`);
  const r = spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    shell: true,
    stdio: "inherit",
    env: process.env,
  });
  if ((r.status ?? 1) !== 0) {
    console.error(`FAIL: ${label}`);
    process.exit(r.status ?? 1);
  }
}

function gitLines(args) {
  const r = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (r.status !== 0) return [];
  return r.stdout
    .split(/\r?\n/)
    .map((s) => s.trimEnd().replace(/\\/g, "/"))
    .filter((s) => s.trim() !== "");
}

function refExists(ref) {
  const r = spawnSync("git", ["rev-parse", "--verify", ref], { cwd: root, encoding: "utf8" });
  return r.status === 0;
}

function resolveBase() {
  if (baseArg) return baseArg;
  if (refExists("origin/dev")) return "origin/dev";
  if (refExists("origin/master")) return "origin/master";
  return "";
}

function collectFiles(base) {
  const set = new Set();
  const specs = [];
  if (base) specs.push(["diff", "--name-only", `${base}...HEAD`]);
  specs.push(["diff", "--name-only"], ["diff", "--cached", "--name-only"]);
  specs.push(["ls-files", "--others", "--exclude-standard"]);
  for (const args of specs) {
    for (const f of gitLines(args)) set.add(f);
  }
  return [...set];
}

const SATELLITE_DIRS = [
  "era-hotel-pms",
  "era-fnb-pos",
  "era-clinic",
  "era-retail-pos",
  "era-logistics",
  "era-construction",
  "era-crm",
  "era-auto-service",
  "era-wholesale",
  "era-bank",
  "era-bank-dbo",
];

const PKG_ORDER = [
  "era-contracts",
  "clinic-domain",
  "i18n-common",
  "era-storage",
  "era-fiscal",
  "satellite-kit",
];

function hasPrefix(files, prefix) {
  const p = prefix.endsWith("/") ? prefix : `${prefix}/`;
  return files.some((f) => f === prefix || f.startsWith(p));
}

function rebuildDirtyPackages(files) {
  const dirtyIdx = PKG_ORDER.findIndex((dir) => hasPrefix(files, `packages/${dir}`));
  if (dirtyIdx < 0) return;
  const toBuild = PKG_ORDER.slice(dirtyIdx);
  for (const dir of toBuild) {
    const pkgDir = path.join(root, "packages", dir);
    if (!fs.existsSync(path.join(pkgDir, "package.json"))) continue;
    const hasNm = fs.existsSync(path.join(pkgDir, "node_modules"));
    if (!hasNm) run(`npm ci packages/${dir}`, "npm", ["ci"], pkgDir);
    run(`build packages/${dir}`, "npm", ["run", "build"], pkgDir);
  }
}

function runSatellite(dir) {
  const cwd = path.join(root, dir);
  if (!fs.existsSync(path.join(cwd, "package.json"))) {
    console.warn(`skip ${dir}: no package.json`);
    return;
  }
  if (!fs.existsSync(path.join(cwd, "node_modules"))) {
    run(`${dir} npm ci`, "npm", ["ci"], cwd);
  }
  if (fs.existsSync(path.join(cwd, "prisma", "schema.prisma"))) {
    // Prefer local package.json prisma (npm exec). Bare `npx prisma` can fetch a
    // mismatched latest CLI when node_modules is missing and break generate.
    run(`${dir} prisma generate`, "npm", ["exec", "--", "prisma", "generate"], cwd);
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(cwd, "package.json"), "utf8"));
  if (pkg.scripts?.test) run(`${dir} test`, "npm", ["test"], cwd);
  if (pkg.scripts?.build) run(`${dir} build`, "npm", ["run", "build"], cwd);
}

console.log("ERA ship pre-push (local gates — not full GitHub CI)\n");

run(
  "satellite-kit export gate",
  "node",
  [".github/scripts/check-satellite-kit-exports.mjs"],
  root,
);

run(
  "quality-gates",
  "npm",
  ["run", strict ? "run:quality-gates:strict" : "run:quality-gates"],
  root,
);

if (qualityOnly) {
  console.log("\nPASS — quality gates (--quality-only, no scoped app tests)");
  assertWorkingTreeShipClean();
  process.exit(0);
}

const base = resolveBase();
const buckets = committedShipBuckets(base);
const files = collectFiles(base).filter((f) => isInShipScope(f, buckets));
console.log(`\nDiff base: ${base || "(working tree only)"}`);
console.log(`Changed files in ship scope: ${files.length}`);

rebuildDirtyPackages(files);

if (hasPrefix(files, "era-finance-core")) {
  const cwd = path.join(root, "era-finance-core");
  run("finance NAS literals", "npm", ["run", "validate:no-nas-literals"], cwd);
  run(
    "finance integration tests",
    "npm",
    ["run", "test:integration", "-w", "@erafinance/api", "--", "--ci", "--maxWorkers=2"],
    cwd,
  );
}

if (hasPrefix(files, "era-orchestrator")) {
  const cwd = path.join(root, "era-orchestrator");
  run("orchestrator prisma generate", "npm", ["run", "db:generate"], cwd);
  run("orchestrator test:api", "npm", ["run", "test:api"], cwd);
}

if (hasPrefix(files, "era-data-hub")) {
  const cwd = path.join(root, "era-data-hub");
  run("data-hub tests", "npm", ["run", "test", "-w", "@era/data-hub-api"], cwd);
}

if (hasPrefix(files, "era-bank-core")) {
  const cwd = path.join(root, "era-bank-core");
  run("bank-core test", "npm", ["test", "--", "--ci"], cwd);
  run("bank-core build", "npm", ["run", "build"], cwd);
}

for (const dir of SATELLITE_DIRS) {
  if (!hasPrefix(files, dir)) continue;
  if (isCiCdPausedDir(dir)) {
    console.log(`skip ${dir}: CI/CD paused (commit only)`);
    continue;
  }
  runSatellite(dir);
}

console.log("\nPASS — local ship gates");
assertWorkingTreeShipClean();
process.exit(0);
