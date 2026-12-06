import fs from "node:fs";
import path from "node:path";
import { bootHotelHttp, routeKey } from "./boot-app";

const manifestPath = path.join(__dirname, "../../nest/route-manifest.json");

describe("hotel Nest route manifest", () => {
  it("matches the routes HotelNativeModule registers", async () => {
    const booted = await bootHotelHttp();
    try {
      const live = booted.routes.map(routeKey);
      const committed = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
        routes: { method: string; path: string }[];
      };
      const expected = committed.routes.map(routeKey).sort();
      const actual = [...new Set(live)].sort();
      const missing = expected.filter((key) => !actual.includes(key));
      const extra = actual.filter((key) => !expected.includes(key));
      expect({ missing, extra, live: actual.length, committed: expected.length }).toEqual({
        missing: [],
        extra: [],
        live: expected.length,
        committed: expected.length,
      });
    } finally {
      await booted.app.close();
    }
  }, 180_000);
});
