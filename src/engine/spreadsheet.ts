import * as XLSX from 'xlsx';
import type { ColumnDef, ParsedSheet } from './types';

export const SPECIAL_ARTBOARD_ID = '__id';
export const SPECIAL_ROW_INDEX = '__index';
export const TOP_MARGIN_ROWS = 5;
export const LEFT_MARGIN_COLS = 1;
export const HEADER_ROW_INDEX = TOP_MARGIN_ROWS; // 0-based index 5 = Row 6
export const DIRECTIVE_ROW_INDEX = TOP_MARGIN_ROWS + 1; // 0-based index 6 = Row 7
export const DATA_START_ROW_INDEX = TOP_MARGIN_ROWS + 2; // 0-based index 7 = Row 8
export const DATA_START_COL_INDEX = LEFT_MARGIN_COLS; // 0-based index 1 = Column B

const VALID_IDENTIFIER_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const RESERVED_IDENTIFIERS = new Set([
  'qr',
  'svg',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'debugger',
  'default',
  'delete',
  'do',
  'else',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'function',
  'if',
  'import',
  'in',
  'instanceof',
  'new',
  'null',
  'return',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'typeof',
  'var',
  'void',
  'while',
  'with',
  'yield',
  'let',
  'await',
  'async',
]);

export function isDataMarker(cellValue: string): boolean {
  const trimmed = cellValue.trim();
  return trimmed === '' || trimmed.toLowerCase() === '@data';
}

function cellToString(val: unknown): string {
  if (val === null || val === undefined) {
    return '';
  }
  return String(val);
}

export function parseWorkbook(
  buffer: ArrayBuffer,
  fileName: string,
  requestedSheetName?: string,
): ParsedSheet {
  if (!/\.xlsx$/i.test(fileName.trim())) {
    throw new Error(`Unsupported file "${fileName}". Only .xlsx files are supported.`);
  }

  const workbook = XLSX.read(buffer, {
    type: 'array',
    raw: false,
    cellText: true,
    cellDates: false,
  });

  const sheetNames = workbook.SheetNames;
  if (!sheetNames || sheetNames.length === 0) {
    throw new Error('The spreadsheet contains no sheets.');
  }

  const sheetName =
    requestedSheetName && sheetNames.includes(requestedSheetName)
      ? requestedSheetName
      : sheetNames[0];

  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    throw new Error(`Sheet "${sheetName}" could not be loaded.`);
  }

  const ref = sheet['!ref'];
  if (!ref) {
    throw new Error(`Sheet "${sheetName}" is empty.`);
  }
  const decodedRange = XLSX.utils.decode_range(ref);
  const fullRange = {
    s: { r: 0, c: 0 },
    e: decodedRange.e,
  };

  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: true,
    range: fullRange,
  });

  if (rawRows.length <= HEADER_ROW_INDEX) {
    throw new Error(
      `Sheet "${sheetName}" does not contain a header row (expected identifiers on Row ${HEADER_ROW_INDEX + 1} after ${TOP_MARGIN_ROWS} margin rows).`,
    );
  }

  const headerRow = rawRows[HEADER_ROW_INDEX] ?? [];
  const directiveRow = rawRows[DIRECTIVE_ROW_INDEX] ?? [];
  const maxCols = Math.max(headerRow.length, directiveRow.length);

  const columns: ColumnDef[] = [];
  const seenIds = new Set<string>();
  const warnings: string[] = [];

  for (let colIdx = DATA_START_COL_INDEX; colIdx < maxCols; colIdx++) {
    const rawId = cellToString(headerRow[colIdx]).trim();
    if (!rawId) {
      const directiveText = cellToString(directiveRow[colIdx]).trim();
      if (directiveText) {
        warnings.push(
          `Column ${colIdx + 1} has a Row ${DIRECTIVE_ROW_INDEX + 1} directive ("${directiveText}") but no identifier in Row ${HEADER_ROW_INDEX + 1}; skipped.`,
        );
      }
      continue;
    }

    if (!VALID_IDENTIFIER_RE.test(rawId)) {
      throw new Error(
        `Invalid identifier "${rawId}" in column ${colIdx + 1}. Identifiers must be valid JavaScript names (letters, digits, _, $).`,
      );
    }

    // All identifiers starting with "__" are reserved except "__id"
    if (rawId.startsWith('__') && rawId !== SPECIAL_ARTBOARD_ID) {
      throw new Error(
        `Identifier "${rawId}" in column ${colIdx + 1} is reserved (identifiers starting with "__" are reserved, except "${SPECIAL_ARTBOARD_ID}").`,
      );
    }

    if (RESERVED_IDENTIFIERS.has(rawId)) {
      throw new Error(
        `Identifier "${rawId}" in column ${colIdx + 1} is reserved and cannot be used as a column name.`,
      );
    }

    if (seenIds.has(rawId)) {
      throw new Error(
        `Duplicate identifier "${rawId}" found in Row ${HEADER_ROW_INDEX + 1} (column ${colIdx + 1}).`,
      );
    }
    seenIds.add(rawId);

    const directiveRaw = cellToString(directiveRow[colIdx]);
    if (isDataMarker(directiveRaw)) {
      columns.push({
        index: colIdx,
        id: rawId,
        kind: 'data',
      });
    } else {
      columns.push({
        index: colIdx,
        id: rawId,
        kind: 'expression',
        expression: directiveRaw.trim(),
      });
    }
  }

  if (columns.length === 0) {
    throw new Error(`No valid column identifiers were found in Row ${HEADER_ROW_INDEX + 1}.`);
  }

  const dataColumns = columns.filter((c) => c.kind === 'data');
  const rows: ParsedSheet['rows'] = [];

  for (let r = DATA_START_ROW_INDEX; r < rawRows.length; r++) {
    const rawRow = rawRows[r] ?? [];
    const data: Record<string, string> = {};
    let hasAnyValue = false;

    for (const col of dataColumns) {
      const value = cellToString(rawRow[col.index]);
      data[col.id] = value;
      if (value.trim() !== '') {
        hasAnyValue = true;
      }
    }

    if (hasAnyValue) {
      rows.push({
        sourceRowNumber: r + 1,
        data,
      });
    }
  }

  // If the sheet has only expression columns (no @data columns), still emit 1 row.
  if (dataColumns.length === 0 && rows.length === 0) {
    rows.push({
      sourceRowNumber: DATA_START_ROW_INDEX + 1,
      data: {},
    });
  }

  return {
    fileName,
    sheetName,
    sheetNames,
    columns,
    rows,
    warnings,
  };
}
