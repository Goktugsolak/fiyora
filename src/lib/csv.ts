// CSV export helpers (RFC 4180, comma separated, CRLF lines, UTF-8 with BOM so spreadsheet apps
// read Turkish characters correctly).
//
// Spreadsheet formula injection: a text cell starting with = + - @ (or tab / carriage return) can
// be executed as a formula when the file is opened. Such text cells are prefixed with an
// apostrophe. Numbers, and decimal strings such as "-10.0" (money/percent values kept as text),
// are written as plain numbers (a negative number stays "-5").

export type CsvCell = string | number | boolean | null | undefined;

const FORMULA_START = /^[=+\-@\t\r]/;
const DECIMAL = /^-?\d+(\.\d+)?$/;

export function csvCell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  let text = typeof value === "string" ? value : String(value);
  if (typeof value === "string" && FORMULA_START.test(text) && !DECIMAL.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) || text !== text.trim() ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(header: readonly string[], rows: readonly (readonly CsvCell[])[]): string {
  const lines = [header, ...rows].map((r) => r.map(csvCell).join(","));
  return `﻿${lines.join("\r\n")}\r\n`;
}
