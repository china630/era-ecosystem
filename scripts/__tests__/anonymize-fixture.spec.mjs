import assert from "node:assert/strict";
import test from "node:test";
import { anonymizeText } from "../anonymize-fixture.mjs";

test("replaces tokens and reports counts", () => {
  const { output, summary } = anonymizeText("Hello Alice, Alice again", {
    Alice: "PATIENT_A",
  });
  assert.equal(output, "Hello PATIENT_A, PATIENT_A again");
  assert.deepEqual(summary, [{ token: "Alice", count: 2 }]);
});

test("refuses empty map", () => {
  assert.throws(() => anonymizeText("x", {}), /empty/);
});

test("longest token wins", () => {
  const { output } = anonymizeText("ABC AB", { AB: "X", ABC: "Y" });
  assert.equal(output, "Y X");
});
