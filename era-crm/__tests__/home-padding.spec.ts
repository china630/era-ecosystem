import fs from "node:fs";
import path from "node:path";

describe("CRM home padding", () => {
  it("does not add a second page padding around the shell title", () => {
    const src = fs.readFileSync(path.join(__dirname, "../app/page.tsx"), "utf8");
    expect(src).not.toMatch(/className="[^"]*\bp-4\b/);
  });
});
