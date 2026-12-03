#!/usr/bin/env node
/**
 * Assert messages/az.json, ru.json, en.json share the same leaf keys and non-empty values.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const locales = ["az", "ru", "en"];

function leafPaths(obj, prefix = "") {
  const out = [];
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
    if (prefix) out.push(prefix);
    return out;
  }
  for (const key of Object.keys(obj).sort()) {
    const next = prefix ? `${prefix}.${key}` : key;
    out.push(...leafPaths(obj[key], next));
  }
  return out;
}

function loadLocale(code) {
  const file = path.join(root, "messages", `${code}.json`);
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

const byLocale = Object.fromEntries(locales.map((c) => [c, loadLocale(c)]));
const paths = Object.fromEntries(
  locales.map((c) => [c, new Set(leafPaths(byLocale[c]))]),
);

let ok = true;
const ref = paths.en;
for (const code of locales) {
  if (code === "en") continue;
  const missing = [...ref].filter((k) => !paths[code].has(k));
  const extra = [...paths[code]].filter((k) => !ref.has(k));
  if (missing.length || extra.length) {
    ok = false;
    console.error(`[FAIL] en vs ${code}`);
    if (missing.length) console.error(`  missing in ${code}:`, missing.slice(0, 20), missing.length > 20 ? `…+${missing.length - 20}` : "");
    if (extra.length) console.error(`  extra in ${code}:`, extra.slice(0, 20), extra.length > 20 ? `…+${extra.length - 20}` : "");
  } else {
    console.log(`[ok] en vs ${code} (${ref.size} keys)`);
  }
}

/** Legacy intentional empties — do not regress new keys. */
const EMPTY_OK = new Set(["auth.organizationIdHint", "login.subtitle"]);

for (const code of locales) {
  const empty = [];
  for (const key of paths[code]) {
    if (EMPTY_OK.has(key)) continue;
    const parts = key.split(".");
    let cur = byLocale[code];
    for (const p of parts) cur = cur?.[p];
    if (cur === "" || cur === null || cur === undefined) empty.push(key);
  }
  if (empty.length) {
    ok = false;
    console.error(`[FAIL] ${code} empty values:`, empty.slice(0, 15), empty.length > 15 ? `…+${empty.length - 15}` : "");
  }
}

process.exit(ok ? 0 : 1);