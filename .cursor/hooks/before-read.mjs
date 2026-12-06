#!/usr/bin/env node
/**
 * Cursor beforeReadFile — deny reading .env* secrets (examples allowed).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function isDeniedEnvPath(filePath) {
  const p = String(filePath || "").replace(/\\/g, "/");
  const base = p.split("/").pop() || "";
  const allowed = new Set([
    ".env.example",
    ".env.ci.example",
    ".env.production.example",
    ".env.droplet-pull.example",
  ]);
  if (allowed.has(base)) return false;
  // match .env, .env.local, .env.production, path/.env.something
  return /(^|\/)\.env(\.|$)/.test(p) || base === ".env";
}

function readInput() {
  try {
    const raw = readFileSync(0, "utf8");
    if (!raw.trim()) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const input = readInput();
  const filePath = String(
    input.path || input.file_path || input.filePath || input.tool_input?.path || ""
  );

  if (isDeniedEnvPath(filePath)) {
    const reason =
      "Reading .env* files is denied. Use .env.example (or listed *.example) for variable names only.";
    process.stdout.write(
      JSON.stringify({
        permission: "deny",
        user_message: reason,
        agent_message: reason,
      })
    );
    process.exit(0);
  }

  process.stdout.write(JSON.stringify({ permission: "allow" }));
  process.exit(0);
}
