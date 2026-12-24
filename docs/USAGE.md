# Usage Guide

This plugin reads an `.xlsx` spreadsheet, evaluates JavaScript expressions per row (including styled SVG QR codes), duplicates your active Illustrator artboard into a chosen layout, and replaces every matching `<{identifier}>` placeholder.

---

## 1. Prepare Your Illustrator Template

1. Open your document and select the **template artboard** you want to duplicate.
2. In the **Layers** panel, rename each object you want substituted to `<{identifier}>` (exact match, including angle and curly brackets):
   - **Text placeholders**: Name a `TextFrame` e.g. `<{name}>` or `<{badge_label}>`.
   - **SVG / QR placeholders**: Draw a rectangle (or any shape/group) where the SVG should appear and name it e.g. `<{qr_code}>`.
3. Placeholders can live inside nested groups or any unlocked, visible layer overlapping the active artboard.

---

## 2. Prepare Your `.xlsx` Spreadsheet

Only `.xlsx` files are supported. Each sheet follows this fixed row layout:

| Area | Purpose |
| :--- | :--- |
| **Rows 1–5** | **Top margin** — reserved for tutorials, notes, or instructions (ignored by the plugin, whether filled or blank). |
| **Column A (Rows 6+)** | **Left margin** — ignored by the plugin (reserved for row labels). All identifiers, expressions, and data start at **Column B**. |
| **Row 6 (Col B+)** | **Identifiers** — valid JavaScript names matching `<{identifier}>` in Illustrator. |
| **Row 7 (Col B+)** | **Column mode** — `@data` (or leave empty) for raw input columns, or a **JavaScript expression** for computed columns. |
| **Rows 8+ (Col B+)** | **Data rows** — read only for `@data` columns. Empty rows are skipped. |

### Special & Reserved Identifiers
- **`__id`**: Optional column (can be `@data` or an expression) whose evaluated value sets the **name of each generated artboard**. If omitted or empty, artboards are named `Row 1`, `Row 2`, etc.
- **`__index`**: Built-in **1-based row counter** (`1, 2, 3, ...`) available inside any expression. Cannot be used as a column header.
- **All other `__*` names** (starting with double underscore) are reserved and rejected.

### Example (Rows 6–9)

| `__id` | `name` | `slug` | `url` | `qr_code` |
| :--- | :--- | :--- | :--- | :--- |
| `` `${String(__index).padStart(2, '0')}_${slug}` `` | `@data` | `@data` | `` `https://example.com/u/${slug}` `` | `qr(url, { dotsOptions: { type: 'rounded' } })` |
| | `Alice Kim` | `alice-kim` | | |
| | `Bob Park` | `bob-park` | | |

Download `sample.xlsx` from the latest release (built from [assets/template.xlsx](../assets/template.xlsx) with [SKILL.md](../skills/illustrator-content-substitution-sheet/SKILL.md) embedded in Rows 1–5) — you can drop it directly into an AI agent and describe what you want.

---

## 3. Writing Expressions & Preamble Helpers

Row 7 expressions are standard JavaScript and may reference:
- Any `@data` column in the same row
- Any other computed column (resolved automatically in dependency order; circular dependencies are reported before modifying Illustrator)
- `__index` (1-based row number)

### Built-in Helpers

#### `qr(url, options?)`
Generates an SVG QR code powered by [`qr-code-styling`](https://github.com/kozakdenys/qr-code-styling). All `qr-code-styling` options are exposed in `options` (no `await` needed):

```js
qr(url, {
  width: 300,
  height: 300,
  margin: 0,
  dotsOptions: { type: 'rounded', color: '#111111' },
  cornersSquareOptions: { type: 'extra-rounded', color: '#111111' },
  cornersDotOptions: { type: 'dot', color: '#111111' },
  backgroundOptions: { color: '#ffffff' },
  qrOptions: { errorCorrectionLevel: 'M' },
})
```

#### `svg(markup)`
Marks a raw SVG string as an SVG output so it is imported as vector artwork instead of text:

```js
svg(`<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#111"/></svg>`)
```

---

## 4. Substitution Rules

- **String results**: Replaces `TextFrame.contents` while preserving existing character and paragraph styling. `\n` is converted to Illustrator line breaks; `null`/`undefined` becomes an empty string. If a string matches a non-`TextFrame` object, it is skipped with a warning.
- **SVG results**: Imported as a **native editable vector group**, scaled proportionally (contain) and centered inside the placeholder's bounding box, placed at the exact same layer/group and z-order, and the placeholder object is removed.

---

## 5. Running the Plugin

1. Open **Window → Extensions → 콘텐츠 치환** (or **Content Substitution**).
2. Check the **Info** grid at the top:
   - **Document / Artboard / Detected** show your active document, active artboard, and all detected `<{identifier}>` placeholders. Click **Refresh** anytime after editing your template.
   - **Source**: Click **Choose** (`선택`) to pick your `.xlsx` file. If the workbook has multiple sheets, a **Sheet** row appears to pick the target sheet.
3. *(Optional)* Expand **Artboard Layout** to configure:
   - **Arrangement**: Grid by Row, Grid by Column, Single Row, or Single Column
   - **Columns / Rows** count and **Gap X / Gap Y (pt)**
   - **Keep original template artboard** (enabled by default; uncheck to remove the template after generation)
4. *(Optional)* Expand **Preview** to inspect evaluated text and QR/SVG thumbnails before running. Any syntax, cycle, or runtime expression errors are shown immediately and block execution until fixed.
5. Click **Substitute** (`치환`). A live progress bar tracks row-by-row generation, followed by a summary of created artboards, replaced items, and any warnings.
