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

const dir = path.join(process.cwd(), "scripts", "_i18n_work");
fs.mkdirSync(dir, { recursive: true });

const ru = leaves((resources as { ru: { translation: unknown } }).ru.translation);
const az = leaves((resources as { az: { translation: unknown } }).az.translation);
const en = leaves(
  (resources as { en?: { translation?: unknown } }).en?.translation ?? {},
);

const missingAz = Object.keys(ru).filter((k) => !(k in az)).sort();
const missingEn = Object.keys(ru).filter((k) => !(k in en)).sort();
const onlyAz = Object.keys(az).filter((k) => !(k in ru)).sort();
const onlyEn = Object.keys(en).filter((k) => !(k in ru)).sort();

fs.writeFileSync(path.join(dir, "ru-flat.json"), JSON.stringify(ru));
fs.writeFileSync(path.join(dir, "az-flat.json"), JSON.stringify(az));
fs.writeFileSync(path.join(dir, "en-flat.json"), JSON.stringify(en));
fs.writeFileSync(path.join(dir, "missing-az.json"), JSON.stringify(missingAz, null, 2));
fs.writeFileSync(path.join(dir, "missing-en.json"), JSON.stringify(missingEn, null, 2));
fs.writeFileSync(
  path.join(dir, "summary.json"),
  JSON.stringify(
    {
      ru: Object.keys(ru).length,
      az: Object.keys(az).length,
      en: Object.keys(en).length,
      missingAz: missingAz.length,
      missingEn: missingEn.length,
      onlyAz,
      onlyEn,
    },
    null,
    2,
  ),
);

console.log(
  JSON.stringify(
    {
      ru: Object.keys(ru).length,
      az: Object.keys(az).length,
      en: Object.keys(en).length,
      missingAz: missingAz.length,
      missingEn: missingEn.length,
      onlyAz: onlyAz.length,
      onlyEn: onlyEn.length,
    },
    null,
    2,
  ),
);
