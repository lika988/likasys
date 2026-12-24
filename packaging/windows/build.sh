#!/usr/bin/env bash
# LIKAsys — ndërtim i instaluesit për Windows (NSIS + Node.js).
# Burimet: NSIS bundle (i arkivuar këtu), Node.js për Win nga PyPI, logo nga repo-ja.
# Rezultati: desktop/release/LIKAsys-<version>-Setup.exe
set -euo pipefail

WIN_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$WIN_DIR/../.." && pwd)"
CACHE="$WIN_DIR/.cache"
BUILD="$WIN_DIR/build"
PAYLOAD="$BUILD/payload"
OUT_DIR="$ROOT/desktop/release"
VERSION="$(node -p "require('$ROOT/package.json').version")"

NSIS_TGZ="$WIN_DIR/nsis-bundle-3.13.tar.gz"
NSIS_BUNDLE="$CACHE/nsis-bundle/nsis-bundle"
MAKENSIS="$NSIS_BUNDLE/linux/x64/makensis"
export NSISDIR="$NSIS_BUNDLE/windows"

NODE_WHEEL_URL="https://files.pythonhosted.org/packages/88/d1/e3be8fa327a795bcaf7a19cd84299e338a7bce32ff0665fdce9cfa22573c/nodejs_wheel_binaries-24.19.0-py2.py3-none-win_amd64.whl"

log() { echo "==> $*"; }

# 1) NSIS (makensis linux) ---------------------------------------------------
if [ ! -x "$MAKENSIS" ]; then
  log "Ekstraktoj NSIS bundle..."
  mkdir -p "$CACHE/nsis-bundle"
  tar -xzf "$NSIS_TGZ" -C "$CACHE/nsis-bundle"
  chmod +x "$MAKENSIS"
fi

# 2) node.exe për Windows (PyPI) --------------------------------------------
if [ ! -f "$CACHE/node.exe" ]; then
  log "Shkarkoj Node.js për Windows nga PyPI..."
  mkdir -p "$CACHE"
  curl -fsSL --retry 3 -o "$CACHE/node-win.whl" "$NODE_WHEEL_URL"
  unzip -o -j "$CACHE/node-win.whl" "nodejs_wheel/node.exe" -d "$CACHE" >/dev/null
  rm -f "$CACHE/node-win.whl"
fi
head -c 2 "$CACHE/node.exe" | grep -q MZ || { echo "node.exe i pavlefshëm"; exit 1; }

# 3) Ikona (.ico nga logo.png) ----------------------------------------------
if [ ! -f "$WIN_DIR/likasys.ico" ] || [ "$ROOT/client/public/logo.png" -nt "$WIN_DIR/likasys.ico" ]; then
  log "Gjeneroj ikonën..."
  convert "$ROOT/client/public/logo.png" -resize 256x256 \
    -define icon:auto-resize=256,128,64,48,32,16 "$WIN_DIR/likasys.ico"
fi

# 4) Payload -----------------------------------------------------------------
[ -f "$ROOT/client/dist/index.html" ] || { echo "client/dist mungon — npm --prefix client run build"; exit 1; }
if [ ! -d "$ROOT/server/node_modules" ]; then
  log "Instaloj varazat e serverit..."
  npm --prefix "$ROOT/server" ci
fi
log "Mbledh payload-in..."
rm -rf "$BUILD"
mkdir -p "$PAYLOAD/client"
cp "$CACHE/node.exe" "$PAYLOAD/node.exe"
cp -r "$ROOT/server" "$PAYLOAD/server"
rm -rf "$PAYLOAD/server/data" "$PAYLOAD/server/node_modules/.package-lock.json" \
       "$PAYLOAD/server/node_modules/better-sqlite3/build"
# Pastrime per NSIS: symlink (.bin) + drejtori testimi qe kane emra te vecante
find "$PAYLOAD/server/node_modules" -depth -type d \
  \( -name test -o -name tests -o -name fixtures -o -name __tests__ \
     -o -name docs -o -name examples -o -name example -o -name .bin \) \
  -exec rm -rf {} + 2>/dev/null || true
find "$PAYLOAD" -type l -delete
cp -r "$ROOT/client/dist" "$PAYLOAD/client/dist"
cp "$WIN_DIR/payload/start-server.vbs" "$WIN_DIR/payload/stop-server.ps1" "$PAYLOAD/"
cp "$WIN_DIR/likasys.ico" "$PAYLOAD/"

# 5) Launcher-i (LIKAsys.exe) ------------------------------------------------
log "Kompiloj launcher-in..."
(cd "$WIN_DIR" && "$MAKENSIS" -DVERSION="$VERSION" launcher.nsi)
cp "$WIN_DIR/LIKAsys.exe" "$PAYLOAD/LIKAsys.exe"

# 6) Instaluesi --------------------------------------------------------------
log "Kompiloj instaluesin..."
mkdir -p "$OUT_DIR"
(cd "$WIN_DIR" && "$MAKENSIS" -DVERSION="$VERSION" installer.nsi)
mv "$WIN_DIR/LIKAsys-${VERSION}-Setup.exe" "$OUT_DIR/"

# 7) Verifikim ---------------------------------------------------------------
SETUP="$OUT_DIR/LIKAsys-${VERSION}-Setup.exe"
head -c 2 "$SETUP" | grep -q MZ || { echo "Dalja nuk është PE"; exit 1; }
log "OK: $SETUP ($(du -h "$SETUP" | cut -f1))"
