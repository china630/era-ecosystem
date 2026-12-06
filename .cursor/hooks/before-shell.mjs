#!/usr/bin/env node
/**
 * Cursor beforeShellExecution — block destructive / prod-risk commands.
 * ERA Ecosystem + acceptance-kit (aligns with era-no-emergency-reset / legal-entities backup).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function readInput() {
  try {
    const raw = readFileSync(0, "utf8");
    if (!raw.trim()) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/** Pure matcher used by unit tests. */
export function matchShellCommand(command) {
  const cmd = String(command || "");
  const lower = cmd.toLowerCase();

  /** @type {{ re: RegExp, permission: "deny" | "ask", reason: string, test?: (c: string) => boolean }[]} */
  const rules = [
    {
      re: /\bgit\s+push\b.*(--force|--force-with-lease|\s-f\b)/i,
      permission: "deny",
      reason: "Force-push blocked by project hooks. Ask the user explicitly if truly required.",
    },
    {
      re: /\bgit\s+reset\s+--hard\b/i,
      permission: "deny",
      reason: "git reset --hard is blocked (destroys working tree; see era-no-emergency-reset).",
    },
    {
      re: /\bgit\s+clean\s+(-[a-z]*f|[a-z]*fd)/i,
      permission: "deny",
      reason: "git clean -f is blocked without explicit user request.",
    },
    {
      re: /\bgit\s+stash\b/i,
      permission: "ask",
      reason:
        "git stash can hide unrelated work / wipe legal-entities state; confirm with the user before stashing.",
    },
    {
      re: /\bgit\s+checkout\s+(origin\/(dev|master)|origin\/dev)\s+--\s+/i,
      permission: "ask",
      reason:
        "Checkout of remote tree over a core path may discard domain work (era-no-emergency-reset). Confirm intent.",
    },
    {
      re: /\bgit\s+commit\b/i,
      permission: "ask",
      reason: "git commit requires explicit user request (or era-ship flow).",
      test: (c) => !/era-ship/i.test(c),
    },
    {
      re: /\bdocker\s+compose\b.*\b(up|build|run)\b/i,
      permission: "ask",
      reason: "Docker compose up/build/run — confirm (16 GB PC; prefer scoped local tests).",
    },
    {
      re: /\bdocker\s+run\b/i,
      permission: "ask",
      reason: "docker run — confirm before starting containers on this PC.",
    },
    {
      re: /\bprisma\s+migrate\s+reset\b/i,
      permission: "deny",
      reason: "prisma migrate reset is denied. Use create-only migrations.",
    },
    {
      re: /\bprisma\s+db\s+push\b/i,
      permission: "deny",
      reason: "prisma db push is denied. Use migrate dev --create-only.",
    },
    {
      re: /\bprisma\s+migrate\s+dev\b/i,
      permission: "deny",
      reason: "prisma migrate dev without --create-only is denied.",
      test: (c) => !/--create-only\b/i.test(c),
    },
    {
      re: /\b(rm\s+-rf|remove-item\s+-recurse)\b.*(\.git\b|deploy[/\\].*prod|\.env\b|ERA-BACKUP)/i,
      permission: "deny",
      reason: "Recursive delete of critical paths is blocked.",
    },
    {
      re: /\b(drop\s+(database|table)|truncate\s+table)\b/i,
      permission: "deny",
      reason: "Destructive SQL is blocked. Use SELECT-only lab credentials.",
    },
    {
      re: /docker\s+compose\b.*docker-compose\.[^\s]*prod[^\s]*.*(\bdown\b|\brm\b).*(-v|--volumes)/i,
      permission: "ask",
      reason: "Prod compose with volume wipe — confirm with user.",
    },
    {
      re: /\b(curl|wget|Invoke-WebRequest)\b.+\b(raw\.githubusercontent|api\.openai|api\.anthropic|telemetry)\b/i,
      permission: "ask",
      reason: "Outbound fetch may violate air-gap / secret policy; confirm intent.",
    },
    {
      re: /\b(jest|npm\s+test|npm\s+run\s+test)\b/i,
      permission: "ask",
      reason: "Test runners must keep maxWorkers <= 2 (or omit the flag; jest.base.cjs sets 2).",
      test: (c) => {
        const m = /--maxWorkers(?:=|\s+)(\d+)/i.exec(c);
        if (m && Number(m[1]) > 2) return true;
        if (/--runInBand\s*=\s*false/i.test(c)) return true;
        return false;
      },
    },
  ];

  for (const rule of rules) {
    if (!(rule.re.test(cmd) || rule.re.test(lower))) continue;
    if (rule.test && !rule.test(cmd)) continue;
    return { permission: rule.permission, reason: rule.reason };
  }
  return { permission: "allow", reason: "" };
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const input = readInput();
  const command = String(input.command || input.tool_input?.command || "");
  const matched = matchShellCommand(command);

  if (matched.permission !== "allow") {
    process.stdout.write(
      JSON.stringify({
        permission: matched.permission,
        user_message: matched.reason,
        agent_message: matched.reason,
      })
    );
    process.exit(0);
  }

  process.stdout.write(JSON.stringify({ permission: "allow" }));
  process.exit(0);
}
