import fs from "node:fs";
import path from "node:path";
import { resources } from "@erafinance/i18n";

function leaves(obj: unknown, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  if (obj == null) return out;
  if (typeof obj !== "object" || Array.isArray(obj)) {
    out[prefix] = String(obj);
    return out;
  }
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      Object.assign(out, leaves(v, p));
    } else {
      out[p] = typeof v === "string" ? v : JSON.stringify(v);
    }
  }
  return out;
}

const az = leaves((resources as { az: { translation: unknown } }).az.translation);
const fixes = JSON.parse(
  fs.readFileSync(path.join("scripts", "_i18n_work", "az-fixes.json"), "utf8"),
) as Record<string, string>;

let same = 0;
let mismatch = 0;
let missing = 0;
const diffs: { key: string; now: string | null; fix: string }[] = [];
for (const [k, v] of Object.entries(fixes)) {
  if (!(k in az)) {
    missing++;
    diffs.push({ key: k, now: null, fix: v });
    continue;
  }
  if (az[k] !== v) {
    mismatch++;
    diffs.push({ key: k, now: az[k]!, fix: v });
  } else same++;
}
console.log(JSON.stringify({ fixKeys: Object.keys(fixes).length, same, mismatch, missing, diffs }, null, 2));
