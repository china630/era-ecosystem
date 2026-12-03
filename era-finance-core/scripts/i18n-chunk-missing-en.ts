import fs from "node:fs";
import path from "node:path";

const dir = path.join(process.cwd(), "scripts", "_i18n_work");
const ru = JSON.parse(fs.readFileSync(path.join(dir, "ru-flat.json"), "utf8")) as Record<
  string,
  string
>;
const en = JSON.parse(fs.readFileSync(path.join(dir, "en-flat.json"), "utf8")) as Record<
  string,
  string
>;
const az = JSON.parse(fs.readFileSync(path.join(dir, "az-flat.json"), "utf8")) as Record<
  string,
  string
>;

const miss = Object.keys(ru)
  .filter((k) => !(k in en))
  .sort();
const size = 500;
const chunks: { file: string; n: number }[] = [];
for (let i = 0; i < miss.length; i += size) {
  const slice = miss.slice(i, i + size);
  const obj: Record<string, { ru: string; az: string | null }> = {};
  for (const k of slice) obj[k] = { ru: ru[k]!, az: az[k] ?? null };
  const name = `en-miss-chunk-${String(Math.floor(i / size)).padStart(2, "0")}.json`;
  fs.writeFileSync(path.join(dir, name), JSON.stringify(obj, null, 2), "utf8");
  chunks.push({ file: name, n: slice.length });
}
console.log(JSON.stringify({ total: miss.length, chunks }, null, 2));
