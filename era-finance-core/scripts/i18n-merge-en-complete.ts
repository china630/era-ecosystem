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
const filled: Record<string, string> = { ...en };
const files = fs
  .readdirSync(dir)
  .filter((f) => /^en-fill.*\.json$/.test(f))
  .sort();
const fileStats: { file: string; n: number }[] = [];
for (const f of files) {
  const chunk = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as Record<
    string,
    string
  >;
  fileStats.push({ file: f, n: Object.keys(chunk).length });
  Object.assign(filled, chunk);
}

const cachePath = path.join(dir, "en-gtx-cache.json");
const cache: Record<string, string> = fs.existsSync(cachePath)
  ? (JSON.parse(fs.readFileSync(cachePath, "utf8")) as Record<string, string>)
  : {};

let fromCache = 0;
for (const [k, v] of Object.entries(ru)) {
  if (k in filled) continue;
  if (cache[v]) {
    filled[k] = cache[v]!;
    fromCache++;
  }
}

const missing = Object.keys(ru).filter((k) => !(k in filled));
// last resort: use RU for remaining so parity holds; mark separately
const fallbackRu: string[] = [];
for (const k of missing) {
  filled[k] = ru[k]!;
  fallbackRu.push(k);
}

fs.writeFileSync(path.join(dir, "en-fill-complete.json"), JSON.stringify(filled, null, 2), "utf8");
fs.writeFileSync(
  path.join(dir, "en-fallback-ru-keys.json"),
  JSON.stringify(fallbackRu, null, 2),
  "utf8",
);

console.log(
  JSON.stringify(
    {
      fileStats,
      ru: Object.keys(ru).length,
      filled: Object.keys(filled).length,
      fromCache,
      stillFallbackRu: fallbackRu.length,
      sampleFallback: fallbackRu.slice(0, 15),
    },
    null,
    2,
  ),
);
