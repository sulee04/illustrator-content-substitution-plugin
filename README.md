# Illustrator Content Substitution Plugin

An Adobe Illustrator CEP plugin that reads `.xlsx` spreadsheets, evaluates JavaScript expressions (including styled SVG QR codes via `qr(url, options)`), duplicates the active artboard into a configurable layout, and replaces all objects named `<{identifier}>`.

## Spreadsheet Format

- **Rows 1–5**: 5 top margin rows reserved for tutorial/instructions (ignored by the parser).
- **Row 6**: Column identifiers (valid JavaScript names, e.g., `name`, `url`, `qr_code`).
  - `__id`: Special identifier whose value sets the generated artboard's name.
  - `__index`: Built-in 1-based row counter (`1, 2, 3, ...`) available inside expressions.
  - All other identifiers starting with `__` are reserved.
- **Row 7**:
  - `@data` (or empty cell) marks a data column.
  - Any other value is evaluated as a JavaScript expression per row. Expressions may reference data columns, other computed columns (resolved in dependency order), `__index`, `qr(url, options)` (backed by `qr-code-styling`), and `svg(markup)`.
- **Rows 8+**: Data values (read only for `@data` columns).

## Build & Test

```bash
npm install
npm test
npm run build        # English (default)
npm run build:ko     # Korean
```

Language is selected at build time via `PLUGIN_LANG=en|ko`.

## Packaging & Installation

### End-User (`.zxp` via Anastasiy's Extension Manager)
1. Build and sign a `.zxp` package:
   ```bash
   npm run package      # Korean (default)
   npm run package:en   # English
   ```
2. Drag `release/content-substitution.zxp` into [Anastasiy's Extension Manager](https://install.anastasiy.com/).
3. Restart Adobe Illustrator and open **Window → Extensions → Content Substitution** (or **콘텐츠 치환**).

### Local / Developer Install
- **macOS**: `./scripts/install-mac.sh`
- **Windows**: `.\scripts\install-win.ps1`
- Restart Adobe Illustrator and open **Window → Extensions → Content Substitution**.

## Versioning & Releases

Bump versions with `npm version`:

```bash
npm version patch   # 1.0.0 -> 1.0.1
npm version minor   # 1.0.0 -> 1.1.0
npm version major   # 1.0.0 -> 2.0.0
```

This automatically syncs `CSXS/manifest.xml` (`ExtensionBundleVersion` and `<Extension Version>`), commits both files, and creates the `vX.Y.Z` git tag. Then run `npm run package` to build `release/content-substitution-vX.Y.Z-ko.zxp`.
