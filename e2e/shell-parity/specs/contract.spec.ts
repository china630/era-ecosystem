import fs from "node:fs";
import path from "node:path";
import { test } from "@playwright/test";
import { evaluateAllowlist, nextAllowlist } from "../allowlist-eval.mjs";
import { contractRows } from "../compare.mjs";
import { measureShell } from "../measure.mjs";

const appId = process.env.SHELL_PARITY_APP ?? "";
const baseURL = process.env.SHELL_PARITY_BASE_URL ?? "";
const appPath = process.env.SHELL_PARITY_APP_JSON ?? "";
const permsPath = process.env.SHELL_PARITY_PERMS ?? "";
const allowPath = process.env.SHELL_PARITY_ALLOWLIST ?? "";
const metricsPath = process.env.SHELL_PARITY_METRICS ?? "";
const updateAllowlist = process.env.UPDATE_ALLOWLIST === "1";

const CONSOLE_IGNORE = [
  "Failed to load resource",
  "net::",
  "favicon",
  "[i18n]",
  "Download the React DevTools",
  "Hydration",
  "hydration",
  "favicon.ico",
];

function unsignedJwt(payload: Record<string, unknown>): string {
  const part = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "none", typ: "JWT" })}.${part(payload)}.sig`;
}

test("shell contract", async ({ browser }) => {
  test.skip(!appId || !baseURL || !appPath, "runner sets SHELL_PARITY_*");
  const app = JSON.parse(fs.readFileSync(appPath, "utf8")) as {
    id: string;
    auth: string;
    routes: string[];
    summaryHome?: boolean;
    outletCookie?: boolean;
  };
  const permissions = fs.existsSync(permsPath)
    ? (JSON.parse(fs.readFileSync(permsPath, "utf8")) as string[])
    : [];
  const satelliteToken = process.env.SHELL_PARITY_SESSION ?? "";
  const exp = Math.floor(Date.now() / 1000) + 8 * 60 * 60;
  const shapeToken = unsignedJwt({
    sub: "u-demo",
    email: "owner@example.test",
    organizationId: "org-demo",
    role: "OrgOwner",
    isOwner: true,
    isSuperAdmin: true,
    exp,
  });

  const me = {
    fullName: "Demo Owner",
    login: "owner",
    email: "owner@example.test",
    organizationName: "Demo Organization",
    role: "OrgOwner",
    isOwner: true,
    permissions,
    edition: "ENTERPRISE",
    enabledPresets: ["halls", "sanatorium", "clinic"],
    activeModules: ["industry_banking", "fnb_kitchen_kds"],
    canViewClinicAdmin: true,
  };
  const financeMe = {
    user: {
      id: "u-demo",
      email: "owner@example.test",
      role: "OWNER",
      organizationId: "org-demo",
      firstName: "Demo",
      lastName: "Owner",
      fullName: "Demo Owner",
      avatarUrl: null,
      locale: "AZ",
      isSuperAdmin: true,
      isOwner: true,
    },
    organizations: [
      {
        id: "org-demo",
        name: "Demo Organization",
        taxId: "0000000000",
        currency: "AZN",
        role: "OWNER",
        kind: "COMMERCIAL",
      },
    ],
    access: {
      canPostAccounting: true,
      canViewHoldingReports: true,
      permissions,
    },
  };

  const measurements: Array<Record<string, unknown>> = [];
  const consoleByShot = new Map<string, string[]>();

  for (const locale of ["az", "ru"] as const) {
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 1024, height: 768 },
      { width: 390, height: 844 },
    ]) {
      const routes = viewport.width === 390 ? [app.routes[0]] : app.routes;
      const context = await browser.newContext({
        viewport,
        locale: locale === "ru" ? "ru-RU" : "az-AZ",
        timezoneId: "Asia/Baku",
        reducedMotion: "reduce",
      });
      const cookies: { name: string; value: string; domain: string; path: string }[] = [
        { name: "NEXT_LOCALE", value: locale, domain: "127.0.0.1", path: "/" },
        { name: "era_i18n_lang", value: locale, domain: "127.0.0.1", path: "/" },
      ];
      if (app.auth === "satellite" && satelliteToken) {
        cookies.push({ name: "era_session", value: satelliteToken, domain: "127.0.0.1", path: "/" });
      }
      if (app.outletCookie) {
        cookies.push({
          name: "era_fb_outlet_id",
          value: "outlet-demo",
          domain: "127.0.0.1",
          path: "/",
        });
      }
      if (app.auth === "finance") {
        cookies.push({
          name: "erafinance_access_token",
          value: shapeToken,
          domain: "127.0.0.1",
          path: "/",
        });
      }
      await context.addCookies(cookies);
      await context.addInitScript(
        ({ loc, auth, token, userJson, orgsJson, flagsJson }) => {
          const fixed = Date.parse("2026-01-15T10:00:00+04:00");
          const RealDate = Date;
          class FakeDate extends RealDate {
            constructor() {
              super(fixed);
            }
            static now() {
              return fixed;
            }
          }
          FakeDate.UTC = RealDate.UTC;
          FakeDate.parse = RealDate.parse;
          // @ts-expect-error test double
          window.Date = FakeDate;
          try {
            localStorage.setItem("era.sidebar.collapsed", "0");
            localStorage.setItem("erafinance_sidebar_collapsed", "0");
            if (!localStorage.getItem("era.lis.lang")) localStorage.setItem("era.lis.lang", loc);
            if (auth === "platform") localStorage.setItem("era_platform_access_token", token);
            if (auth === "orch") localStorage.setItem("era_orch_access_token", token);
            if (auth === "finance") {
              sessionStorage.setItem("erafinance_access_token", token);
              sessionStorage.setItem("erafinance_user", userJson);
              sessionStorage.setItem("erafinance_organizations", orgsJson);
              sessionStorage.setItem("erafinance_access_flags", flagsJson);
            }
          } catch {
            /* ignore */
          }
        },
        {
          loc: locale,
          auth: app.auth,
          token: shapeToken,
          userJson: JSON.stringify(financeMe.user),
          orgsJson: JSON.stringify(financeMe.organizations),
          flagsJson: JSON.stringify(financeMe.access),
        },
      );

      const page = await context.newPage();
      let mode: "empty" | "fail" = "empty";
      await page.route("**/*", async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        const api = url.pathname.startsWith("/api/") || url.pathname === "/api" || url.pathname.startsWith("/cp/");
        if (!api) {
          await route.continue();
          return;
        }
        const pathname = url.pathname;
        if (
          app.auth === "finance" &&
          (pathname === "/api/subscription/me" || pathname.endsWith("/subscription/me"))
        ) {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              tier: "TIER_1",
              activeModules: [],
              customConfig: null,
              modules: {
                manufacturing: false,
                fixedAssets: false,
                ifrsMapping: false,
                bankingPro: false,
                hrFull: false,
                taxPro: false,
                tradePro: false,
                auditHub: false,
                compliancePro: false,
              },
              quotas: {
                employees: { current: 0, max: null, atLimit: false },
                invoicesThisMonth: { current: 0, max: null, atLimit: false },
                storage: { currentBytes: "0", maxGb: null, atLimit: false },
                whatsappOutbound: { balance: 0, atLimit: false },
              },
              expiresAt: null,
              isTrial: false,
              billingStatus: "ACTIVE",
              readOnly: false,
              trialDaysLeft: null,
            }),
          });
          return;
        }
        if (pathname === "/api/auth/me" || pathname.endsWith("/auth/me")) {
          const body = app.auth === "finance" ? financeMe : me;
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(body),
          });
          return;
        }
        if (mode === "fail" || request.method() !== "GET" || app.auth === "finance") {
          await route.fulfill({
            status: 404,
            contentType: "application/json",
            body: JSON.stringify({ error: "mock" }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ items: [], data: [], total: 0, page: 1, pageSize: 25 }),
        });
      });

      for (const routePath of routes) {
        const errors: string[] = [];
        const onConsole = (msg: { type: () => string; text: () => string }) => {
          if (msg.type() !== "error") return;
          const text = msg.text();
          if (CONSOLE_IGNORE.some((part) => text.includes(part))) return;
          errors.push(text.slice(0, 180));
        };
        page.on("console", onConsole);
        const shoot = async () => {
          const meReady = page
            .waitForResponse(
              (res) => res.url().includes("/api/auth/me") && res.ok(),
              { timeout: 20_000 },
            )
            .catch(() => undefined);
          await page.goto(`${baseURL}${routePath}`, {
            waitUntil: "domcontentloaded",
            timeout: 120_000,
          });
          await meReady;
          await page
            .waitForSelector("header, h1, aside", { timeout: 20_000 })
            .catch(() => undefined);
          await page.waitForSelector("aside nav a", { timeout: 8_000 }).catch(() => undefined);
          if (viewport.width >= 1024) {
            await page.waitForSelector("header", { timeout: 15_000 }).catch(() => undefined);
          }
          await page.addStyleTag({
            content:
              "nextjs-portal,[data-sonner-toaster],[data-sonner-toast],section[aria-label^=Notifications]{display:none!important}",
          });
        };
        mode = "empty";
        await shoot();
        let raw = await page.evaluate(measureShell);
        if ((raw.h1?.count ?? 0) === 0) {
          mode = "fail";
          await shoot();
          raw = await page.evaluate(measureShell);
        }
        page.off("console", onConsole);
        const shot = `${locale}-${viewport.width}-${routePath}`;
        consoleByShot.set(shot, errors.slice(0, 5));
        const rows = contractRows(raw, {
          viewport: viewport.width,
          route: routePath,
          locale,
          summaryHome: Boolean(app.summaryHome),
          mobile: viewport.width < 1024,
        });
        if (errors.length && viewport.width >= 1024) {
          rows.push({
            assertionId: "console.errors",
            expected: "",
            actual: errors.slice(0, 3).join(" | "),
            ok: false,
          });
        }
        for (const row of rows) {
          measurements.push({ ...row, viewport: viewport.width, route: routePath, locale });
        }
        if (process.env.UPDATE_BASELINE === "1" || process.env.SHELL_PARITY_SCREENSHOTS === "1") {
          const dir = path.join(
            "e2e/shell-parity/artifacts/screenshots",
            app.id,
            locale,
            String(viewport.width),
          );
          fs.mkdirSync(dir, { recursive: true });
          const slug = routePath.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "home";
          await page.screenshot({ path: path.join(dir, `${slug}.png`) });
        }
      }
      await context.close();
    }
  }

  const previous = fs.existsSync(allowPath)
    ? (JSON.parse(fs.readFileSync(allowPath, "utf8")) as Record<string, unknown>)
    : {};
  const verdict = evaluateAllowlist(measurements as never, previous);
  if (updateAllowlist) {
    fs.mkdirSync(path.dirname(allowPath), { recursive: true });
    fs.writeFileSync(
      allowPath,
      `${JSON.stringify(nextAllowlist(measurements as never, previous), null, 2)}\n`,
    );
  }
  if (metricsPath) {
    fs.mkdirSync(path.dirname(metricsPath), { recursive: true });
    fs.writeFileSync(
      metricsPath,
      `${JSON.stringify({ id: app.id, measurements }, null, 2)}\n`,
    );
  }
  const summary = {
    app: app.id,
    violations: measurements.filter((row) => row.ok === false).length,
    failures: verdict.failures.length,
    stale: verdict.stale.length,
  };
  console.log(`SHELL_PARITY_SUMMARY ${JSON.stringify(summary)}`);
  if (!updateAllowlist && !verdict.ok) {
    const lines = [
      ...verdict.failures.map(
        (row) => `FAIL ${row.key} expected=${JSON.stringify(row.expected)} actual=${JSON.stringify(row.actual)}`,
      ),
      ...verdict.stale.map((row) => `STALE ${row.key}`),
    ];
    throw new Error(lines.slice(0, 40).join("\n") || "shell contract failed");
  }
});
