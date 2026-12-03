import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src");
const skip = new Set([
  path.join(root, "ui", "Button.tsx"),
  path.join(root, "ui", "Checkbox.tsx"),
]);

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) out.push(...walk(p));
    else if (p.endsWith(".tsx") && !skip.has(p)) out.push(p);
  }
  return out;
}

for (const file of walk(root)) {
  let src = fs.readFileSync(file, "utf8");
  if (!/<button\b/i.test(src) && !/type\s*=\s*["']checkbox["']/i.test(src)) continue;
  if (!src.includes('from \'../ui/Button\'') && !src.includes('from "./ui/Button"') && !src.includes("from '../ui/Button'")) {
    const rel = path.relative(path.dirname(file), path.join(root, "ui", "Button.tsx")).replace(/\\/g, "/");
    const imp = `import { Button } from '${rel.startsWith(".") ? rel : "./" + rel.replace(/\.tsx$/, "")}';\n`;
    src = src.replace(/^(import .+\n)+/m, (m) => m + imp);
  }
  src = src.replace(/<button\b/gi, "<Button");
  src = src.replace(/<\/button>/gi, "</Button>");
  src = src.replace(/className="primary"/g, 'variant="primary"');
  src = src.replace(/className="linkish"/g, 'variant="ghost" className="linkish"');
  src = src.replace(/className="icon-x"/g, 'variant="ghost" className="icon-x"');
  src = src.replace(/className="icon"/g, 'variant="ghost" className="icon"');
  fs.writeFileSync(file, src, "utf8");
  console.log("updated", path.relative(root, file));
}