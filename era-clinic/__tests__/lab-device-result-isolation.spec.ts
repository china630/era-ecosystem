import fs from "node:fs";
import path from "node:path";

const ROOT = path.join(__dirname, "..", "src");

const WHITELIST = new Set([
  "domain/lab/lab-device-results.service.ts",
  "domain/lab/lab-distributor.service.ts",
  "domain/lab/lab-raw-results.service.ts",
  "domain/lab/lab-patient-board.service.ts",
  "domain/lis/lis-device-results.service.ts",
  "domain/lis/lis-unmatched.service.ts",
  "domain/lab/lab-order-fulfill-from-storage.service.ts",
]);

describe("labRawResult import isolation", () => {
  it("only whitelisted domain files may reference labRawResult", () => {
    const offenders: string[] = [];
    for (const file of walk(ROOT)) {
      const rel = path.relative(ROOT, file).replace(/\\/g, "/");
      const text = fs.readFileSync(file, "utf8");
      if (!/labRawResult/.test(text)) continue;
      if (!WHITELIST.has(rel)) offenders.push(rel);
    }
    expect(offenders).toEqual([]);
  });
});

function walk(dir: string, out: string[] = []): string[] {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) {
      if (name === "__tests__" || name === "node_modules") continue;
      walk(full, out);
    } else if (/\.(ts|tsx)$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

describe("labDeviceResult import isolation", () => {
  it("only whitelisted domain files may reference labDeviceResult", () => {
    const offenders: string[] = [];
    for (const file of walk(ROOT)) {
      const rel = path.relative(ROOT, file).replace(/\\/g, "/");
      const text = fs.readFileSync(file, "utf8");
      if (!/labDeviceResult/.test(text)) continue;
      if (!WHITELIST.has(rel)) offenders.push(rel);
    }
    expect(offenders).toEqual([]);
  });
});