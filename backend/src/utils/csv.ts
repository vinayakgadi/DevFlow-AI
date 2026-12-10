/**
 * Escapes a single CSV value strictly according to RFC 4180:
 * - Converts null/undefined to empty string
 * - Formats Date objects as ISO-8601 strings
 * - Quotes values containing commas, double quotes, CR, or LF
 * - Doubles embedded double quotes
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }

  let str = value instanceof Date ? value.toISOString() : String(value);

  // Guard against spreadsheet formula injection without altering normal negative numbers or ISO dates
  if (typeof value === 'string' && /^[=+\t@]/.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an RFC-4180 CSV string from header labels and row matrices.
 * Handles empty datasets cleanly by emitting the header row.
 */
export function buildCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(',');
  if (rows.length === 0) {
    return `${headerLine}\r\n`;
  }
  const bodyLines = rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(','));
  return `${[headerLine, ...bodyLines].join('\r\n')}\r\n`;
}
