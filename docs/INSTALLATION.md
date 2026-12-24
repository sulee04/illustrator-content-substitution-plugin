# Installation Guide

No Node.js, npm, or developer tools are required to install or run this plugin.

---

## Option 1: End-User Installation (`.zxp` — Recommended)

### 1. Download the plugin
Go to the [latest GitHub Release](https://github.com/sulee04/illustrator-content-substitution-plugin/releases/latest) page and download the `.zxp` file for your language:
- **Korean**: `content-substitution-vX.Y.Z-ko.zxp`
- **English**: `content-substitution-vX.Y.Z-en.zxp`

*(Optional: download `sample.xlsx` from the same release to test with.)*

### 2. Install Anastasiy's Extension Manager (one-time)
Download and install [Anastasiy's Extension Manager](https://install.anastasiy.com/) (free, available for macOS and Windows).

### 3. Install the `.zxp`
1. **Quit Adobe Illustrator** completely (`Cmd+Q` on macOS / `Alt+F4` on Windows).
2. Open **Anastasiy's Extension Manager** and select **Adobe Illustrator** in the sidebar.
3. **Drag and drop** the downloaded `.zxp` file into the Extension Manager window and wait for the confirmation message.

### 4. Open in Adobe Illustrator
1. Launch **Adobe Illustrator** and open or create a document.
2. Open the panel from the menu bar:
   - **Window → Extensions → 콘텐츠 치환** *(Korean build)*
   - **Window → Extensions → Content Substitution** *(English build)*
3. If the extension does not show up or appears grayed out, quit both **Creative Cloud (CC)** and **Adobe Illustrator (AI)** completely, then start them again.

---

## Option 2: Developer / Local Build Installation

If you are building from source:

```bash
npm install
npm run build:ko   # or: npm run build:en
```

Then run the local install script (enables CEP `PlayerDebugMode` and installs `dist/` into Adobe's CEP extensions folder):

- **macOS**:
  ```bash
  ./scripts/install-mac.sh
  ```
- **Windows (PowerShell)**:
  ```powershell
  .\scripts\install-win.ps1
  ```

Restart Adobe Illustrator and open **Window → Extensions → 콘텐츠 치환** (or **Content Substitution**).

---

## Uninstalling

- **Installed via `.zxp`**: Open **Anastasiy's Extension Manager**, select **Adobe Illustrator**, choose the plugin, and click **Remove**.
- **Installed via local script**: Delete the `com.rescene.content-substitution` folder from:
  - **macOS**: `~/Library/Application Support/Adobe/CEP/extensions/`
  - **Windows**: `%APPDATA%\Adobe\CEP\extensions\`

---

## Troubleshooting

- **Panel is greyed out under Window → Extensions**:
  1. Make sure a document is open (`Cmd+N` / `Ctrl+N`).
  2. Switch to a standard workspace (**Window → Workspace → Essentials Classic**) and exit any modal edit mode (Artboard / Isolation / Pattern mode).
  3. Refresh the Creative Cloud desktop app (`Cmd+Option+R` on macOS / `Ctrl+Alt+R` on Windows), then restart Illustrator.
