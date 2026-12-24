# Development Guide

## Prerequisites

- **Node.js** 24+ and **npm** 11+
- **Adobe Illustrator** (for testing the ExtendScript host and CEP panel)
- *(No separate `ZXPSignCmd` installation needed — `zxp-provider` is bundled as a devDependency.)*

---

## Project Structure

```text
├── assets/
│   └── template.xlsx         # Source template used to build release/sample.xlsx
├── skills/
│   └── illustrator-content-substitution-sheet/
│       └── SKILL.md          # Agent skill injected into {{SKILL}} in release/sample.xlsx
├── CSXS/
│   └── manifest.xml          # CEP 7.0 manifest (ILST host, Node enabled)
├── src/
│   ├── engine/               # Pure TypeScript spreadsheet parser & expression engine
│   │   ├── spreadsheet.ts    # .xlsx parsing (Rows 1–5 margin, Row 6 IDs, Row 7 directives, Rows 8+ data)
│   │   ├── evaluator.ts      # Dependency graph, topological sort, async JS evaluation
│   │   ├── preamble.ts       # qr(url, options) via qr-code-styling + svg(markup)
│   │   └── types.ts
│   ├── host/
│   │   └── illustrator.jsx   # ExtendScript (ES3): beginBatch / processRow / endBatch
│   ├── i18n/                 # Build-time localization packs (en.ts, ko.ts)
│   └── panel/                # CEP panel UI (HTML, CSS, TS) & CSInterface bridge
├── scripts/
│   ├── assemble-cep.mjs      # Copies manifest.xml (localized <Menu>) & illustrator.jsx into dist/
│   ├── build-sample-xlsx.mjs # Injects skills/.../SKILL.md into assets/template.xlsx -> release/sample.xlsx
│   ├── package-zxp.mjs       # Signs dist/ into release/content-substitution-v<ver>-<lang>.zxp
│   ├── sync-version.mjs      # Syncs package.json version into CSXS/manifest.xml
│   ├── install-mac.sh        # Enables PlayerDebugMode & symlinks dist/ on macOS
│   └── install-win.ps1       # Enables PlayerDebugMode & copies dist/ on Windows
├── tests/
│   ├── engine.test.ts        # Parser, dependency resolution, QR/SVG, i18n parity tests
│   └── version.test.ts       # Enforces package.json <-> CSXS/manifest.xml version sync
└── .github/workflows/
    ├── ci.yml                # Typecheck, test, and ko/en builds on push/PR
    └── release.yml           # Tag-triggered macOS build, ZXP signing, and GitHub Release
```

---

## Local Development

### Install dependencies
```bash
npm install
```

### UI preview in browser (with HMR)
```bash
npm run dev       # English UI
npm run dev:ko    # Korean UI
```
Open `http://localhost:5173/` and resize the viewport to ~`360–420px` wide to match an Illustrator panel. Run `npm run build:sample` and load `release/sample.xlsx` (or `assets/template.xlsx`) directly in the browser to preview parsing, expression evaluation, QR rendering, and layout.

### Live testing inside Adobe Illustrator
1. Build the standalone CEP bundle into `dist/`:
   ```bash
   npm run build:ko   # or: npm run build:en
   ```
2. Install the symlink/copy and enable CEP `PlayerDebugMode`:
   - **macOS**: `./scripts/install-mac.sh`
   - **Windows**: `.\scripts\install-win.ps1`
3. Restart Adobe Illustrator and open **Window → Extensions → 콘텐츠 치환** (or **Content Substitution**).
4. After making changes, re-run `npm run build:ko` and reopen the panel in Illustrator.

### Debugging CEP & ExtendScript
- **CEP logs (macOS)**: `~/Library/Logs/CSXS/CEP12-ILST.log`
- **Verbose CEP logging (macOS)**:
  ```bash
  defaults write com.adobe.CSXS.12 LogLevel 6
  ```
- **ExtendScript (`illustrator.jsx`)**: Runs in ES3 — avoid `let`/`const`, arrow functions, template literals, and modern Array methods.

---

## Testing & Verification

```bash
npm run typecheck   # TypeScript check (tsc --noEmit)
npm test            # Run Vitest suite once
npm run test:watch  # Watch mode
```

---

## Building & Packaging `.zxp`

Language is selected at build time via `PLUGIN_LANG=ko|en` (defaults to `ko` for packaging):

```bash
npm run build:ko     # Assemble dist/ in Korean
npm run build:en     # Assemble dist/ in English

npm run package      # Build & sign Korean .zxp (default)
npm run package:ko   # Build & sign Korean .zxp
npm run package:en   # Build & sign English .zxp
```

Signed packages are written to `release/content-substitution-v<version>-<lang>.zxp` (ignored by git).

### Custom signing certificate (optional)
By default, `scripts/package-zxp.mjs` generates a self-signed certificate at `release/self-signed.p12`. To sign with your own `.p12` certificate:

```bash
ZXP_CERT_PATH=/path/to/cert.p12 ZXP_CERT_PASSWORD=your-password npm run package
```

---

## Versioning & Releases

Use `npm version` to bump the version:

```bash
npm version patch   # e.g. 0.1.1 -> 0.1.2
npm version minor   # e.g. 0.1.1 -> 0.2.0
npm version major   # e.g. 0.1.1 -> 1.0.0
```

The `"version"` hook runs `scripts/sync-version.mjs` to update `CSXS/manifest.xml` (`ExtensionBundleVersion` and `<Extension Version>`), stages it, creates the version commit, and tags `vX.Y.Z`. (`manifest.xml` requires strictly numeric `X.Y.Z` versions.)

Pushing the commit and tag triggers `.github/workflows/release.yml`, which verifies the tag, runs typecheck & tests, signs both Korean and English `.zxp` packages, and publishes a GitHub Release with auto-generated notes:

```bash
git push origin main --follow-tags
```

*(To use a persistent signing certificate in GitHub Actions, set `ZXP_CERT_BASE64` and `ZXP_CERT_PASSWORD` in repository Secrets.)*
