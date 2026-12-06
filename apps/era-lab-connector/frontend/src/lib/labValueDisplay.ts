import type { Lang, MsgKey } from '../i18n';
import { roundLabValue } from './roundLabValue';

export type LabValueRow = {
  valueRaw?: string;
  valueNorm?: string;
  unitRaw?: string | null;
  decimals?: number | null;
};

export type LabDisplay = {
  displayValue: string;
  unit: string;
  warn?: string;
};

const GLOSSARY_CODES = new Set([
  'NEGATIVE',
  'NONE',
  'CLEAR',
  'LIGHT_YELLOW',
  'URIC_ACID_MOD',
]);

const RANGE_CORE = /^-?\d+(?:[.,]\d+)?\s*-\s*-?\d+(?:[.,]\d+)?(?:\s|$|[#%/]|×|x)/i;
const PLAIN_NUMERIC = /^-?\d+([.,]\d+)?$/;

export function isRangeLikeValue(raw: string | undefined | null): boolean {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return false;
  if (GLOSSARY_CODES.has(trimmed.toUpperCase())) return false;
  if (/^[<>≤≥]=?\s*-?\d/.test(trimmed)) return false;
  return RANGE_CORE.test(trimmed) || /^\d+(?:[.,]\d+)?\s*-\s*\d+(?:[.,]\d+)?$/.test(trimmed);
}

export function normalizeUnit(unit: string | null | undefined): string {
  const u = String(unit ?? '').trim();
  if (!u) return '';
  const compact = u.toLowerCase().replace(/\s+/g, ' ');
  if (compact === 'mm/san' || compact === 'mm/sec' || compact === 'mm/second') return 'mm/saat';
  if (/^x\s*10\s*\^?\s*9\s*\/\s*l$/i.test(u.replace(/\s+/g, ' '))) return '×10⁹/L';
  if (/10\s*\^?\s*9\s*\/\s*l/i.test(u)) return '×10⁹/L';
  return u;
}

function glossaryKey(code: string): MsgKey | null {
  const upper = code.trim().toUpperCase();
  if (!GLOSSARY_CODES.has(upper)) return null;
  return `glossary.${upper}` as MsgKey;
}

function formatNumericLike(raw: string, decimals: number | null | undefined): string {
  const trimmed = raw.trim();
  if (typeof decimals === 'number' && Number.isFinite(decimals)) {
    return roundLabValue(trimmed, decimals);
  }
  const normalized = trimmed.replace(',', '.');
  if (PLAIN_NUMERIC.test(normalized)) return trimmed;
  return trimmed;
}

export function formatLabDisplay(
  row: LabValueRow,
  _lang: Lang,
  tr: (k: MsgKey) => string,
): LabDisplay {
  const primary = (row.valueNorm?.trim() || row.valueRaw?.trim() || '').trim();

  if (isRangeLikeValue(primary)) {
    return {
      displayValue: '—',
      unit: '',
      warn: tr('valueMissingFromDevice'),
    };
  }

  const glossKey = glossaryKey(primary);
  if (glossKey) {
    const localized = tr(glossKey);
    const displayValue = localized !== glossKey ? localized : primary;
    return { displayValue, unit: '' };
  }

  const displayValue = primary ? formatNumericLike(primary, row.decimals ?? null) : '—';
  const unit = normalizeUnit(row.unitRaw);
  return { displayValue, unit };
}