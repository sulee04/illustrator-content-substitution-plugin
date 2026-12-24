#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="$ROOT_DIR/dist"
EXT_ID="com.rescene.content-substitution"
CEP_EXT_DIR="$HOME/Library/Application Support/Adobe/CEP/extensions"
TARGET="$CEP_EXT_DIR/$EXT_ID"

if [ ! -d "$DIST_DIR/CSXS" ]; then
  echo "dist/ not found. Run 'npm run build' first."
  exit 1
fi

echo "Enabling CEP PlayerDebugMode for CSXS 9-12..."
for ver in 9 10 11 12; do
  defaults write "com.adobe.CSXS.$ver" PlayerDebugMode 1
done

mkdir -p "$CEP_EXT_DIR"
rm -rf "$TARGET"
ln -s "$DIST_DIR" "$TARGET"

echo "Installed symlink:"
echo "  $TARGET -> $DIST_DIR"
echo "Restart Adobe Illustrator and open: Window -> Extensions (legacy) -> Content Substitution"
