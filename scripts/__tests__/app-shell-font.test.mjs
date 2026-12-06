import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "../..");
const components = fs.readFileSync(
  path.join(root, "packages/satellite-kit/src/ui/tokens/components.ts"),
  "utf8",
);
const match = components.match(/export const APP_SHELL_CLASS =\s*"([^"]+)"/);

test("APP_SHELL_CLASS names a quoted Segoe UI stack", () => {
  assert.ok(match, "APP_SHELL_CLASS string");
  assert.match(match[1], /font-\['Segoe_UI',system-ui,sans-serif\]/);
});

test("Tailwind emits a valid Segoe UI font-family for the shell class", async () => {
  assert.ok(match, "APP_SHELL_CLASS string");
  const require = createRequire(path.join(root, "era-logistics/package.json"));
  const postcss = require("postcss");
  const tailwind = require("tailwindcss");
  const result = await postcss([
    tailwind({
      content: [{ raw: `<body class="${match[1]}"></body>`, extension: "html" }],
      corePlugins: { preflight: false },
    }),
  ]).process("@tailwind utilities;", { from: undefined });
  assert.match(result.css, /font-family:\s*'Segoe UI',system-ui,sans-serif/);
});
