/** Luhn mod-10 check digit for 10-digit specimen barcodes (9-digit counter + check). */

function validLuhn10(s: string): boolean {
  if (s.length !== 10 || !/^\d+$/.test(s)) return false;
  let sum = 0;
  let alt = false;
  for (let i = s.length - 1; i >= 0; i--) {
    let n = Number(s[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function luhnCheckDigit(nineDigits: string): string {
  const digits = nineDigits.replace(/\D/g, "");
  if (digits.length !== 9) {
    throw new Error("Barcode payload must be 9 digits");
  }
  for (let d = 0; d <= 9; d++) {
    const candidate = `${digits}${d}`;
    if (validLuhn10(candidate)) return candidate;
  }
  throw new Error("Unable to compute Luhn check digit");
}

export function isValidSpecimenBarcode(barcode: string): boolean {
  const d = barcode.replace(/\D/g, "");
  return validLuhn10(d);
}

export function normalizeBarcodeCandidate(barcode?: string, deviceSampleId?: string): string | null {
  const primary = (barcode ?? "").replace(/\D/g, "");
  if (primary.length === 6 && /^\d{6}$/.test(primary)) return primary;
  if (primary.length === 10 && isValidSpecimenBarcode(primary)) return primary;
  const fallback = (deviceSampleId ?? "").replace(/\D/g, "");
  if (fallback.length === 6 && /^\d{6}$/.test(fallback)) return fallback;
  if (fallback.length === 9) {
    const withCheck = luhnCheckDigit(fallback);
    if (isValidSpecimenBarcode(withCheck)) return withCheck;
  }
  if (fallback.length === 10 && isValidSpecimenBarcode(fallback)) return fallback;
  if (primary.length === 10) return primary;
  return null;
}