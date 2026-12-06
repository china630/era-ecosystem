/**
 * Fail when `tsc -p tsconfig.nest.json` reports a diagnostic that is not in
 * nest/typecheck-baseline.txt. The baseline is a sorted multiset of
 * `TSxxxx <file> <message>` lines (no line numbers).
 *
 * Update after an intentional error-set change:
 *   TYPECHECK_NEST_UPDATE=1 npm run typecheck:nest
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const baselinePath = path.join(root, "nest", "typecheck-baseline.txt");

function diagnostics(output) {
  const rows = [];
  let current = null;
  for (const line of output.split(/\r?\n/)) {
    const match = line.match(/^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/);
    if (match) {
      if (current) rows.push(current);
      current = { file: match[1].replaceAll("\\", "/"), code: match[4], message: match[5].trim() };
      continue;
    }
    if (current && line.trim() && !line.startsWith("npm ")) {
      current.message += ` ${line.trim()}`;
    }
  }
  if (current) rows.push(current);
  return rows
    .map((row) => `${row.code} ${row.file} ${row.message.replace(/\s+/g, " ")}`)
    .sort();
}

const tsc = spawnSync(
  "npx",
  ["tsc", "-p", "tsconfig.nest.json", "--noEmit", "--pretty", "false"],
  { cwd: root, encoding: "utf8" },
);

if (tsc.error) {
  console.error(tsc.error.message);
  process.exit(1);
}

const combined = `${tsc.stdout ?? ""}\n${tsc.stderr ?? ""}`;
const actual = diagnostics(combined);
if (actual.length === 0 && tsc.status !== 0) {
  console.error(combined);
  console.error("typecheck:nest: tsc failed and no diagnostics were parsed");
  process.exit(tsc.status ?? 1);
}

if (process.env.TYPECHECK_NEST_UPDATE === "1") {
  fs.mkdirSync(path.dirname(baselinePath), { recursive: true });
  fs.writeFileSync(baselinePath, `${actual.join("\n")}\n`);
  console.log(`typecheck:nest: wrote ${actual.length} diagnostics to nest/typecheck-baseline.txt`);
  process.exit(0);
}

if (!fs.existsSync(baselinePath)) {
  console.error("typecheck:nest: missing nest/typecheck-baseline.txt");
  process.exit(1);
}

const expected = fs
  .readFileSync(baselinePath, "utf8")
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean)
  .sort();

function diff(left, right) {
  const count = new Map();
  for (const line of left) count.set(line, (count.get(line) ?? 0) + 1);
  const missing = [];
  for (const line of right) {
    const n = count.get(line) ?? 0;
    if (n === 0) missing.push(line);
    else count.set(line, n - 1);
  }
  return missing;
}

const added = diff(expected, actual);
const removed = diff(actual, expected);
if (added.length === 0 && removed.length === 0) {
  console.log(`typecheck:nest: PASS (${actual.length} known diagnostics)`);
  process.exit(0);
}

console.error(`typecheck:nest: FAIL added=${added.length} removed=${removed.length}`);
for (const line of added.slice(0, 40)) console.error(`+ ${line}`);
for (const line of removed.slice(0, 40)) console.error(`- ${line}`);
if (added.length > 40 || removed.length > 40) console.error("… truncated");
process.exit(1);
