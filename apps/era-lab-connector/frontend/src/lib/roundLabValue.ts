function normalizeNumericSeparators(raw: string): string {
  return raw.trim().replace(',', '.');
}

const PLAIN_NUMERIC = /^-?\d+(\.\d+)?$/;

function roundHalfUpAwayFromZero(value: string, decimals: number): string {
  const neg = value.startsWith('-');
  const abs = neg ? value.slice(1) : value;
  const [intPart, fracPart = ''] = abs.split('.');
  if (decimals <= 0) {
    const first = fracPart[0];
    const roundUp = first != null && Number(first) >= 5;
    let n = BigInt(intPart || '0');
    if (roundUp) n += 1n;
    const out = n.toString();
    return neg ? `-${out}` : out;
  }
  const target = fracPart.padEnd(decimals + 1, '0');
  const keep = target.slice(0, decimals);
  const next = target[decimals];
  let digits = `${intPart || '0'}.${keep}`;
  if (next != null && Number(next) >= 5) {
    const sign = neg ? -1n : 1n;
    const scale = 10n ** BigInt(decimals);
    const parts = digits.replace('-', '').split('.');
    const whole = BigInt(parts[0] || '0');
    const frac = BigInt((parts[1] || '').padEnd(decimals, '0'));
    let total = whole * scale + frac + 1n;
    const newWhole = total / scale;
    const newFrac = total % scale;
    const fracStr = newFrac.toString().padStart(decimals, '0');
    digits = decimals > 0 ? `${newWhole}.${fracStr}` : `${newWhole}`;
    if (sign < 0n) digits = `-${digits}`;
  } else if (decimals > 0) {
    digits = `${intPart || '0'}.${keep.padEnd(decimals, '0')}`;
    if (neg) digits = `-${digits}`;
  } else {
    digits = intPart || '0';
    if (neg) digits = `-${digits}`;
  }
  return digits;
}

export function roundLabValue(raw: string, decimals: number): string {
  const trimmed = raw.trim();
  if (!trimmed) return trimmed;
  const lower = trimmed.toLowerCase();
  if (lower === 'pos' || lower === 'neg' || lower === 'positive' || lower === 'negative') {
    return trimmed;
  }
  const threshold = trimmed.match(/^([<>≤≥]=?)\s*(-?\d+(?:[.,]\d+)?)$/);
  if (threshold) {
    const num = normalizeNumericSeparators(threshold[2]!);
    if (PLAIN_NUMERIC.test(num)) {
      return `${threshold[1]}${roundHalfUpAwayFromZero(num, decimals)}`;
    }
    return trimmed;
  }
  const num = normalizeNumericSeparators(trimmed);
  if (!PLAIN_NUMERIC.test(num)) return trimmed;
  return roundHalfUpAwayFromZero(num, decimals);
}