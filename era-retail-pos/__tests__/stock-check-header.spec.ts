import fs from "node:fs";
import path from "node:path";

describe("stock check title", () => {
  it("uses PageHeader instead of a raw h1", () => {
    const src = fs.readFileSync(path.join(__dirname, "../app/stock-check/page.tsx"), "utf8");
    expect(src).toContain("PageHeader");
    expect(src).not.toMatch(/<h1[\s>]/);
    expect(src).not.toContain('className="mx-auto max-w-lg p-4"');
  });
});