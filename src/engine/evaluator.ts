import { createPreamble, isSvgValue, type PreambleHelpers } from './preamble';
import type {
  ColumnDef,
  EvaluatedRow,
  EvaluatedValue,
  EvaluationResult,
  ParsedSheet,
} from './types';

/**
 * Strips JS comments and string literals (excluding template interpolation bodies)
 * so identifier scanning does not treat text inside quotes as column dependencies.
 */
function stripStringsAndComments(source: string): string {
  let out = '';
  let i = 0;
  const len = source.length;

  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];

    // Single-line comment
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < len && source[i] !== '\n') i++;
      out += ' ';
      continue;
    }

    // Multi-line comment
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) i++;
      i += 2;
      out += ' ';
      continue;
    }

    // Single or double quoted string
    if (ch === "'" || ch === '"') {
      const quote = ch;
      i++;
      while (i < len) {
        if (source[i] === '\\') {
          i += 2;
          continue;
        }
        if (source[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      out += ' ';
      continue;
    }

    // Template literal: keep `${ ... }` expressions visible, strip static parts
    if (ch === '`') {
      i++;
      out += ' ';
      while (i < len) {
        if (source[i] === '\\') {
          i += 2;
          continue;
        }
        if (source[i] === '`') {
          i++;
          break;
        }
        if (source[i] === '$' && source[i + 1] === '{') {
          i += 2;
          let depth = 1;
          out += ' ';
          while (i < len && depth > 0) {
            if (source[i] === '{') depth++;
            else if (source[i] === '}') depth--;
            if (depth > 0) out += source[i];
            i++;
          }
          out += ' ';
          continue;
        }
        i++;
      }
      continue;
    }

    out += ch;
    i++;
  }

  return out;
}

/**
 * Finds identifiers from `knownIds` referenced as standalone variables in `expr`
 * (ignoring property accesses like `obj.foo` and object keys like `{ foo: 1 }`).
 */
export function extractReferencedColumns(
  expr: string,
  knownIds: Set<string>,
): string[] {
  const cleaned = stripStringsAndComments(expr);
  const refs = new Set<string>();
  const re = /[A-Za-z_$][A-Za-z0-9_$]*/g;
  let match: RegExpExecArray | null;

  while ((match = re.exec(cleaned)) !== null) {
    const token = match[0];
    if (!knownIds.has(token)) continue;

    // Ignore property access like `.token`
    const prevIdx = match.index - 1;
    let p = prevIdx;
    while (p >= 0 && /\s/.test(cleaned[p])) p--;
    if (p >= 0 && cleaned[p] === '.') continue;

    // Ignore object literal keys like `{ token: value }` (but not ternary `cond ? token : other`)
    let n = match.index + token.length;
    while (n < cleaned.length && /\s/.test(cleaned[n])) n++;
    if (cleaned[n] === ':' && (p < 0 || cleaned[p] === '{' || cleaned[p] === ',')) {
      continue;
    }

    refs.add(token);
  }

  return Array.from(refs);
}

/**
 * Topologically sorts expression columns so dependencies are evaluated first.
 * Throws an Error describing the cycle if a circular dependency exists.
 */
export function resolveEvaluationOrder(columns: ColumnDef[]): string[] {
  const exprCols = columns.filter((c) => c.kind === 'expression');
  const exprIds = new Set(exprCols.map((c) => c.id));

  const deps = new Map<string, string[]>();
  for (const col of exprCols) {
    const referenced = extractReferencedColumns(col.expression ?? '', exprIds);
    if (referenced.includes(col.id)) {
      throw new Error(`Circular dependency: "${col.id}" references itself.`);
    }
    deps.set(col.id, referenced);
  }

  const visited = new Set<string>();
  const visiting = new Set<string>();
  const order: string[] = [];

  function visit(id: string, stack: string[]) {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      const cycleStart = stack.indexOf(id);
      const cyclePath = [...stack.slice(cycleStart), id].join(' -> ');
      throw new Error(`Circular dependency detected: ${cyclePath}`);
    }
    visiting.add(id);
    for (const dep of deps.get(id) ?? []) {
      visit(dep, [...stack, id]);
    }
    visiting.delete(id);
    visited.add(id);
    order.push(id);
  }

  for (const col of exprCols) {
    visit(col.id, []);
  }

  return order;
}

function normalizeValue(raw: unknown): EvaluatedValue {
  if (isSvgValue(raw)) {
    return raw;
  }
  if (raw === null || raw === undefined) {
    return '';
  }
  return String(raw);
}

export async function evaluateSheet(
  sheet: ParsedSheet,
  customPreamble?: Partial<PreambleHelpers>,
): Promise<EvaluationResult> {
  const fatalErrors: string[] = [];
  let evaluationOrder: string[] = [];

  try {
    evaluationOrder = resolveEvaluationOrder(sheet.columns);
  } catch (err) {
    fatalErrors.push(err instanceof Error ? err.message : String(err));
    return {
      columns: sheet.columns,
      evaluationOrder: [],
      rows: [],
      fatalErrors,
      hasErrors: true,
    };
  }

  const preamble = { ...createPreamble(), ...customPreamble };
  const colById = new Map(sheet.columns.map((c) => [c.id, c]));

  // Pre-compile expression functions once for speed & early syntax error detection
  const paramNames = [
    'qr',
    'svg',
    '$row',
    '$sourceRow',
    ...sheet.columns.map((c) => c.id),
  ];

  const compiledExprs = new Map<string, (...args: unknown[]) => unknown>();
  for (const colId of evaluationOrder) {
    const col = colById.get(colId)!;
    try {
      const fn = new Function(
        ...paramNames,
        `"use strict";\nreturn (\n${col.expression ?? ''}\n);`,
      ) as (...args: unknown[]) => unknown;
      compiledExprs.set(colId, fn);
    } catch (err) {
      fatalErrors.push(
        `Syntax error in expression for "${colId}": ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  if (fatalErrors.length > 0) {
    return {
      columns: sheet.columns,
      evaluationOrder,
      rows: [],
      fatalErrors,
      hasErrors: true,
    };
  }

  const evaluatedRows: EvaluatedRow[] = [];
  let hasErrors = false;

  for (let rowIndex = 0; rowIndex < sheet.rows.length; rowIndex++) {
    const row = sheet.rows[rowIndex];
    const values: Record<string, EvaluatedValue> = {};
    const errors: Record<string, string> = {};

    // Seed data column values
    for (const col of sheet.columns) {
      if (col.kind === 'data') {
        values[col.id] = row.data[col.id] ?? '';
      }
    }

    // Evaluate expression columns in topological order
    for (const colId of evaluationOrder) {
      const fn = compiledExprs.get(colId)!;
      const args = [
        preamble.qr,
        preamble.svg,
        rowIndex + 1,
        row.sourceRowNumber,
        ...sheet.columns.map((c) => values[c.id]),
      ];

      try {
        const raw = await fn(...args);
        values[colId] = normalizeValue(raw);
      } catch (err) {
        hasErrors = true;
        errors[colId] = err instanceof Error ? err.message : String(err);
        values[colId] = '';
      }
    }

    evaluatedRows.push({
      rowIndex,
      sourceRowNumber: row.sourceRowNumber,
      values,
      errors,
    });
  }

  return {
    columns: sheet.columns,
    evaluationOrder,
    rows: evaluatedRows,
    fatalErrors,
    hasErrors,
  };
}
