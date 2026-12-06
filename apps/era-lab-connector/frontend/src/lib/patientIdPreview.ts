/** Client-side ID preview (6-digit canon); server normalizes on AssignID. */
export function patientIdPreview(raw: string): { ok: boolean; canon?: string; display?: string; status?: string } | null {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length < 4 || digits.length > 12) {
    return { ok: false, display: raw.trim(), status: 'bad' };
  }
  const canon = digits.slice(-6).padStart(6, '0');
  return { ok: true, canon, display: `P-${canon}`, status: 'ok' };
}

/** @deprecated alias */
export const patientidPreview = patientIdPreview;
