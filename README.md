# Illustrator Content Substitution Plugin

An Adobe Illustrator CEP plugin that reads `.xlsx` or `.csv` spreadsheets, evaluates JavaScript expressions (including styled SVG QR codes via `qr(url, options)`), duplicates the active artboard into a configurable layout, and replaces all objects named `<{identifier}>`.

## Spreadsheet Format

- **Row 1**: Column identifiers (valid JavaScript names, e.g., `name`, `url`, `qr_code`).
- **Row 2**:
  - `@data` (or empty cell) marks a data column.
  - Any other value is evaluated as a JavaScript expression per row. Expressions may reference data columns, other computed columns (resolved in dependency order), `$row` (1-based row index), `qr(url, options)` (backed by `qr-code-styling`), and `svg(markup)`.
- **Rows 3+**: Data values (read only for `@data` columns).

## Illustrator Template Setup

Name any object on your active artboard `<{identifier}>` in the Layers panel (for example `<{name}>` on a text frame, `<{qr_code}>` on a placeholder rectangle).

- **Strings** replace `TextFrame.contents` while preserving styling.
- **SVGs** are imported as native editable vector groups, proportionally fitted and centered inside the placeholder's bounding box at the same layer and z-order, and the placeholder is removed.

## Build & Test

```bash
npm install
npm test
npm run build
```

`npm run build` outputs a self-contained CEP extension in `dist/` (no runtime `node_modules` needed).

## Installation

### End-User (`.zxp` via Anastasiy's Extension Manager)
1. Build and package a signed `.zxp`:
   ```bash
   npm run package
   ```
2. Drag `release/content-substitution.zxp` into [Anastasiy's Extension Manager](https://install.anastasiy.com/).
3. Restart Adobe Illustrator and open **Window → Extensions (legacy) → Content Substitution**.

### Local / Developer Install
- **macOS**: `./scripts/install-mac.sh`
- **Windows**: `.\scripts\install-win.ps1`
- Restart Adobe Illustrator and open **Window → Extensions (legacy) → Content Substitution**.
