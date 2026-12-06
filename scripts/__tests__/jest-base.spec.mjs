import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".git", "dist", ".next", "docker-data"].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (/^jest\.config\.(cjs|js|mjs|ts)$/.test(e.name)) acc.push(p);
  }
  return acc;
}

test("every jest.config.* references jest.base.cjs", () => {
  const files = walk(root);
  assert.ok(files.length >= 10, `expected many jest configs, got ${files.length}`);
  const missing = [];
  for (const abs of files) {
    const text = fs.readFileSync(abs, "utf8");
    if (!text.includes("jest.base.cjs")) missing.push(path.relative(root, abs));
  }
  assert.deepEqual(missing, [], `missing jest.base.cjs: ${missing.join(", ")}`);
});

test("jest.base.cjs exports maxWorkers 2", () => {
  const base = require(path.join(root, "jest.base.cjs"));
  assert.equal(base.maxWorkers, 2);
});
