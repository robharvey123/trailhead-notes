#!/bin/sh
# Trailhead Notes: regenerate the app icon from scripts/trailhead-icon.swift.
# Writes src/assets/trailhead/icon.icns (packaging) and icon.png (in-app).
set -eu
cd "$(dirname "$0")/.."
OUT=src/assets/trailhead
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

swiftc -O scripts/trailhead-icon.swift -o "$TMP/draw"
"$TMP/draw" "$TMP/icon-1024.png"

SET="$TMP/icon.iconset"
mkdir -p "$SET"
for size in 16 32 128 256 512; do
  sips -z "$size" "$size" "$TMP/icon-1024.png" --out "$SET/icon_${size}x${size}.png" >/dev/null
  double=$((size * 2))
  sips -z "$double" "$double" "$TMP/icon-1024.png" --out "$SET/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$SET" -o "$OUT/icon.icns"
sips -z 512 512 "$TMP/icon-1024.png" --out "$OUT/icon.png" >/dev/null
echo "Wrote $OUT/icon.icns and $OUT/icon.png"
