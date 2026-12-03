/**
 * Step-0 AZ localization audit for Finance web UI.
 * Compares RU/AZ/EN leaf trees, finds English leftovers in AZ, scans hardcodes.
 *
 * Run: npx tsx scripts/i18n-az-full-audit.ts
 */
import fs from "node:fs";
import path from "node:path";
import {
  extensionResources,
  mergeLocaleResources,
  resources,
} from "@erafinance/i18n";

type LeafMap = Map<string, string>;

function leafPaths(obj: unknown, prefix = ""): [string, string][] {
  const out: [string, string][] = [];
  if (obj == null) return out;
  if (typeof obj !== "object" || Array.isArray(obj)) {
    out.push([prefix, String(obj)]);
    return out;
  }
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      out.push(...leafPaths(v, p));
    } else {
      out.push([p, typeof v === "string" ? v : JSON.stringify(v)]);
    }
  }
  return out;
}

const intentionalKeep = new Set([
  "AZ",
  "RU",
  "EN",
  "IFRS",
  "NAS",
  "MHBS",
  "P&L",
  "F&B POS",
  "F&B",
  "SKU",
  "IBAN",
  "QR",
  "UUID",
  "OSV",
  "PSA",
  "WMS",
  "ADMIN",
  "STATUS",
  "PLATFORM",
  "ACCEPTOR",
  "RETAIL",
  "HOTEL",
  "CLINIC",
  "FINANCE",
  "ERA Finance",
  "e-Qaimə",
  "ƏMAS",
  "VÖEN",
  "FIN",
  "VAT",
  "GL",
  "CRM",
  "POS",
  "PMS",
  "B2B",
  "STO",
  "JSON",
  "PDF",
  "XLSX",
  "CSV",
  "API",
  "SSO",
  "OTP",
  "MDM",
  "HTTP",
  "PATCH",
  "POST",
  "GET",
  "IP",
  "UA",
  "BIC",
  "NBV",
  "UoP",
  "RBP",
  "EQF",
  "SOV",
  "KS",
  "КС",
  "AI",
  "OK",
  "N/A",
  "ID",
]);

function looksEnglishLatin(v: string): boolean {
  if (!v || v.length < 3) return false;
  if (/[əğıöüçşƏĞIİÖÜÇŞ]/.test(v)) return false;
  if (/[А-Яа-яЁё]/.test(v)) return false;
  if (!/^[A-Za-z0-9 .,:;()\/+\-_&#%"'`?!№[\]{}=<>@…]+$/.test(v)) return false;
  if (!/[A-Za-z]{3,}/.test(v)) return false;
  const trimmed = v.trim();
  if (intentionalKeep.has(trimmed) || intentionalKeep.has(trimmed.toUpperCase())) {
    return false;
  }
  if (trimmed.length <= 4 && trimmed === trimmed.toUpperCase()) return false;
  if (/^[A-Z0-9_\-]+$/.test(trimmed) && trimmed.length <= 24) return false;
  return true;
}

const strongEn =
  /\b(Bulk import|Fact queue|Trade credit|Invoice matching|Pay applications|MGMT labor|Buffet FOOD|Could not|Failed to|Loading…|Loading\.\.\.|No records|Reset filters|Deep check|Convert to FIN|Open lines|Open Holding|Save meaning|This month|Assemble now|Download template|Upload failed|Validate|Super-Admin|Risk & Compliance|Audit Hub|Personal net|Non-FOOD|Theoretical|Variance|Reliability|Advanced JSON|Residual buffet|Painted door|Trial quotas|Workforce|Batch update|Book-to-tax|Read status|Ops handoff|Revenue event|Folio post|Settlement|Managed|Platform block|Counterpart(y|ies)|No grants|No channels|No protocols|Create account|Sign in|Register|Issue grant|Issue code|Pull to refresh|Not now|Install|Budget & accounting|Meaning|Month)\b/i;

function walkTs(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    let st: fs.Stats;
    try {
      st = fs.statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      if (name === ".next" || name === "node_modules" || name === "dist") continue;
      walkTs(full, out);
    } else if (/\.(tsx|ts)$/.test(name) && !name.endsWith(".d.ts")) {
      out.push(full);
    }
  }
  return out;
}

/** Heuristic: JSX/TS string literals that look like English UI copy (not keys, imports, urls). */
function scanHardcodedEnglish(file: string): { file: string; line: number; text: string }[] {
  const src = fs.readFileSync(file, "utf8");
  const lines = src.split(/\r?\n/);
  const hits: { file: string; line: number; text: string }[] = [];
  const rel = path.relative(process.cwd(), file).replace(/\\/g, "/");

  // Skip pure i18n / catalog data / chart names
  if (
    rel.includes("/lib/i18n/") ||
    rel.includes("packages/i18n/") ||
    rel.endsWith("chart-account-names-az.ts")
  ) {
    return hits;
  }

  const skipLine =
    /^\s*(\/\/|\/\*|\*|import |export |from |const \w+ = ["'][#./]|className=|data-testid=|href=["']\/|pathname|router\.|prisma\.|fetch\(|apiFetch|console\.|throw new|Error\()/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (skipLine.test(line)) continue;
    if (line.includes("t(") && !/>[^<{]*[A-Za-z]{4,}/.test(line)) {
      // mostly t() usage — still catch literal children
    }

    // JSX text nodes: >English words<
    const jsxText = [...line.matchAll(/>([A-Z][A-Za-z0-9 &/,'-]{3,60})</g)];
    for (const m of jsxText) {
      const text = m[1]!.trim();
      if (looksEnglishLatin(text) || strongEn.test(text)) {
        hits.push({ file: rel, line: i + 1, text });
      }
    }

    // Quoted string assigned to title/label/placeholder/aria/toast without t(
    const attr =
      /\b(title|label|placeholder|aria-label|alt|description|helperText|emptyText|buttonText)\s*=\s*["']([A-Za-z][^"']{2,80})["']/;
    const am = attr.exec(line);
    if (am && !line.includes("t(") && looksEnglishLatin(am[2]!)) {
      hits.push({ file: rel, line: i + 1, text: am[2]! });
    }

    // toast.success/error("English...")
    const toast = /\btoast\.(success|error|info|warning|message)\(\s*["']([^"']{3,120})["']/;
    const tm = toast.exec(line);
    if (tm && looksEnglishLatin(tm[2]!)) {
      hits.push({ file: rel, line: i + 1, text: tm[2]! });
    }
  }
  return hits;
}

function main(): void {
  const merged = mergeLocaleResources(
    resources as { ru: Record<string, unknown>; az: Record<string, unknown> },
    extensionResources as unknown as {
      ru: Record<string, unknown>;
      az: Record<string, unknown>;
    },
  );

  const ru: LeafMap = new Map(
    leafPaths((merged as { ru: { translation: unknown } }).ru.translation),
  );
  const az: LeafMap = new Map(
    leafPaths((merged as { az: { translation: unknown } }).az.translation),
  );
  const enTree =
    (resources as { en?: { translation?: unknown } }).en?.translation ?? {};
  const en: LeafMap = new Map(leafPaths(enTree));

  const onlyRu = [...ru.keys()].filter((k) => !az.has(k)).sort();
  const onlyAz = [...az.keys()].filter((k) => !ru.has(k)).sort();
  const emptyAz = [...az.entries()]
    .filter(([, v]) => !String(v || "").trim())
    .map(([k]) => k)
    .sort();
  const enNotInRu = [...en.keys()].filter((k) => !ru.has(k)).sort();

  const azEnglishLatin: { key: string; az: string; ru: string | null; en: string | null }[] =
    [];
  const azStrongEn: { key: string; az: string; ru: string | null }[] = [];
  const azEqualsEn: { key: string; value: string }[] = [];
  let azEqualsRu = 0;

  for (const [k, v] of az.entries()) {
    if (ru.get(k) === v) azEqualsRu++;
    if (en.has(k) && en.get(k) === v && String(v).length > 3) {
      azEqualsEn.push({ key: k, value: v });
    }
    if (looksEnglishLatin(v)) {
      azEnglishLatin.push({
        key: k,
        az: v,
        ru: ru.get(k) ?? null,
        en: en.get(k) ?? null,
      });
    }
    if (strongEn.test(v)) {
      azStrongEn.push({ key: k, az: v, ru: ru.get(k) ?? null });
    }
  }
  azEnglishLatin.sort((a, b) => a.key.localeCompare(b.key));
  azStrongEn.sort((a, b) => a.key.localeCompare(b.key));
  azEqualsEn.sort((a, b) => a.key.localeCompare(b.key));

  const scanRoots = [
    path.join(process.cwd(), "apps/web/app"),
    path.join(process.cwd(), "apps/web/components"),
    path.join(process.cwd(), "apps/web/lib"),
    path.join(process.cwd(), "apps/extension/src"),
  ];
  const hardHits: { file: string; line: number; text: string }[] = [];
  for (const root of scanRoots) {
    for (const f of walkTs(root)) {
      hardHits.push(...scanHardcodedEnglish(f));
    }
  }
  hardHits.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);

  const report = {
    generatedAt: new Date().toISOString(),
    policyNote:
      "Product UI locales are RU + AZ (parity required). EN is a partial overlay / fallback bridge, not a third equal dictionary — equalizing EN leaf count to RU is out of TZ §17 unless product expands supportedLngs intentionally.",
    counts: {
      ruLeaves: ru.size,
      azLeaves: az.size,
      enLeaves: en.size,
      deltaRuMinusAz: ru.size - az.size,
      keysInRuMissingInAz: onlyRu.length,
      keysInAzMissingInRu: onlyAz.length,
      emptyAzValues: emptyAz.length,
      enKeysNotInRu: enNotInRu.length,
      ruKeysWithoutEnOverlay: [...ru.keys()].filter((k) => !en.has(k)).length,
      azEqualsEnOverlay: azEqualsEn.length,
      azEqualsRuValue: azEqualsRu,
      azLooksEnglishLatin: azEnglishLatin.length,
      azStrongEnglishPhrase: azStrongEn.length,
      hardcodedUiHitsHeuristic: hardHits.length,
    },
    onlyRu,
    onlyAz,
    emptyAz,
    enNotInRu,
    azStrongEn,
    azEnglishLatin,
    azEqualsEnOverlay: azEqualsEn,
    hardcodedUiHits: hardHits,
  };

  const outJson = path.join(process.cwd(), "i18n-az-full-audit.json");
  fs.writeFileSync(outJson, JSON.stringify(report, null, 2), "utf8");

  const summaryLines = [
    "=== Finance i18n AZ full audit (step 0) ===",
    `RU leaves:  ${report.counts.ruLeaves}`,
    `AZ leaves:  ${report.counts.azLeaves}  (delta vs RU: ${report.counts.deltaRuMinusAz})`,
    `EN overlay: ${report.counts.enLeaves}  (NOT required = RU; TZ: partial overlay)`,
    `RU keys missing in AZ: ${report.counts.keysInRuMissingInAz}`,
    `AZ keys missing in RU: ${report.counts.keysInAzMissingInRu}`,
    `Empty AZ values: ${report.counts.emptyAzValues}`,
    `AZ == EN overlay value: ${report.counts.azEqualsEnOverlay}`,
    `AZ looks English (latin heuristic): ${report.counts.azLooksEnglishLatin}`,
    `AZ strong English phrases: ${report.counts.azStrongEnglishPhrase}`,
    `Hardcoded UI hits (heuristic): ${report.counts.hardcodedUiHitsHeuristic}`,
    "",
    `Wrote ${outJson}`,
  ];
  console.log(summaryLines.join("\n"));

  if (onlyRu.length) {
    console.log("\n--- RU keys missing in AZ ---");
    for (const k of onlyRu) console.log(k);
  }
  if (azStrongEn.length) {
    console.log("\n--- Strong English in AZ (sample up to 80) ---");
    for (const r of azStrongEn.slice(0, 80)) {
      console.log(`${r.key}: ${r.az}`);
    }
  }
  if (hardHits.length) {
    console.log("\n--- Hardcoded UI hits (sample up to 60) ---");
    for (const h of hardHits.slice(0, 60)) {
      console.log(`${h.file}:${h.line}  ${h.text}`);
    }
  }
}

main();
