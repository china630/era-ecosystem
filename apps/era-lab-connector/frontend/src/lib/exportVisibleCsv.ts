export type CsvTable = {
  filename: string;
  headers: string[];
  rows: string[][];
};

function escapeCell(v: string): string {
  const s = String(v ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildCsv(table: CsvTable): string {
  const lines = [table.headers.map(escapeCell).join(',')];
  for (const row of table.rows) {
    lines.push(row.map(escapeCell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function downloadCsv(table: CsvTable): void {
  const blob = new Blob([buildCsv(table)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = table.filename;
  a.click();
  URL.revokeObjectURL(url);
}
