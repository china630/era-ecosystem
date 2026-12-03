import fs from "fs";
import path from "path";

const dir = path.join(process.cwd(), "nest/native/controllers");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".ts")).sort();
const rows = [];
for (const f of files) {
  const t = fs.readFileSync(path.join(dir, f), "utf8");
  const re = /@(Get|Post|Put|Patch|Delete)\("([^"]+)"\)/g;
  let m;
  while ((m = re.exec(t))) {
    const perms = [
      ...t.matchAll(/denyUnlessPermission\([^,]+,\s*PERMISSIONS\.([A-Z_]+)/g),
    ].map((x) => x[1]);
    const assert = [
      ...t.matchAll(/assertPermission\([^,]+,\s*["']([^"']+)/g),
    ].map((x) => x[1]);
    const permStr = [...new Set([...perms, ...assert])].join(", ") || "—";
    const bodyNote = t.includes("z.object") ? "zod body" : "—";
    rows.push({ file: f, method: m[1].toUpperCase(), path: m[2], permission: permStr, body: bodyNote });
  }
}
const lines = [
  "# F&B POS — API inventory (F0 draft)",
  "",
  "Scanned from `nest/native/controllers/*.ts`. UI caller column is best-effort.",
  "",
  "| Method | Path | Permission | Body | UI caller | Notes |",
  "|--------|------|------------|------|-----------|-------|",
];
for (const r of rows) {
  lines.push(`| ${r.method} | \`${r.path}\` | ${r.permission} | ${r.body} | unknown | \`${r.file}\` |`);
}
lines.push("", `**Total routes:** ${rows.length}`, "");
fs.mkdirSync(path.join(process.cwd(), "doc"), { recursive: true });
fs.writeFileSync(path.join(process.cwd(), "doc/API-INVENTORY.md"), lines.join("\n"), "utf8");
console.log("wrote", rows.length);