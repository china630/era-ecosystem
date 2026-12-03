/**
 * Idempotent platform seed: instrument_analyte_alias + PROPOSED GRA#/GRA% dictionary rows.
 * Invoked from db:seed chain (no tenant scope).
 */
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const header = lines.shift()?.split(",") ?? [];
  return lines
    .filter((l) => l.trim())
    .map((line) => {
      const cols = [];
      let cur = "";
      let inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          inQ = !inQ;
          continue;
        }
        if (ch === "," && !inQ) {
          cols.push(cur);
          cur = "";
          continue;
        }
        cur += ch;
      }
      cols.push(cur);
      const row = {};
      header.forEach((h, idx) => {
        row[h.trim()] = cols[idx]?.trim() ?? "";
      });
      return row;
    });
}

function mapEvidence(status, evidence) {
  const ev = (evidence || "").toLowerCase();
  const st = (status || "").toLowerCase();
  if (st.includes("ignore") || st.includes("no_era")) return "IGNORED";
  if (ev === "assumed" || st.includes("proposed")) return "PROPOSED";
  return "ACTIVE";
}

function keyKind(row) {
  if (row.device_code && row.device_name) return "code+name";
  if (row.device_name && !row.device_code) return "name";
  return "code";
}

async function main() {
  const csvPath = path.join(path.dirname(new URL(import.meta.url).pathname), "seed-data", "instrument-analyte-aliases.csv");
  const raw = fs.readFileSync(csvPath, "utf8");
  const rows = parseCsv(raw);

  for (const row of rows) {
    const status = mapEvidence(row.status, row.evidence);
    const analyteCode = row.era_code === "__IGNORE__" || status === "IGNORED" ? "__IGNORE__" : row.era_code;
    if (!analyteCode) continue;
    const vendor = row.vendor;
    const model = row.model;
    const protocol = row.protocol;
    if (!vendor || !model || !protocol) continue;
    const deviceNameNorm = row.device_name ? row.device_name.toLowerCase().replace(/\(.*?\)\s*$/u, "").trim() : null;
    await prisma.instrumentAnalyteAlias.upsert({
      where: {
        vendor_model_protocol_keyKind_deviceCode_deviceNameNorm_firmwareFrom: {
          vendor,
          model,
          protocol,
          keyKind: keyKind(row),
          deviceCode: row.device_code || "",
          deviceNameNorm: deviceNameNorm || "",
          firmwareFrom: null,
        },
      },
      create: {
        vendor,
        model,
        protocol,
        keyKind: keyKind(row),
        deviceCode: row.device_code || null,
        deviceNameNorm,
        deviceUnit: row.device_unit || null,
        analyteCode,
        unitFactor: row.unit_factor ? Number(row.unit_factor) : null,
        unitOffset: row.unit_offset ? Number(row.unit_offset) : null,
        evidence: row.evidence?.toUpperCase() || "CAPTURE",
        status,
        note: row.notes || row.loinc_hint || null,
      },
      update: {
        unitFactor: row.unit_factor ? Number(row.unit_factor) : null,
        unitOffset: row.unit_offset ? Number(row.unit_offset) : null,
        status,
        note: row.notes || row.loinc_hint || null,
      },
    });
  }

  const proposedAnalytes = [
    {
      code: "GRA#",
      unit: "10^9/L",
      labelEn: "Granulocytes # (proposed)",
      labelRu: "Гранулоциты # (предложение)",
      labelAz: "Qranulosit # (təklif)",
    },
    {
      code: "GRA%",
      unit: "%",
      labelEn: "Granulocytes % (proposed)",
      labelRu: "Гранулоциты % (предложение)",
      labelAz: "Qranulosit % (təklif)",
    },
  ];
  for (const a of proposedAnalytes) {
    await prisma.analyteDictionary.upsert({
      where: { code: a.code },
      create: { ...a, status: "PROPOSED", valueType: "NUMERIC" },
      update: { status: "PROPOSED", unit: a.unit },
    });
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e);
    prisma.$disconnect();
    process.exit(1);
  });