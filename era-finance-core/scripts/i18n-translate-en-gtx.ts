/**
 * Fill remaining EN keys via Google translate web endpoint (ru→en).
 * Resumable via en-gtx-cache.json. Backs off on HTTP 429.
 *
 * Run: npx tsx scripts/i18n-translate-en-gtx.ts
 */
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

for (const f of fs.readdirSync(dir).sort()) {
  if (!/^en-fill.*\.json$/.test(f)) continue;
  if (f === "en-fill-gtx.json") continue;
  Object.assign(
    filled,
    JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as Record<string, string>,
  );
}

const cachePath = path.join(dir, "en-gtx-cache.json");
const cache: Record<string, string> = fs.existsSync(cachePath)
  ? (JSON.parse(fs.readFileSync(cachePath, "utf8")) as Record<string, string>)
  : {};

// Apply cache to filled by matching RU source text → but we need key-based.
// Cache is keyed by RU text; also write key→en in out progressively.

const missing = Object.keys(ru).filter((k) => !(k in filled));
console.log(`Need translate: ${missing.length}; cache entries: ${Object.keys(cache).length}`);

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

async function translateRu(text: string): Promise<string> {
  if (cache[text]) return cache[text]!;
  const url =
    "https://translate.googleapis.com/translate_a/single?client=gtx&sl=ru&tl=en&dt=t&q=" +
    encodeURIComponent(text);
  let attempt = 0;
  for (;;) {
    attempt++;
    const res = await fetch(url);
    if (res.status === 429) {
      const wait = Math.min(60_000, 2000 * attempt);
      console.warn(`429 — wait ${wait}ms (attempt ${attempt})`);
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as unknown;
    const chunks = (data as unknown[][])[0] as unknown[];
    const out = chunks.map((c) => (c as unknown[])[0] as string).join("");
    cache[text] = out;
    return out;
  }
}

async function main() {
  const out: Record<string, string> = {};
  // Seed from cache for keys whose RU text is cached
  for (const k of missing) {
    const src = ru[k]!;
    if (cache[src]) out[k] = cache[src]!;
  }

  let i = Object.keys(out).length;
  console.log(`Prefilled from cache: ${i}`);

  for (const k of missing) {
    if (k in out) continue;
    const src = ru[k]!;
    try {
      out[k] = await translateRu(src);
    } catch (e) {
      console.error(`fail ${k}:`, e);
      fs.writeFileSync(cachePath, JSON.stringify(cache), "utf8");
      throw e;
    }
    i++;
    if (i % 20 === 0) {
      fs.writeFileSync(cachePath, JSON.stringify(cache), "utf8");
      console.log(`… ${i}/${missing.length}`);
      await sleep(400);
    } else {
      await sleep(120);
    }
  }

  fs.writeFileSync(cachePath, JSON.stringify(cache), "utf8");
  fs.writeFileSync(path.join(dir, "en-fill-gtx.json"), JSON.stringify(out, null, 2), "utf8");
  console.log(
    JSON.stringify(
      { translated: Object.keys(out).length, cache: Object.keys(cache).length },
      null,
      2,
    ),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
