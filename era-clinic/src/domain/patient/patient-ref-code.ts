import { composePersonFullName } from "@era/satellite-kit/integration/person-name";

export type PatientNameParts = {
  firstName: string;
  lastName: string;
  middleName?: string | null;
};

/** Denormalized display + search string: Ad [Ata] Soyad. */
export function composeFullName(parts: PatientNameParts): string {
  return composePersonFullName(parts.firstName, parts.middleName, parts.lastName);
}

export function formatPatientRefCode(seq: number): string {
  return `P-${String(seq).padStart(6, "0")}`;
}

export function isLegacyExternalPatientRefCode(refCode: string): boolean {
  const c = refCode.trim();
  return (
    /^wo[-:]patient[-:]/i.test(c) ||
    /^WALKIN-/i.test(c) ||
    /^HOTEL-/i.test(c) ||
    /^MDM-/i.test(c)
  );
}

export function isClinicPatientRefCode(refCode: string): boolean {
  return /^P-\d{6,}$/i.test(refCode.trim());
}

/** Normalize UI/connector input (`000123`, `P-000123`, `p-123`) to clinic `P-######`. */
export function normalizePatientRefLookup(raw: string): string {
  const t = raw.trim();
  if (isClinicPatientRefCode(t)) return t.toUpperCase();
  const digits = t.replace(/\D/g, "");
  if (digits.length >= 1 && digits.length <= 6) {
    return formatPatientRefCode(Number(digits));
  }
  return t;
}

/**
 * Printable specimen label ID: clinic native `P-######` → six digits with leading zeros.
 * Legacy / guest codes → null (label prints with a warning).
 */
export function patientRefCodeToLabelCode(refCode: string | null | undefined): string | null {
  const c = (refCode ?? "").trim();
  if (!c) return null;
  const m = c.match(/^P-(\d{1,6})$/i);
  if (m) return m[1]!.padStart(6, "0");
  const digits = c.replace(/\D/g, "");
  if (digits.length === 6) return digits;
  return null;
}

/** Map legacy display codes back to cutover externalRef when possible. */
export function legacyRefCodeToExternalRef(refCode: string): string | null {
  const c = refCode.trim();
  const m = c.match(/^wo[-:]patient[-:](\d+)$/i);
  if (m) return `wo:patient:${m[1]}`;
  if (/^wo:patient:/i.test(c)) return c.toLowerCase().startsWith("wo:") ? c : null;
  return null;
}
