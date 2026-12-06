import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const azPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/i18n/az.ts");
const text = fs.readFileSync(azPath, "utf8");
const match = text.match(/const dict = (\{[\s\S]*?\}) as const;/);
if (!match) {
  console.error("Could not parse az.ts dictionary");
  process.exit(1);
}
const az = JSON.parse(match[1]);

const BAGLA = "bağla";
const ALLOWED = new Set(["aria.windowClose"]);
const violations = [];

for (const [key, value] of Object.entries(az)) {
  if (!key.startsWith("act.")) continue;
  if (typeof value !== "string") continue;
  if (value.toLowerCase().includes(BAGLA) && !ALLOWED.has(key)) {
    violations.push(`${key}: ${value}`);
  }
}

const ariaClose = az["aria.windowClose"];
if (!ariaClose || !ariaClose.includes("bağla")) {
  violations.push(`aria.windowClose must contain «bağla» (${ariaClose ?? "missing"})`);
}

if (violations.length > 0) {
  console.error("az LIS action glossary guard failed:");
  for (const v of violations) console.error(" ", v);
  process.exit(1);
}

console.log("lis-glossary guard: ok (act.* az, no bağla except aria.windowClose)");