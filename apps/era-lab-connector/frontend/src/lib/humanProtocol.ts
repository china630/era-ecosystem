/** Human protocol label for port-status table (no raw driver codes). */
export function humanProtocolLabel(device?: string, driver?: string, transport?: string): string {
  const raw = String(driver || device || '').trim().toLowerCase();
  if (raw.includes('mindray') || raw === 'mindray-hl7') return 'HL7 Mindray';
  if (raw.includes('mythic')) return 'Mythic C2';
  if (raw.includes('finecare') || raw.includes('fs-114')) return 'HL7 Finecare';
  const t = String(transport || '').toLowerCase();
  if (t.includes('udp')) return 'UDP';
  if (t.includes('tcp')) return 'TCP';
  if (raw) return raw;
  return '—';
}

export function portFromAddr(addr?: string): string {
  const s = String(addr || '').trim();
  if (!s) return '—';
  const i = s.lastIndexOf(':');
  if (i >= 0 && i < s.length - 1) return s.slice(i + 1);
  return s;
}