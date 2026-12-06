import fs from "node:fs";
import path from "node:path";

const controllerDir = path.join(__dirname, "../../nest/native/controllers");

/**
 * Express leaves req.body undefined on an empty POST. JSON.stringify(undefined ?? "")
 * is '""', which is not the empty object Next used. F7.
 */
const KNOWN_EMPTY_STRINGIFY = [
  "nest/native/controllers/pms_buffet-guest-nights.ts",
  "nest/native/controllers/reservations__id_check-out.ts",
];

describe("empty POST body class", () => {
  it("lists every handler that stringifies a missing body as an empty string", () => {
    const hits: string[] = [];
    for (const name of fs.readdirSync(controllerDir)) {
      if (!name.endsWith(".ts")) continue;
      const rel = `nest/native/controllers/${name}`;
      const source = fs.readFileSync(path.join(controllerDir, name), "utf8");
      if (source.includes('JSON.stringify(httpReq.body ?? "")')) hits.push(rel);
    }
    hits.sort();
    expect(hits).toEqual([...KNOWN_EMPTY_STRINGIFY].sort());
  });
});
