import { bootHotelHttp, normalizeRoutePath, routeKey, type HttpRoute } from "./boot-app";

/**
 * Unauthenticated probes must finish. These still fail for a named finding.
 * Remove a row in the PR that fixes it.
 */
const KNOWN_FAILURES: Record<string, string> = {
  "GET /api/auth/login": "F4 describeLoginHostBinding is not defined",
  "POST /api/internal/v1/consumption": "F5 handler returns Response and never writes",
  "GET /api/internal/v1/guests/by-identity": "F5 handler returns Response and never writes",
  "GET /api/internal/v1/revenue-codes": "F5 handler returns Response and never writes",
  "GET /api/internal/v1/stays/by-external-ref": "F5 handler returns Response and never writes",
};

/**
 * 2xx without a credential is the real contract for these routes:
 * health, public platform links, logout (clears a cookie), placement preflight
 * when no service token is configured outside production, and the Elektraweb
 * health probe before a bearer is sent.
 */
const PUBLIC_SUCCESS = new Set([
  "GET /api/health",
  "GET /api/public/platform-links",
  "POST /api/auth/logout",
  "GET /api/internal/v1/placement/preflight",
  "POST /api/internal/v1/placement/preflight",
  "GET /api/integrations/elektraweb-bridge/health",
]);

function probeUrl(baseUrl: string, route: HttpRoute): string {
  const pathName = normalizeRoutePath(route.path).replace(/:([^/]+)/g, "probe");
  return `${baseUrl}${pathName}`;
}

async function probe(url: string, method: string, headers: Record<string, string>) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(url, { method, headers, signal: controller.signal });
    await res.arrayBuffer().catch(() => undefined);
    return { status: res.status, timedOut: false, ms: Date.now() - started };
  } catch {
    return { status: 0, timedOut: true, ms: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

describe("hotel Nest liveness", () => {
  it("answers unauthenticated probes without hanging or 5xx, except known findings", async () => {
    const booted = await bootHotelHttp();
    const problems: string[] = [];
    const fixedButStillListed: string[] = [];
    try {
      const cases: { key: string; url: string; method: string; headers: Record<string, string> }[] = [];
      for (const route of booted.routes) {
        if (route.method === "HEAD") continue;
        const key = routeKey(route);
        const url = probeUrl(booted.baseUrl, route);
        cases.push({ key, url, method: route.method, headers: {} });
        cases.push({
          key,
          url,
          method: route.method,
          headers: { authorization: "Bearer wrong" },
        });
      }
      const queue = [...cases];
      const workers = Array.from({ length: 8 }, async () => {
        while (queue.length > 0) {
          const item = queue.shift();
          if (!item) return;
          const result = await probe(item.url, item.method, item.headers);
          const known = KNOWN_FAILURES[item.key];
          const headerNote = item.headers.authorization ? " bearer" : "";
          // 503 is a finished denial (bridge disabled). 500 and a timeout are the bug class.
          const crashed = result.timedOut || result.status === 0 || result.status === 500 || result.status > 503;
          if (known) {
            if (!crashed) fixedButStillListed.push(`${item.key}${headerNote} -> ${result.status}`);
            continue;
          }
          if (item.method === "OPTIONS" && (result.status === 204 || result.status === 200)) continue;
          if (PUBLIC_SUCCESS.has(item.key) && result.status >= 200 && result.status < 300 && !result.timedOut) {
            continue;
          }
          if (crashed || result.status < 400) {
            problems.push(`${item.key}${headerNote} -> ${result.timedOut ? "timeout" : result.status}`);
          }
        }
      });
      await Promise.all(workers);
    } finally {
      await booted.app.close();
    }
    expect({ problems, fixedButStillListed }).toEqual({ problems: [], fixedButStillListed: [] });
  }, 180_000);
});
