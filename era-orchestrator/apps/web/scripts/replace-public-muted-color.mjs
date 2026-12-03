import fs from "node:fs";
import path from "node:path";

const root = path.resolve(".");
const allowPrefixes = [
  "components/landing/",
  "components/site/",
  "components/satellites/",
  "components/calc/",
  "components/pricing/",
  "components/industries/",
  "app/[locale]/",
  "app/terms/",
  "app/not-found.tsx",
  "app/sitemap.ts",
  "app/robots.ts",
  "app/globals.css",
];

function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p);
    else if (/\.(tsx|ts|css)$/.test(ent.name)) {
      const rel = path.relative(root, p).replace(/\\/g, "/");
      if (!allowPrefixes.some((prefix) => rel === prefix || rel.startsWith(prefix))) continue;
      const c = fs.readFileSync(p, "utf8");
      if (!c.includes("#7F8C8D")) continue;
      fs.writeFileSync(p, c.split("#7F8C8D").join("#5A6A75"), "utf8");
      console.log("updated", rel);
    }
  }
}

walk(root);