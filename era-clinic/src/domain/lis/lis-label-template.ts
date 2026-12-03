/** Pure TSPL/PDF helpers — safe for client components (no Prisma). */

export const DEFAULT_TSPL_LABEL_BODY = `SIZE 50 mm,25 mm
GAP 2 mm,0
DIRECTION 1
CLS
BARCODE 20,50,"128",60,1,0,2,2,"{{labelCode}}"
TEXT 20,20,"0",0,1,1,"{{containerLabel}}"
TEXT 20,130,"0",0,1,1,"{{patientShort}} {{birthYear}}"
TEXT 20,160,"0",0,1,1,"{{collectedAt}}"
PRINT {{copies}}
`;

export type LabelRenderContext = {
  /** Internal Luhn specimen key (not printed when labelCode is set). */
  barcode: string;
  /** Patient-facing Code128 payload (6 digits). */
  labelCode: string | null;
  patientShort: string;
  birthYear: string;
  containerLabel: string;
  collectedAt: string;
  copies: number;
};

/** XML/SVG text node escape — prevents XSS in browser labels. */
export function escapeXmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function printableBarcode(ctx: LabelRenderContext): string {
  return ctx.labelCode?.trim() || ctx.barcode;
}

export function renderLabelTemplate(body: string, ctx: LabelRenderContext): string {
  const code = printableBarcode(ctx);
  return body
    .replace(/\{\{labelCode\}\}/g, ctx.labelCode ?? "")
    .replace(/\{\{barcode\}\}/g, code)
    .replace(/\{\{patientShort\}\}/g, ctx.patientShort)
    .replace(/\{\{birthYear\}\}/g, ctx.birthYear)
    .replace(/\{\{containerLabel\}\}/g, ctx.containerLabel)
    .replace(/\{\{collectedAt\}\}/g, ctx.collectedAt)
    .replace(/\{\{copies\}\}/g, String(ctx.copies));
}

const CODE128_PATTERNS: readonly string[] = [
  "11011001100",
  "11001101100",
  "11001100110",
  "10010011000",
  "10010001100",
  "10001001100",
  "10011001000",
  "10011000100",
  "10001100100",
  "11001001000",
  "11001000100",
  "11000100100",
  "10110011100",
  "10011011100",
  "10011001110",
  "10111001100",
  "10011101100",
  "10011100110",
  "11001110010",
  "11001011100",
  "11001001110",
  "11011100100",
  "11001110100",
  "11101101110",
  "11101001100",
  "11100101100",
  "11100100110",
  "11101100100",
  "11100110100",
  "11100110010",
  "11011011000",
  "11011000110",
  "11000110110",
  "10100011000",
  "10001011000",
  "10001000110",
  "10110001000",
  "10001101000",
  "10001100010",
  "11010001000",
  "11000101000",
  "11000100010",
  "10110111000",
  "10110001110",
  "10001101110",
  "10111011000",
  "10111000110",
  "10001110110",
  "11101110110",
  "11010001110",
  "11000101110",
  "11011101000",
  "11011100010",
  "11011101110",
  "11101011000",
  "11101000110",
  "11100010110",
  "11101101000",
  "11101100010",
  "11100011010",
  "11101111010",
  "11001001010",
  "11110001010",
  "10100110000",
  "10100001100",
  "10010110000",
  "10010000110",
  "10000101100",
  "10000100110",
  "10110010000",
  "10110000100",
  "10011010000",
  "10011000010",
  "10000110100",
  "10000110010",
  "11000010010",
  "11001010000",
  "11110111010",
  "11000010100",
  "10001111010",
  "10100111100",
  "10010111100",
  "10010011110",
  "10111100100",
  "10011110100",
  "10011110010",
  "11110100100",
  "11110010100",
  "11110010010",
  "11011011110",
  "11011110110",
  "11110110110",
  "10101111000",
  "10100011110",
  "10001011110",
  "10111101000",
  "10111100010",
  "11110101000",
  "11110100010",
  "10111011110",
  "10111101110",
  "11101011110",
  "11110101110",
  "11010000100",
  "11010010000",
  "11010011100",
  "1100011101011",
];

const CODE128_START_C = 105;
const CODE128_STOP = 106;

function code128Checksum(symbols: number[]): number {
  let sum = symbols[0]!;
  for (let i = 1; i < symbols.length; i++) {
    sum += symbols[i]! * i;
  }
  return sum % 103;
}

/** Encode numeric payload as Code128 subset C (includes start/check/stop). */
export function encodeCode128C(digits: string): number[] {
  const clean = digits.replace(/\D/g, "");
  if (clean.length === 0) throw new Error("Code128 requires digits");
  const padded = clean.length % 2 === 1 ? `0${clean}` : clean;
  const symbols: number[] = [CODE128_START_C];
  for (let i = 0; i < padded.length; i += 2) {
    symbols.push(parseInt(padded.slice(i, i + 2), 10));
  }
  symbols.push(code128Checksum(symbols));
  symbols.push(CODE128_STOP);
  return symbols;
}

function patternForSymbol(symbol: number): string {
  const pattern = CODE128_PATTERNS[symbol];
  if (!pattern) throw new Error(`Unknown Code128 symbol ${symbol}`);
  return pattern;
}

function svgCode128Bars(
  digits: string,
  x: number,
  y: number,
  moduleWidth: number,
  barHeight: number,
): string {
  const symbols = encodeCode128C(digits);
  let cursor = x;
  const quiet = moduleWidth * 10;
  cursor += quiet;
  let rects = "";
  for (const sym of symbols) {
    const pattern = patternForSymbol(sym);
    for (let i = 0; i < pattern.length; i++) {
      if (pattern[i] === "1") {
        rects += `<rect x="${cursor}" y="${y}" width="${moduleWidth}" height="${barHeight}" fill="black"/>`;
      }
      cursor += moduleWidth;
    }
  }
  cursor += quiet;
  return rects;
}

export function buildPdfLabelSvg(ctx: LabelRenderContext, widthMm: number, heightMm: number): string {
  const w = widthMm * 3.78;
  const h = heightMm * 3.78;
  const code = printableBarcode(ctx);
  const labelLarge = ctx.labelCode ?? code;
  const patient = escapeXmlText(ctx.patientShort);
  const birth = escapeXmlText(ctx.birthYear);
  const container = escapeXmlText(ctx.containerLabel);
  const collected = escapeXmlText(ctx.collectedAt);
  const bars = /^\d+$/.test(code)
    ? svgCode128Bars(code, 8, 52, 1.4, 32)
  : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="100%" height="100%" fill="white"/>
  <text x="8" y="16" font-family="sans-serif" font-size="9">${container}</text>
  <text x="8" y="42" font-family="sans-serif" font-size="16" font-weight="600">${escapeXmlText(labelLarge)}</text>
  ${bars}
  <text x="8" y="96" font-family="sans-serif" font-size="10">${patient} ${birth}</text>
  <text x="8" y="110" font-family="sans-serif" font-size="9">${collected}</text>
</svg>`;
}