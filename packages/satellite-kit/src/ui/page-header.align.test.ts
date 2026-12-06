import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

describe("PageHeader title row", () => {
  it("aligns the title to the top of a fixed action row", () => {
    const src = fs.readFileSync(path.join(__dirname, "../../src/ui/page-header.tsx"), "utf8");
    assert.match(src, /flex min-h-8 flex-wrap items-start justify-between/);
    assert.doesNotMatch(src, /items-center justify-between/);
  });
});
