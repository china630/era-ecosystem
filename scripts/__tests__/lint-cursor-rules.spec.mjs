import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  parseFrontmatter,
  ruleMode,
  REQUIRED_ALWAYS_KEYWORDS,
  lintCursorRules,
  listRequiredCanonDocs,
  ruleRequiresReadBefore,
} from "../lint-cursor-rules.mjs";

test("parseFrontmatter extracts meta", () => {
  const raw = `---
description: hello
alwaysApply: true
---

# Title
body
`;
  const p = parseFrontmatter(raw);
  assert.equal(p.ok, true);
  assert.equal(p.meta.alwaysApply, true);
  assert.equal(p.meta.description, "hello");
});

test("ruleMode picks exactly one", () => {
  assert.deepEqual(ruleMode({ alwaysApply: true }), ["alwaysApply"]);
  assert.deepEqual(ruleMode({ globs: ["a/**"] }), ["globs"]);
  assert.deepEqual(ruleMode({ description: "x" }), ["agent-requested"]);
});

test("REQUIRED_ALWAYS_KEYWORDS covers standing constraints", () => {
  for (const kw of ["maxWorkers", "create-only", ".env", "raw key", "NOT RUN", "commit"]) {
    assert.ok(REQUIRED_ALWAYS_KEYWORDS.includes(kw));
  }
});

test("lintCursorRules fails without frontmatter", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "era-rules-"));
  fs.mkdirSync(path.join(dir, ".cursor", "rules"), { recursive: true });
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ scripts: {} }));
  fs.mkdirSync(path.join(dir, "config"), { recursive: true });
  fs.writeFileSync(path.join(dir, "config", "cursor-rules-allowlist.json"), "{}");
  fs.writeFileSync(path.join(dir, ".cursor", "rules", "bad.mdc"), "# no fm\n");
  const result = lintCursorRules(dir, {});
  assert.ok(result.errors.some((e) => e.includes("missing frontmatter")));
});

test("ruleRequiresReadBefore needs before-edit line with backticked path", () => {
  assert.equal(
    ruleRequiresReadBefore("- Before editing matched paths, read `docs/module-maps/clinic.md`.", "docs/module-maps/clinic.md"),
    true,
  );
  assert.equal(
    ruleRequiresReadBefore("- Module map: `docs/module-maps/clinic.md`.", "docs/module-maps/clinic.md"),
    false,
  );
});

test("lintCursorRules fails when canon doc lacks glob-scoped read-before rule", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "era-rules-"));
  fs.mkdirSync(path.join(dir, ".cursor", "rules"), { recursive: true });
  fs.mkdirSync(path.join(dir, "docs", "module-maps"), { recursive: true });
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ scripts: {} }));
  fs.mkdirSync(path.join(dir, "config"), { recursive: true });
  fs.writeFileSync(path.join(dir, "config", "cursor-rules-allowlist.json"), "{}");
  fs.writeFileSync(path.join(dir, "docs", "ECOSYSTEM_LAWS.md"), "# laws\n");
  fs.writeFileSync(path.join(dir, "docs", "DOC_UPKEEP_MAP.md"), "# upkeep\n");
  fs.writeFileSync(path.join(dir, "docs", "module-maps", "clinic.md"), "# clinic\n");
  fs.writeFileSync(
    path.join(dir, ".cursor", "rules", "00-era-core.mdc"),
    `---
alwaysApply: true
---

# core
maxWorkers create-only .env raw key NOT RUN commit
`,
  );
  fs.writeFileSync(
    path.join(dir, ".cursor", "rules", "01-era-dod.mdc"),
    `---
alwaysApply: true
---

# dod
`,
  );
  // Glob rule mentions the doc but does not require read-before → still FAIL for that doc.
  fs.writeFileSync(
    path.join(dir, ".cursor", "rules", "clinic.mdc"),
    `---
description: clinic
globs: ["docs/module-maps/clinic.md"]
---

# clinic
- Module map: \`docs/module-maps/clinic.md\`.
`,
  );
  const result = lintCursorRules(dir, {});
  assert.ok(result.errors.some((e) => e.includes("docs/module-maps/clinic.md") && e.includes("no glob-scoped")));
  assert.ok(listRequiredCanonDocs(dir).includes("docs/module-maps/clinic.md"));
});
