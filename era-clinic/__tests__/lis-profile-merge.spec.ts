import {
  assertSendModeAllowed,
  deepMergeProfile,
  effectiveSendMode,
} from "@/domain/lis/lis-profile-merge";

describe("lis profile merge", () => {
  it("deep-merges nested objects and replaces arrays", () => {
    const merged = deepMergeProfile(
      { a: 1, nested: { x: 1, y: 2 }, list: [1], keep: true },
      { nested: { y: 9, z: 3 }, list: [2, 3], drop: null as unknown as undefined },
    );
    expect(merged).toEqual({ a: 1, nested: { x: 1, y: 9, z: 3 }, list: [2, 3], keep: true });
  });

  it("forces TECH_REVIEW for unverified AUTO_SEND", () => {
    expect(
      effectiveSendMode({ sendMode: "AUTO_SEND", profileStatus: "UNVERIFIED" }),
    ).toBe("TECH_REVIEW");
    expect(
      effectiveSendMode({ sendMode: "AUTO_SEND", profileStatus: "VERIFIED" }),
    ).toBe("AUTO_SEND");
  });

  it("rejects AUTO_SEND on unverified profiles", () => {
    expect(() =>
      assertSendModeAllowed({ sendMode: "AUTO_SEND", profileStatus: "UNVERIFIED" }),
    ).toThrow(/verified/i);
  });
});
