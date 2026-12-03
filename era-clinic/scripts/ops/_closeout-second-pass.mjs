import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

function patchOnce(rel, needle, insert) {
  const p = join(root, rel);
  let s = readFileSync(p, "utf8");
  if (s.includes(insert.slice(0, 60))) {
    console.log("already", rel);
    return;
  }
  if (!s.includes(needle)) {
    console.error("MISSING", rel);
    process.exit(1);
  }
  writeFileSync(p, s.replace(needle, insert), "utf8");
  console.log("ok", rel);
}

patchOnce(
  "docs/acceptance/Clinic-Implementation-Matrix.md",
  "**Closeout (2026-12-03 OPEN pin STAFF + roster orphan OPEN):** No new Scaffold ✅.",
  "**Closeout (2026-12-03 OPEN pin STAFF + roster orphan OPEN + second-pass):** No new Scaffold ✅. Second-pass: nurse-day staff bundle unpaid OPEN+STAFF; module-map `/nurse`; Saxla tip `packageAssignAdviceStaffMissing` en/az/ru; CLI-57 nurse red-block prose. ",
);

patchOnce(
  "docs/acceptance/Clinic-Product-Readiness-Matrix.md",
  "**Closeout (2026-12-03 OPEN pin STAFF):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-62 stays SCREEN (plan STAFF on pin; mine queue before check-in). CLI-38/26 SHIPPED deepen. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §11b. `era-readiness-matrix` N/A.",
  "**Closeout (2026-12-03 OPEN pin STAFF + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-62 stays SCREEN (plan STAFF on pin; mine queue before check-in; print bundle + Saxla tip). CLI-38/26 SHIPPED deepen. Does not lift Demo or Pilot. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §11b. `era-readiness-matrix` N/A.",
);

patchOnce(
  "docs/acceptance/Clinic-Sprint-Index.md",
  "**CLI-29/17/68 home Owner KPI + status split (2026-12-03 + second-pass):**",
  "**OPEN pin STAFF (2026-12-03 + second-pass):** CLI-62 SCREEN deepen (pin STAFF; Approve orphan OPEN; mine/print unpaid OPEN+STAFF; Saxla tip). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.\n**CLI-29/17/68 home Owner KPI + status split (2026-12-03 + second-pass):**",
);

patchOnce(
  "docs/COVERAGE_MATRIX.md",
  "| 2026-12-03 | Clinic OPEN pin STAFF + roster orphan OPEN (+ backfill script):",
  `| 2026-12-03 | Clinic OPEN pin STAFF second-pass: nurse-day staff bundle unpaid OPEN+STAFF; module-map /nurse; Saxla tip packageAssignAdviceStaffMissing (en/az/ru); CLI-57 red-block prose. Still SCREEN; AC-CLI-OPEN-ATTEND 🟡; not SHOW. Gate/Demo/Pilot/clinic.yaml untouched. Needs clinic image. era-readiness-matrix N/A. |
| 2026-12-03 | Clinic OPEN pin STAFF + roster orphan OPEN (+ backfill script):`,
);

patchOnce(
  "docs/acceptance/UI-COVERAGE-BOARD.md",
  "| 2026-12-03 | Clinic CLI-62 OPEN pin STAFF + CLI-38 orphan OPEN: still **SCREEN** (UAT §11b open → not SHOW). Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. |",
  `| 2026-12-03 | Clinic CLI-62 OPEN pin STAFF second-pass (print bundle + tip + module-map): still **SCREEN** (UAT §11b open → not SHOW). Gate/Pilot/edition/\`clinic.yaml\` untouched. Needs clinic image. |
| 2026-12-03 | Clinic CLI-62 OPEN pin STAFF + CLI-38 orphan OPEN: still **SCREEN** (UAT §11b open → not SHOW). Gate/Pilot/edition/\`clinic.yaml\` untouched. Needs clinic image. |`,
);

unlinkSync(fileURLToPath(import.meta.url));
