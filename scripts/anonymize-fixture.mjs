#!/usr/bin/env node
/**
 * Anonymise fixture files: replace tokens from a JSON map.
 * Usage:
 *   node scripts/anonymize-fixture.mjs --map map.json < input.txt > output.txt
 *   node scripts/anonymize-fixture.mjs --map map.json --file path.txt
 * Refuses empty maps. Prints a diff summary to stderr.
 */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

export function anonymizeText(input, map) {
  if (!map || typeof map !== "object" || Array.isArray(map)) {
    throw new Error("map must be a non-empty object of token -> replacement");
  }
  const entries = Object.entries(map);
  if (entries.length === 0) {
    throw new Error("refusing to run with an empty anonymisation map");
  }
  // Longest tokens first to avoid partial overlaps
  entries.sort((a, b) => b[0].length - a[0].length);
  let out = String(input);
  /** @type {{ token: string, count: number }[]} */
  const summary = [];
  for (const [token, replacement] of entries) {
    if (!token) continue;
    let count = 0;
    const parts = out.split(token);
    count = parts.length - 1;
    if (count > 0) {
      out = parts.join(String(replacement));
      summary.push({ token, count });
    }
  }
  return { output: out, summary };
}

function parseArgs(argv) {
  const out = { mapPath: null, file: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--map" && argv[i + 1]) out.mapPath = argv[++i];
    if (argv[i] === "--file" && argv[i + 1]) out.file = argv[++i];
  }
  return out;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.mapPath) {
    console.error("usage: node scripts/anonymize-fixture.mjs --map map.json [--file path]");
    process.exit(2);
  }
  const map = JSON.parse(fs.readFileSync(args.mapPath, "utf8"));
  const input = args.file ? fs.readFileSync(args.file, "utf8") : fs.readFileSync(0, "utf8");
  const { output, summary } = anonymizeText(input, map);
  for (const row of summary) {
    console.error(`replaced ${JSON.stringify(row.token)} x${row.count}`);
  }
  if (summary.length === 0) console.error("no tokens matched");
  process.stdout.write(output);
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
