import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, "../package.json"));
const { createTranslator } = require("next-intl");

test("the guests footer reads pageOf without ICU parsing", () => {
  const src = fs.readFileSync(path.join(here, "../src/hooks/useListPaginationLabels.ts"), "utf8");
  assert.match(src, /t\.raw\("pageOf"\)/);
});

test("common.pageOf stays a replaceable template", () => {
  for (const locale of ["az", "ru", "en"]) {
    const messages = JSON.parse(
      fs.readFileSync(path.join(here, "../messages", `${locale}.json`), "utf8"),
    );
    const t = createTranslator({
      locale,
      messages,
      namespace: "common",
      onError: () => undefined,
      getMessageFallback: ({ namespace, key }) => (namespace ? `${namespace}.${key}` : key),
    });
    const value = t.raw("pageOf");
    assert.notEqual(value, "common.pageOf");
    assert.match(value, /\{page\}/);
    assert.match(value, /\{pages\}/);
    assert.match(value, /\{total\}/);
  }
});
