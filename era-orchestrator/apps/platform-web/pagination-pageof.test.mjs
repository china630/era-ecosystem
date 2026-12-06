import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, "../../package.json"));
const { createTranslator } = require("next-intl");

const locales = ["az", "ru", "en"];

test("common.paginationPageOf is a template, not the raw key", () => {
  for (const locale of locales) {
    const messages = JSON.parse(fs.readFileSync(path.join(here, "messages", `${locale}.json`), "utf8"));
    const t = createTranslator({
      locale,
      messages,
      namespace: "common",
      onError: () => undefined,
      getMessageFallback: ({ namespace, key }) => (namespace ? `${namespace}.${key}` : key),
    });
    const value = t.raw("paginationPageOf");
    assert.notEqual(value, "common.paginationPageOf");
    assert.match(value, /\{page\}/);
    assert.match(value, /\{pages\}/);
    assert.match(value, /\{total\}/);
  }
});
