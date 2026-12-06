import type { Lang, MsgKey } from '../i18n';
import { roundLabValue } from './roundLabValue';

export type LabValueRow = {
  valueRaw?: string;
  valueNorm?: string;
  unitRaw?: string | null;
  decimals?: number | null;
  valueType?: string | null;
  refText?: string | null;
  refRaw?: string | null;
  code?: string | null;
};

export type LabDisplay = {
  displayValue: string;
  unit: string;
  warn?: string;
  /** Spoken expansion of an abbreviation such as g/s. */
  unitHint?: string;
};

const MICRO_UNITS = new Set(['/hpf', '/lpf', 'g/s', 'n/s']);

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

function compactValue(raw: string): string {
  return raw.replace(/\s+/g, '').replace(/,/g, '.').replace(/–/g, '-').toLowerCase();
}

function echoesReference(value: string, refText?: string | null, refRaw?: string | null): boolean {
  const v = compactValue(value);
  if (!v) return false;
  return [refText, refRaw].some((ref) => ref && compactValue(ref) === v);
}

function isMicroscopyUnit(unit: string): boolean {
  return MICRO_UNITS.has(unit.trim().toLowerCase());
}

export function formatLabDisplay(
  row: LabValueRow,
  _lang: Lang,
  tr: (k: MsgKey) => string,
): LabDisplay {
  const primary = (row.valueNorm?.trim() || row.valueRaw?.trim() || '').trim();
  const unit = normalizeUnit(row.unitRaw);
  const microscopy = isMicroscopyUnit(unit);
  const qualitative = String(row.valueType || '').toUpperCase() === 'QUALITATIVE' || microscopy;
  const unitHint = microscopy ? tr('unit.perField' as MsgKey) : undefined;

  if (!primary) {
    if (qualitative) return { displayValue: '—', unit: '', unitHint };
    return { displayValue: '—', unit: '', warn: tr('valueMissingFromDevice') };
  }

  const glossKey = glossaryKey(primary);
  if (glossKey) {
    const localized = tr(glossKey);
    const displayValue = localized !== glossKey ? localized : primary;
    return { displayValue, unit: '', unitHint };
  }

  const rangeLike = isRangeLikeValue(primary) || echoesReference(primary, row.refText, row.refRaw);
  if (!qualitative && rangeLike) {
    return {
      displayValue: '—',
      unit: '',
      warn: tr('valueMissingFromDevice'),
    };
  }

  if (microscopy && isRangeLikeValue(primary)) {
    return { displayValue: primary.replace(/\s+/g, ''), unit, unitHint };
  }

  const displayValue = formatNumericLike(primary, row.decimals ?? null);
  return { displayValue, unit: qualitative && !microscopy ? '' : unit, unitHint };
}