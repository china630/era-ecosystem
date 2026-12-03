import {
  needsTransaction,
  shouldStampOnly,
  stampOnlyBlockedMessage,
} from "@/lib/migrate-policy";

describe("migrate-policy", () => {
  it("refuses stamp-only without MIGRATE_BASELINE_STAMP", () => {
    expect(
      shouldStampOnly({ doneSize: 0, tables: 5, baselineStampEnv: undefined }),
    ).toBe(false);
    expect(shouldStampOnly({ doneSize: 0, tables: 5, baselineStampEnv: "0" })).toBe(false);
    expect(stampOnlyBlockedMessage()).toMatch(/refusing to stamp/i);
  });

  it("allows stamp-only only when flag is set", () => {
    expect(shouldStampOnly({ doneSize: 0, tables: 3, baselineStampEnv: "1" })).toBe(true);
    expect(shouldStampOnly({ doneSize: 1, tables: 3, baselineStampEnv: "1" })).toBe(false);
    expect(shouldStampOnly({ doneSize: 0, tables: 0, baselineStampEnv: "1" })).toBe(false);
  });

  it("skips transaction wrapper for ALTER TYPE ADD VALUE", () => {
    const sql = "ALTER TYPE \"Foo\" ADD VALUE 'BAR';";
    expect(needsTransaction(sql)).toBe(false);
    expect(needsTransaction("CREATE TABLE foo (id text);")).toBe(true);
    expect(needsTransaction("-- comment\nALTER TYPE x ADD VALUE 'y';")).toBe(false);
  });
});