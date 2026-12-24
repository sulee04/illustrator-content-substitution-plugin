#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="$ROOT_DIR/dist"
RELEASE_DIR="$ROOT_DIR/release"
CERT_PATH="${ZXP_CERT_PATH:-$RELEASE_DIR/self-signed.p12}"
CERT_PASS="${ZXP_CERT_PASSWORD:-content-sub-dev}"
OUT_ZXP="$RELEASE_DIR/content-substitution.zxp"
ZXP_CMD="${ZXPSIGNCMD:-ZXPSignCmd}"

if ! command -v "$ZXP_CMD" >/dev/null 2>&1; then
  echo "Error: ZXPSignCmd not found in PATH."
  echo "Download ZXPSignCmd from https://github.com/Adobe-CEP/CEP-Resources/tree/master/ZXPSignCMD"
  echo "or set ZXPSIGNCMD=/path/to/ZXPSignCmd."
  exit 1
fi

if [ ! -d "$DIST_DIR/CSXS" ]; then
  echo "dist/ not found. Run 'npm run build' first."
  exit 1
fi

mkdir -p "$RELEASE_DIR"

if [ ! -f "$CERT_PATH" ]; then
  echo "Generating self-signed certificate at $CERT_PATH..."
  "$ZXP_CMD" -selfSignedCert US CA "Rescene" "Content Substitution" "$CERT_PASS" "$CERT_PATH"
fi

rm -f "$OUT_ZXP"
echo "Signing $OUT_ZXP..."
"$ZXP_CMD" -sign "$DIST_DIR" "$OUT_ZXP" "$CERT_PATH" "$CERT_PASS"

echo "Built signed ZXP package: $OUT_ZXP"
echo "Install via Anastasiy's Extension Manager (https://install.anastasiy.com/)."
