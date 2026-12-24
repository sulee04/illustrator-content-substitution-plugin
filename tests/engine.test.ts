import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import {
  evaluateSheet,
  extractReferencedColumns,
  resolveEvaluationOrder,
} from '../src/engine/evaluator';
import { isSvgValue, qr, svg } from '../src/engine/preamble';
import { TOP_MARGIN_ROWS, parseWorkbook } from '../src/engine/spreadsheet';
import { en } from '../src/i18n/en';
import { ko } from '../src/i18n/ko';

const TOP_MARGIN: unknown[][] = Array.from({ length: TOP_MARGIN_ROWS }, () => []);

function makeXlsxBuffer(sheets: Record<string, unknown[][]>): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  for (const [name, aoa] of Object.entries(sheets)) {
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}

describe('spreadsheet parser', () => {
  it('skips top 5 margin rows and Column A left margin, parsing Row 6 B+ headers, Row 7 directives, and Row 8+ data', () => {
    const buf = makeXlsxBuffer({
      Sheet1: [
        ['Tutorial: Put instructions in rows 1-5'],
        ['Row 6 = identifiers, Row 7 = @data or JS expression, Row 8+ = data'],
        [],
        ['Notes...'],
        ['{{SKILL}}'],
        ['Label (ignored)', '__id', 'name', 'slug', 'url', 'label'],
        ['Expr/Data (ignored)', '`${__index}_${slug}`', '@data', '', '`https://example.com/${slug}`', 'name.toUpperCase()'],
        ['1', '', 'Alice', 'alice', 'ignored cell', 'also ignored'],
        ['2', '', 'Bob', 'bob', '', ''],
      ],
    });

    const parsed = parseWorkbook(buf, 'test.xlsx');
    expect(parsed.columns.map((c) => [c.id, c.kind])).toEqual([
      ['__id', 'expression'],
      ['name', 'data'],
      ['slug', 'data'],
      ['url', 'expression'],
      ['label', 'expression'],
    ]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0].sourceRowNumber).toBe(8);
    expect(parsed.rows[0].data).toEqual({ name: 'Alice', slug: 'alice' });
    expect(parsed.rows[1].sourceRowNumber).toBe(9);
    expect(parsed.rows[1].data).toEqual({ name: 'Bob', slug: 'bob' });
  });

  it('rejects non-.xlsx files such as .csv', () => {
    const buf = new TextEncoder().encode('name\n@data\nAlice').buffer;
    expect(() => parseWorkbook(buf, 'sample.csv')).toThrow(/Only \.xlsx files are supported/);
  });

  it('supports selecting a specific sheet in multi-sheet workbooks even when Column A is blank', () => {
    const buf = makeXlsxBuffer({
      First: [...TOP_MARGIN, ['', 'a'], ['', '@data'], ['', '1']],
      Second: [...TOP_MARGIN, ['', 'b'], ['', '@data'], ['', '2']],
    });

    const parsed = parseWorkbook(buf, 'multi.xlsx', 'Second');
    expect(parsed.sheetName).toBe('Second');
    expect(parsed.sheetNames).toEqual(['First', 'Second']);
    expect(parsed.columns[0].id).toBe('b');
    expect(parsed.rows[0].data).toEqual({ b: '2' });
  });

  it('rejects duplicate, invalid, reserved, and double-underscore identifiers other than __id', () => {
    expect(() =>
      parseWorkbook(
        makeXlsxBuffer({ S: [...TOP_MARGIN, ['', 'name', 'name'], ['', '@data', '@data']] }),
        'dup.xlsx',
      ),
    ).toThrow(/Duplicate identifier/);

    expect(() =>
      parseWorkbook(
        makeXlsxBuffer({ S: [...TOP_MARGIN, ['', 'bad name'], ['', '@data']] }),
        'bad.xlsx',
      ),
    ).toThrow(/Invalid identifier/);

    expect(() =>
      parseWorkbook(
        makeXlsxBuffer({ S: [...TOP_MARGIN, ['', 'qr'], ['', '@data']] }),
        'res.xlsx',
      ),
    ).toThrow(/reserved/);

    expect(() =>
      parseWorkbook(
        makeXlsxBuffer({ S: [...TOP_MARGIN, ['', '__index'], ['', '@data']] }),
        'idx.xlsx',
      ),
    ).toThrow(/reserved/);

    expect(() =>
      parseWorkbook(
        makeXlsxBuffer({ S: [...TOP_MARGIN, ['', '__custom'], ['', '@data']] }),
        'dunder.xlsx',
      ),
    ).toThrow(/reserved/);
  });
});

describe('dependency resolution & evaluator', () => {
  it('ignores identifiers inside string literals, comments, and property accesses', () => {
    const known = new Set(['foo', 'bar', 'baz']);
    const refs = extractReferencedColumns(
      `/* foo */ "foo" + obj.bar + { bar: baz } + \`hello \${foo}\``,
      known,
    );
    expect(refs.sort()).toEqual(['baz', 'foo']);
  });

  it('resolves out-of-order expression dependencies with __id and __index', async () => {
    const buf = makeXlsxBuffer({
      Sheet1: [
        ...TOP_MARGIN,
        ['', '__id', 'greeting', 'fullName', 'first', 'last'],
        ['', '`card-${__index}-${first.toLowerCase()}`', '`Hello, ${fullName}! (#${__index})`', '`${first} ${last}`', '@data', '@data'],
        ['', '', '', '', 'Ada', 'Lovelace'],
        ['', '', '', '', 'Grace', 'Hopper'],
      ],
    });

    const parsed = parseWorkbook(buf, 'order.xlsx');
    expect(resolveEvaluationOrder(parsed.columns)).toEqual(['__id', 'fullName', 'greeting']);

    const progressSteps: Array<[number, number]> = [];
    const result = await evaluateSheet(parsed, {
      onProgress: (done, total) => progressSteps.push([done, total]),
    });

    expect(result.hasErrors).toBe(false);
    expect(progressSteps).toEqual([
      [1, 2],
      [2, 2],
    ]);
    expect(result.rows[0].values).toEqual({
      __id: 'card-1-ada',
      first: 'Ada',
      last: 'Lovelace',
      fullName: 'Ada Lovelace',
      greeting: 'Hello, Ada Lovelace! (#1)',
    });
    expect(result.rows[1].values.__id).toBe('card-2-grace');
    expect(result.rows[1].values.greeting).toBe('Hello, Grace Hopper! (#2)');
  });

  it('detects circular dependencies between expression columns', async () => {
    const buf = makeXlsxBuffer({
      Sheet1: [
        ...TOP_MARGIN,
        ['', 'a', 'b'],
        ['', 'b + 1', 'a + 1'],
      ],
    });

    const parsed = parseWorkbook(buf, 'cycle.xlsx');
    const result = await evaluateSheet(parsed);
    expect(result.hasErrors).toBe(true);
    expect(result.fatalErrors[0]).toMatch(/Circular dependency/);
  });

  it('generates SVG via qr(url, options) and svg() in expressions', async () => {
    const buf = makeXlsxBuffer({
      Sheet1: [
        ...TOP_MARGIN,
        ['', 'slug', 'url', 'qr_code', 'badge_svg'],
        [
          '',
          '@data',
          '`https://example.com/${slug}`',
          `qr(url, { width: 200, height: 200, dotsOptions: { type: 'rounded', color: '#111111' } })`,
          `svg('<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>')`,
        ],
        ['', 'alice', '', '', ''],
      ],
    });

    const parsed = parseWorkbook(buf, 'qr.xlsx');
    const result = await evaluateSheet(parsed);
    expect(result.hasErrors).toBe(false);

    const qrVal = result.rows[0].values.qr_code;
    expect(isSvgValue(qrVal)).toBe(true);
    if (isSvgValue(qrVal)) {
      expect(qrVal.content).toContain('<svg');
      expect(qrVal.content).toContain('</svg>');
    }

    const badgeVal = result.rows[0].values.badge_svg;
    expect(isSvgValue(badgeVal)).toBe(true);
    if (isSvgValue(badgeVal)) {
      expect(badgeVal.content).toContain('<circle');
    }
  });

  it('normalizes null/undefined to empty string and captures runtime errors per row', async () => {
    const buf = makeXlsxBuffer({
      Sheet1: [
        ...TOP_MARGIN,
        ['', 'x', 'nullable', 'boom'],
        ['', '@data', 'x === "empty" ? null : x', 'x === "bad" ? (() => { throw new Error("nope"); })() : "ok"'],
        ['', 'empty', '', ''],
        ['', 'bad', '', ''],
      ],
    });

    const parsed = parseWorkbook(buf, 'err.xlsx');
    const result = await evaluateSheet(parsed);
    expect(result.hasErrors).toBe(true);
    expect(result.rows[0].values.nullable).toBe('');
    expect(result.rows[0].errors).toEqual({});
    expect(result.rows[1].errors.boom).toBe('nope');
  });

  it('validates preamble helpers directly', async () => {
    const res = await qr('https://example.com', { margin: 2 });
    expect(isSvgValue(res)).toBe(true);
    expect(res.content).toContain('<svg');

    expect(() => svg('not an svg')).toThrow(/valid SVG/);
  });

  it('keeps English and Korean i18n resource packs in sync', () => {
    expect(Object.keys(ko).sort()).toEqual(Object.keys(en).sort());
  });
});
