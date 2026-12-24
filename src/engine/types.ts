export interface SvgValue {
  readonly __type: 'svg';
  readonly content: string;
}

export type EvaluatedValue = string | SvgValue;

export type ColumnKind = 'data' | 'expression';

export interface ColumnDef {
  index: number;
  id: string;
  kind: ColumnKind;
  expression?: string;
}

export interface ParsedSheet {
  fileName: string;
  sheetName: string;
  sheetNames: string[];
  columns: ColumnDef[];
  /** Each entry holds values for `data` columns keyed by column identifier. */
  rows: Array<{
    sourceRowNumber: number;
    data: Record<string, string>;
  }>;
  warnings: string[];
}

export interface EvaluatedRow {
  rowIndex: number; // 0-based
  sourceRowNumber: number; // 1-based spreadsheet row number (3+)
  values: Record<string, EvaluatedValue>;
  errors: Record<string, string>;
}

export interface EvaluationResult {
  columns: ColumnDef[];
  evaluationOrder: string[];
  rows: EvaluatedRow[];
  fatalErrors: string[];
  hasErrors: boolean;
}

export type LayoutMode = 'grid-row' | 'grid-col' | 'single-row' | 'single-col';

export interface LayoutOptions {
  mode: LayoutMode;
  count: number; // columns for grid-row, rows for grid-col
  spacingX: number; // in points
  spacingY: number; // in points
  keepTemplate: boolean;
  artboardNameColumn: string; // empty string = default naming
}

export interface HostSubstitutionPayload {
  layout: LayoutOptions;
  rows: Array<{
    artboardName: string;
    substitutions: Record<
      string,
      | { type: 'text'; value: string }
      | { type: 'svg'; filePath: string }
    >;
  }>;
}

export interface HostExecutionResult {
  ok: boolean;
  createdArtboards: number;
  replacedCount: number;
  warnings: string[];
  error?: string;
}

export interface ActiveDocumentInfo {
  ok: boolean;
  documentName?: string;
  activeArtboardName?: string;
  activeArtboardIndex?: number;
  detectedPlaceholders: string[];
  error?: string;
}
