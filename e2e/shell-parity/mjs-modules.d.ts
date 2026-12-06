declare module "*.mjs" {
  export function evaluateAllowlist(measurements: unknown, allowlist: unknown): {
    failures: Array<{ key: string; expected: unknown; actual: unknown }>;
    stale: Array<{ key: string }>;
    ok: boolean;
  };
  export function nextAllowlist(measurements: unknown, previous: unknown): Record<string, unknown>;
  export function crossAppDrift(perApp: unknown): unknown[];
  export function contractRows(
    raw: unknown,
    ctx: {
      viewport: number;
      route: string;
      locale: string;
      summaryHome: boolean;
      mobile?: boolean;
    },
  ): Array<{
    assertionId: string;
    expected: unknown;
    actual: unknown;
    ok: boolean;
  }>;
  export function measureShell(): {
    h1?: { count?: number };
  };
}
