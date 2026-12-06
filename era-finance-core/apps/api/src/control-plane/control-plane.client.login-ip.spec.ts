import { randomBytes } from "node:crypto";
import { ControlPlaneClient } from "./control-plane.client";

const TOKEN_ENV_KEYS = [
  "SATELLITE_EVENT_SERVICE_TOKEN",
  "CONTROL_PLANE_SERVICE_TOKEN",
  "ORCHESTRATOR_INTERNAL_SERVICE_TOKEN",
  "ORCHESTRATOR_SERVICE_TOKEN",
] as const;

function restoreEnv(saved: Record<string, string | undefined>): void {
  for (const key of TOKEN_ENV_KEYS) {
    const value = saved[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

describe("ControlPlaneClient.loginWithPassword client IP", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  function client(token: string): ControlPlaneClient {
    const config = {
      get: (key: string) => {
        if (key === "CONTROL_PLANE_SERVICE_TOKEN") return token;
        if (key === "ORCHESTRATOR_INTERNAL_URL") return "http://orch.example.test";
        return "";
      },
    };
    return new ControlPlaneClient(config as never);
  }

  async function capture(
    run: (headers: Record<string, string>) => Promise<void>,
  ): Promise<Record<string, string>> {
    let headers: Record<string, string> = {};
    global.fetch = (async (_url: string, init?: RequestInit) => {
      headers = Object.fromEntries(new Headers(init?.headers).entries());
      return new Response(JSON.stringify({ accessToken: "issued" }), { status: 200 });
    }) as typeof fetch;
    await run(headers);
    return headers;
  }

  it("forwards x-era-client-ip only together with the service token", async () => {
    const saved = Object.fromEntries(TOKEN_ENV_KEYS.map((key) => [key, process.env[key]]));
    const token = randomBytes(16).toString("hex");
    for (const key of TOKEN_ENV_KEYS) delete process.env[key];
    try {
      const headers = await capture(async () => {
        await client(token).loginWithPassword(
          "user@example.test",
          "pw",
          "203.0.113.10",
        );
      });
      expect(headers["x-service-token"]).toBe(token);
      expect(headers["x-era-client-ip"]).toBe("203.0.113.10");
      expect(JSON.stringify(headers)).not.toContain("pw");
    } finally {
      restoreEnv(saved);
    }
  });

  it("does not send x-era-client-ip when no service token is configured", async () => {
    const saved = Object.fromEntries(TOKEN_ENV_KEYS.map((key) => [key, process.env[key]]));
    for (const key of TOKEN_ENV_KEYS) delete process.env[key];
    try {
      const headers = await capture(async () => {
        await client("").loginWithPassword(
          "user@example.test",
          "pw",
          "203.0.113.10",
        );
      });
      expect(headers["x-era-client-ip"]).toBeUndefined();
      expect(headers["x-service-token"]).toBeUndefined();
    } finally {
      restoreEnv(saved);
    }
  });
});
