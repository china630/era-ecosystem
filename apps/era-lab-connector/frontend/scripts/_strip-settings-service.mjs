import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.dirname(fileURLToPath(import.meta.url));
const p = path.join(root, "../src/App.tsx");
const s = fs.readFileSync(p, "utf8");
const a = s.indexOf("        {screen === 'settings' && settings && (");
const c = s.indexOf("      {pauseDialog ? (");
if (a < 0 || c < 0 || c <= a) {
  console.error("markers", a, c);
  process.exit(1);
}
fs.writeFileSync(p, s.slice(0, a) + s.slice(c));
console.log("stripped settings+service in-body", c - a, "bytes");
