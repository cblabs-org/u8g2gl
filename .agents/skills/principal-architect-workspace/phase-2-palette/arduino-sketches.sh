#!/bin/bash
# Exports the phase 2 board tests as sketches to open in the Arduino IDE, and compiles
# each as the IDE would.
#
#   bash arduino-sketches.sh [name...]
#     1_shapes 2_u8g2_fixes 3_adjusting 4_slider 5_choosing 6_turned_text
#     7_wrapped_text 8_polygon
#
# tmp/arduino/export/ (git-ignored) is the whole hand-over: the sketches and this
# checkout's library ZIP. The IDE's own libraries are only read: the compile uses a
# library folder of its own, holding the IDE's U8g2 and the ZIP.
# BOARD names another board, such as Arduino's own package for the same one:
# BOARD=arduino:esp32:nano_nora.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here" && git rev-parse --show-toplevel)"
out="$root/tmp/arduino"
export_to="$out/export"
cli="${ARDUINO_CLI:-/Applications/Arduino IDE.app/Contents/Resources/app/lib/backend/resources/arduino-cli}"
u8g2="${U8G2_LIBRARY:-$HOME/Documents/Arduino/libraries/U8g2}"
board="${BOARD:-esp32:esp32:nano_nora}"

test_of() {
    case "$1" in
        1_shapes) echo 2.1-colour/board-test ;;
        3_adjusting) echo 2.4-checkbox-adjusting/board-test ;;
        4_slider) echo 2.5-slider-stepper/board-test ;;
        5_choosing) echo 2.6-choosing/board-test ;;
        6_turned_text) echo 2.2-turned-text/board-test ;;
        7_wrapped_text) echo 2.7-wrapped-text/board-test ;;
        8_polygon) echo 2.3-polygon/board-test ;;
        2_u8g2_fixes) echo upstream-board-test ;;
        *) echo "no board test called $1" >&2; return 1 ;;
    esac
}

# --- Step 1: This checkout's library, installed as the IDE installs it ---
mkdir -p "$export_to" "$out/user/libraries"
rm -f "$export_to"/u8g2gl-runtime-*.zip "$out"/zip/u8g2gl-runtime-*.zip
node "$root/scripts/build-arduino-library.mjs" --out "$out/zip" > /dev/null
cp "$out"/zip/u8g2gl-runtime-*.zip "$export_to/"
cp "$here/arduino-read-me-first.txt" "$export_to/READ ME FIRST.txt"
rm -rf "$out/user/libraries/U8G2GL" "$out/user/libraries/U8g2"
unzip -q "$out"/zip/u8g2gl-runtime-*.zip -d "$out/user/libraries"
cp -R "$u8g2" "$out/user/libraries/U8g2"

# --- Step 2: Each sketch: the .ino, and what it needs under src/ ---
[ $# -gt 0 ] || set -- 1_shapes 2_u8g2_fixes 3_adjusting 4_slider 5_choosing 6_turned_text 7_wrapped_text 8_polygon
for name in "$@"; do
    from="$here/$(test_of "$name")"
    sketch="$export_to/$name"
    rm -rf "$sketch"
    mkdir -p "$sketch/src"
    if [ -d "$from/ui" ]; then
        cp -R "$from/ui" "$sketch/src/ui"
    else
        # The patched U8g2 travels inside the sketch, so the IDE's stays as it is.
        cp -R "$u8g2/src" "$sketch/src/u8g2"
        for patch in "$here"/u8g2-*.patch; do
            patch -s -p2 -d "$sketch/src/u8g2/clib" < "$patch"
        done
    fi
    # The IDE puts only the sketch's folder on the include path.
    sed -e 's|^#include "ui.hpp"|#include "src/ui/generated/ui.hpp"|' \
        -e 's|^#include "widgets/|#include "src/ui/widgets/|' \
        "$from/src/main.cpp" > "$sketch/$name.ino"
    [ -d "$from/ui" ] || sed -i.bak 's|^#include <U8g2lib.h>|#include "src/u8g2/U8g2lib.h"|' "$sketch/$name.ino"
    rm -f "$sketch/$name.ino.bak"
    cp "$from/README.md" "$sketch/"
    [ ! -f "$from/expected.png" ] || cp "$from/expected.png" "$sketch/"
done

# --- Step 3: Compile each as the IDE would, with the board's own settings ---
for name in "$@"; do
    echo "== $name, $board"
    log="$out/$name.log"
    ARDUINO_DIRECTORIES_USER="$out/user" "$cli" compile --fqbn "$board" --warnings default \
        --build-path "$out/build/${board//:/_}/$name" "$export_to/$name" > "$log" 2>&1 ||
        { grep -m8 "error" "$log"; exit 1; }
    grep -E "^Sketch uses|warning:" "$log" | grep -v "u8g2/\|/U8g2/\|/packages/" || true
done
