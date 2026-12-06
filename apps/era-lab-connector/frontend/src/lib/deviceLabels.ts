/** Human labels for listener/device driver codes (no raw mindray-hl7 in UI). */
export function humanDeviceLabel(raw: string | undefined | null): string {
  const s = String(raw || '').trim();
  if (!s) return '—';
  const key = s.toLowerCase();
  if (key.includes('mindray') || key.includes('bs-') || key === 'mindray-hl7') {
    return 'Mindray BC (HL7)';
  }
  if (key.includes('mythic')) return 'Mythic 18';
  if (key.includes('finecare') || key.includes('fs-114')) return 'Finecare FS-114';
  return s;
}
