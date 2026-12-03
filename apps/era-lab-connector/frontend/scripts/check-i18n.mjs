import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/i18n");
function keysOf(file) {
  const txt = fs.readFileSync(path.join(dir, file), "utf8");
  const m = txt.match(/const dict = (\{[\s\S]*\}) as const/);
  if (!m) throw new Error("parse " + file);
  return Object.keys(JSON.parse(m[1].replace(/,\s*}/g, "}")));
}
const az = keysOf("az.ts");
const ru = keysOf("ru.ts");
const en = keysOf("en.ts");
const missing = (a, b, name) => a.filter((k) => !b.includes(k)).map((k) => `${name}:${k}`);
const bad = [...missing(az, ru, "ru"), ...missing(az, en, "en"), ...missing(ru, az, "az-extra"), ...missing(en, az, "az-extra")];
if (bad.length) {
  console.error("i18n key mismatch", bad);
  process.exit(1);
}
console.log("check-i18n OK", az.length, "keys");
