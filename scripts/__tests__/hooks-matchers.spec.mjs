import assert from "node:assert/strict";
import test from "node:test";
import { matchShellCommand } from "../../.cursor/hooks/before-shell.mjs";
import { isDeniedEnvPath } from "../../.cursor/hooks/before-read.mjs";

test("ask on git commit unless era-ship", () => {
  assert.equal(matchShellCommand("git commit -m x").permission, "ask");
  assert.equal(matchShellCommand("era-ship.ps1; git commit -m x").permission, "allow");
});

test("deny prisma reset and db push; deny migrate dev without create-only", () => {
  assert.equal(matchShellCommand("npx prisma migrate reset").permission, "deny");
  assert.equal(matchShellCommand("npx prisma db push").permission, "deny");
  assert.equal(matchShellCommand("npx prisma migrate dev --name x").permission, "deny");
  assert.equal(
    matchShellCommand("npx prisma migrate dev --create-only --name x").permission,
    "allow"
  );
});

test("ask docker compose up/build/run and docker run", () => {
  assert.equal(matchShellCommand("docker compose up -d").permission, "ask");
  assert.equal(matchShellCommand("docker run nginx").permission, "ask");
});

test("ask when maxWorkers > 2", () => {
  assert.equal(matchShellCommand("npx jest --maxWorkers=4").permission, "ask");
  assert.equal(matchShellCommand("npx jest --maxWorkers=2").permission, "allow");
});

test("env path deny allowlist", () => {
  assert.equal(isDeniedEnvPath(".env"), true);
  assert.equal(isDeniedEnvPath("era-clinic/.env.local"), true);
  assert.equal(isDeniedEnvPath(".env.example"), false);
  assert.equal(isDeniedEnvPath(".env.ci.example"), false);
});
