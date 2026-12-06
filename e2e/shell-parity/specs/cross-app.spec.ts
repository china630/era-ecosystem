import fs from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";
import { crossAppDrift } from "../allowlist-eval.mjs";

test("cross-app contract metrics match", () => {
  test.skip(process.env.SHELL_PARITY_CROSS !== "1", "full run only");
  const dir = path.resolve("e2e/shell-parity/metrics");
  const allowDir = path.resolve("e2e/shell-parity/allowlist");
  const files = fs.readdirSync(dir).filter((name) => name.endsWith(".json"));
  const perApp = files.map((name) => {
    const id = name.replace(/\.json$/, "");
    const metrics = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")) as {
      id: string;
      measurements: Array<{
        assertionId: string;
        viewport: number;
        route: string;
        locale: string;
        actual: unknown;
        ok: boolean;
      }>;
    };
    const allowFile = path.join(allowDir, `${id}.json`);
    const allowlist = fs.existsSync(allowFile)
      ? (JSON.parse(fs.readFileSync(allowFile, "utf8")) as Record<string, unknown>)
      : {};
    return { id: metrics.id || id, allowlist, measurements: metrics.measurements };
  });
  const drifts = crossAppDrift(perApp);
  expect(drifts, JSON.stringify(drifts, null, 2)).toEqual([]);
});
