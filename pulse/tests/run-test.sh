#!/bin/bash
# usage: ./run-test.sh <runner2|runner3> <step-file name without .js>
#   APPDIR  Pulse source folder with node_modules installed (default ..)
#   WLDIR   folder with the Work Log index.html + fbshim.js (default ./wl)
# Output (logs, screenshots) goes to ./out/<step>/out
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
R="${1:?runner}"; S="${2:?step file}"
APPDIR="${APPDIR:-$HERE/..}"; WLDIR="${WLDIR:-$HERE/wl}"
D="$HERE/out/$S"; rm -rf "${D:?}"; mkdir -p "$D/ud" "$D/ad" "$D/out"
ELECTRON="$APPDIR/node_modules/.bin/electron"
RUN=""; command -v xvfb-run >/dev/null && [ -z "$DISPLAY" ] && RUN="xvfb-run -a"
cd "$HERE"
UD="$D/ud" AD="$D/ad" OUT="$D/out" APPDIR="$APPDIR" WLDIR="$WLDIR" STEPS="$HERE/steps/$S.js" \
  $RUN "$ELECTRON" --no-sandbox "$R.js"
