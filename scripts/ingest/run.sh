#!/usr/bin/env bash
# Rebuild the plot dataset from the CAD layout and Excel sheet.
#   npm run data:build            # all projects in data-src/ingest/
#   npm run data:build -- dwc-2   # one project
# Needs LibreDWG (`brew install libredwg`) for dwg2dxf, and Python 3.9+.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$ROOT/scripts/ingest"
VENV="$HERE/.venv"
CACHE="$HERE/.cache"

command -v dwg2dxf >/dev/null || { echo "dwg2dxf not found: brew install libredwg" >&2; exit 1; }

if [ ! -x "$VENV/bin/python" ] || ! cmp -s "$HERE/requirements.txt" "$VENV/.requirements"; then
  python3 -m venv "$VENV"
  "$VENV/bin/pip" install --quiet --disable-pip-version-check -r "$HERE/requirements.txt"
  cp "$HERE/requirements.txt" "$VENV/.requirements"
fi

mkdir -p "$CACHE"
projects=("$@")
[ ${#projects[@]} -eq 0 ] && projects=($(cd "$ROOT/data-src/ingest" && ls *.json | sed 's/\.json$//'))

status=0
for p in "${projects[@]}"; do
  cfg="$ROOT/data-src/ingest/$p.json"
  dwg="$ROOT/$("$VENV/bin/python" -c 'import json,sys;print(json.load(open(sys.argv[1]))["sources"]["dwg"])' "$cfg")"
  dxf="$CACHE/$p.dxf"
  if [ ! -f "$dxf" ] || [ "$dwg" -nt "$dxf" ]; then
    echo "→ $p: converting $(basename "$dwg") to DXF"
    dwg2dxf -y -o "$dxf" "$dwg" >/dev/null 2>&1 || { echo "dwg2dxf failed for $dwg" >&2; exit 1; }
  fi
  echo "→ $p: building dataset"
  "$VENV/bin/python" "$HERE/build_dataset.py" "$ROOT" "$cfg" "$dxf" || status=1
  echo "→ $p: deriving the 3D site"
  "$VENV/bin/python" "$ROOT/scripts/blender/prepare_site.py" "$p" || status=1
done
"$VENV/bin/python" "$HERE/write_registry.py" "$ROOT"
exit $status
