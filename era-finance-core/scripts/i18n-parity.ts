/**
 * Fail if RU / AZ / EN leaf key sets diverge.
 * Run: npm run i18n:parity
 */
import { resources } from "@erafinance/i18n";

function leafKeys(obj: unknown, prefix = ""): string[] {
  if (obj == null) return prefix ? [prefix] : [];
  if (typeof obj !== "object" || Array.isArray(obj)) return [prefix];
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      out.push(...leafKeys(v, p));
    } else {
      out.push(p);
    }
  }
  return out;
}

function main(): void {
  const ru = new Set(
    leafKeys((resources as { ru: { translation: unknown } }).ru.translation),
  );
  const az = new Set(
    leafKeys((resources as { az: { translation: unknown } }).az.translation),
  );
  const en = new Set(
    leafKeys(
      (resources as { en?: { translation?: unknown } }).en?.translation ?? {},
    ),
  );

  const onlyRu = [...ru].filter((k) => !az.has(k) || !en.has(k)).sort();
  const onlyAz = [...az].filter((k) => !ru.has(k)).sort();
  const onlyEn = [...en].filter((k) => !ru.has(k)).sort();

  const ok =
    ru.size === az.size &&
    ru.size === en.size &&
    onlyRu.length === 0 &&
    onlyAz.length === 0 &&
    onlyEn.length === 0;

  console.log(
    JSON.stringify(
      {
        ru: ru.size,
        az: az.size,
        en: en.size,
        onlyRu: onlyRu.length,
        onlyAz: onlyAz.length,
        onlyEn: onlyEn.length,
        ok,
      },
      null,
      2,
    ),
  );

  if (!ok) {
    if (onlyRu.length) {
      console.error("Keys missing in AZ or EN (sample):", onlyRu.slice(0, 30));
    }
    if (onlyAz.length) {
      console.error("AZ-only keys (sample):", onlyAz.slice(0, 30));
    }
    if (onlyEn.length) {
      console.error("EN-only keys (sample):", onlyEn.slice(0, 30));
    }
    process.exit(1);
  }
  console.log("i18n parity: OK (RU ≡ AZ ≡ EN leaf keys)");
}

main();
