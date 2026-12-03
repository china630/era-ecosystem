/**
 * Interim EN fill: for every RU key missing in EN, seed from AZ when AZ is
 * Latin/English-looking; otherwise leave for translator chunks.
 * Writes scripts/_i18n_work/en-fill-seed-latin.json
 */
import fs from "node:fs";
import path from "node:path";

const dir = path.join(process.cwd(), "scripts", "_i18n_work");
const ru = JSON.parse(fs.readFileSync(path.join(dir, "ru-flat.json"), "utf8")) as Record<
  string,
  string
>;
const az = JSON.parse(fs.readFileSync(path.join(dir, "az-flat.json"), "utf8")) as Record<
  string,
  string
>;
const en = JSON.parse(fs.readFileSync(path.join(dir, "en-flat.json"), "utf8")) as Record<
  string,
  string
>;

function isLatinUi(v: string): boolean {
  if (!v || v.length < 1) return false;
  if (/[А-Яа-яЁёəğıöüçşƏĞIİÖÜÇŞ]/.test(v)) return false;
  return /^[\x20-\x7E\u2026€£¥]+$/.test(v);
}

const out: Record<string, string> = {};
let seeded = 0;
for (const k of Object.keys(ru)) {
  if (k in en) continue;
  const azv = az[k];
  if (azv && isLatinUi(azv) && /[A-Za-z]{2,}/.test(azv)) {
    out[k] = azv;
    seeded++;
  }
}
fs.writeFileSync(path.join(dir, "en-fill-seed-latin.json"), JSON.stringify(out, null, 2), "utf8");
console.log(JSON.stringify({ seeded, remainingNeedTranslate: Object.keys(ru).length - Object.keys(en).length - seeded }, null, 2));
