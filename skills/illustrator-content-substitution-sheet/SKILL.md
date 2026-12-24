---
name: illustrator-content-substitution-sheet
description: Author or edit .xlsx spreadsheets for the Adobe Illustrator Content Substitution plugin (Row 6 identifiers, Row 7 @data or JavaScript expressions, qr(url, options), svg(markup), and Rows 8+ data).
---

# Illustrator Content Substitution — Spreadsheet Authoring Skill

Follow these exact rules whenever creating or editing an `.xlsx` file for the **Adobe Illustrator Content Substitution** plugin.

## 1. File Format & Row/Column Layout
- File type must be `.xlsx` (CSV and `.xls` are rejected).
- Every target sheet MUST keep this exact layout:
  - **Rows 1–5**: Top margin / instructions (always ignored by the plugin). **Never delete or shift these 5 rows.**
  - **Column A (Rows 6+)**: Left margin (always ignored by the plugin; reserved for UX row labels). **All identifiers, expressions, and data start at Column B.**
  - **Row 6 (Column B+)**: Column identifiers — valid, unique JS identifiers (`/^[A-Za-z_$][A-Za-z0-9_$]*$/`). Each matches Illustrator objects named `<{identifier}>` (exact match).
  - **Row 7 (Column B+)**: `@data` (or empty) for raw input columns; any other text is a **JavaScript expression** evaluated per row. Do **not** prefix with `=` (Excel would treat it as an Excel formula instead of plain text).
  - **Rows 8+ (Column B+)**: Data rows — populate **only** `@data` columns. Leave computed columns empty in Rows 8+. Rows where all `@data` cells are empty are skipped.

## 2. Special & Reserved Identifiers (Row 6)
- `__id` *(allowed)*: Optional column (`@data` or expression) whose evaluated string sets the **generated artboard name**. If omitted/empty, defaults to `Row 1` / `행 1`, etc.
- `__index` *(built-in, reserved as column header)*: 1-based row number (`1, 2, 3, ...`) available inside all Row 7 expressions.
- All other `__*` names, plus `qr`, `svg`, and JS reserved keywords, are **reserved** and rejected as Row 6 headers.

## 3. Row 7 Expressions & Output Types
Each Row 7 expression is executed in strict mode as `return (<expr>);` and auto-`await`ed per row.
- **Scope**: All `@data` columns (as `string`), all other computed columns (auto-ordered via dependency graph; no cycles allowed), `__index`, `qr(url, options?)`, and `svg(markup)`.
- **String / number / boolean**: Replaces `TextFrame.contents` preserving character/paragraph styling (`\n` becomes a line break). `null`/`undefined` becomes `""`.
- **`qr(...)` or `svg(...)`**: Imported as a **native editable vector group**, scaled proportionally (contain) and centered inside the `<{identifier}>` placeholder's bounding box at the same layer/group and z-order; placeholder is removed.

## 4. `qr(url, options?)` Reference (`qr-code-styling`)
Wraps `qr-code-styling` with `{ type: 'svg', width: 300, height: 300, margin: 0, ...options, data: String(url) }`. No `await` needed.

```js
qr(url, {
  width: 300,
  height: 300,
  margin: 0,
  qrOptions: { errorCorrectionLevel: 'M' }, // 'L' | 'M' | 'Q' | 'H'
  dotsOptions: {
    type: 'rounded', // 'square' | 'dots' | 'rounded' | 'extra-rounded' | 'classy' | 'classy-rounded'
    color: '#111111',
  },
  cornersSquareOptions: { type: 'extra-rounded', color: '#111111' }, // 'square' | 'dot' | 'extra-rounded'
  cornersDotOptions: { type: 'dot', color: '#111111' },              // 'square' | 'dot'
  backgroundOptions: { color: '#ffffff' },                           // or 'transparent'
})
```

## 5. `svg(markup)` Reference & Recipes
- Custom SVG: `svg(\`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" fill="${color}"/></svg>\`)`
- Zero-padded artboard name (`__id`): `` `${String(__index).padStart(3, '0')}_${name}` ``
- Multi-line text: `` `${name}\n${role}` ``
- Conditional text: `tier === 'VIP' ? 'VIP' : 'GUEST'`
- URL with query params: `` `https://example.com/u/${encodeURIComponent(id)}` ``
- Multi-statement logic (IIFE): `(() => { const s = name.trim(); return s.toUpperCase(); })()`

## 6. Communication Rules with the User
1. **QR Code Customization**: Whenever dealing with QR codes, proactively tell the user that QR **shapes** (dots, corner squares, corner dots), **thickness / margin / density** (size, quiet zone, error correction level), and **colors** (solid, gradients, or transparent background) can all be customized.
2. **Expression Examples**: Whenever creating or changing a Row 7 expression, provide **at least two concrete examples** (sample input → resulting output) for each change so the user can verify the behavior without needing to read JavaScript.
3. **Artboard Naming (`__id`)**: Explicitly ask the user what they want to use as the generated artboard names (`__id`), while also offering an option to let you handle it automatically with a clean default (e.g., `` `${String(__index).padStart(2, '0')}_${name}` ``).

## 7. Verification Checklist
1. Rows 1–5 and Column A (Rows 6+) are untouched; Row 6 (Col B+) = identifiers, Row 7 (Col B+) = `@data` or plain-text JS expressions (no leading `=`), Rows 8+ (Col B+) = data only in `@data` columns.
2. No duplicate, invalid, or reserved identifiers (only `__id` may start with `__`).
3. Tell the user which `<{identifier}>` layer names to place on their Illustrator template artboard.
