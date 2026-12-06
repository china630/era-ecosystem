import fs from "node:fs";
import path from "node:path";

const root = path.join(__dirname, "../..");

function resolveFile(spec: string, fromFile: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = path.join(root, "src", spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(fromFile), spec);
  else return null;
  const candidates = [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")];
  return candidates.find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile()) ?? null;
}

function nextImportsFrom(file: string): string[] {
  const source = fs.readFileSync(file, "utf8");
  const specs: string[] = [];
  for (const match of source.matchAll(/from\s+["']([^"']+)["']/g)) specs.push(match[1]);
  for (const match of source.matchAll(/import\s*\(\s*["']([^"']+)["']\s*\)/g)) specs.push(match[1]);
  return specs.filter((spec) => spec === "next" || spec.startsWith("next/"));
}

function graphNextHits(entry: string): string[] {
  const hits: string[] = [];
  const seen = new Set<string>();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop();
    if (!file || seen.has(file)) continue;
    seen.add(file);
    if (!fs.existsSync(file)) continue;
    const source = fs.readFileSync(file, "utf8");
    const nextSpecs = nextImportsFrom(file);
    if (nextSpecs.length > 0) hits.push(`${path.relative(root, file)} -> ${nextSpecs.join(", ")}`);
    for (const match of source.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
      const resolved = resolveFile(match[1], file);
      if (resolved) queue.push(resolved);
    }
  }
  return hits.sort();
}

describe("Nest import graph", () => {
  // F13: session, agency session, api-utils, and the module gate import next/*.
  // The boot PR removes them from this graph and this test stops being expected-failing.
  it.failing("nest/main.ts does not reach next/* (F13)", () => {
    const hits = graphNextHits(path.join(root, "nest/main.ts"));
    expect(hits).toEqual([]);
  });
});
