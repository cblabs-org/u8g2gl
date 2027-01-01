#!/bin/bash
# Makes an Arduino sketch of each phase 2 board test, and compiles them.
#
#   bash arduino-sketches.sh [name...]     colour adjusting slider choosing u8g2fixes
#
# Everything goes under tmp/arduino/ (git-ignored). The Arduino IDE's own U8G2GL
# library is not touched: this checkout's is built and given to the compiler by path.
# U8g2 is the one the IDE has; u8g2fixes uses a copy of it with our two patches.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here" && git rev-parse --show-toplevel)"
out="$root/tmp/arduino"
cli="${ARDUINO_CLI:-/Applications/Arduino IDE.app/Contents/Resources/app/lib/backend/resources/arduino-cli}"
u8g2="${U8G2_LIBRARY:-$HOME/Documents/Arduino/libraries/U8g2}"
# The serial port on the chip's own USB, as the board was last run.
fqbn="esp32:esp32:nano_nora:USBMode=hwcdc"

test_of() {
    case "$1" in
        colour) echo 2.1-colour/board-test ;;
        adjusting) echo 2.4-checkbox-adjusting/board-test ;;
        slider) echo 2.5-slider-stepper/board-test ;;
        choosing) echo 2.6-choosing/board-test ;;
        u8g2fixes) echo upstream-board-test ;;
        *) echo "no board test called $1" >&2; return 1 ;;
    esac
}

# --- Step 1: This checkout's library, and U8g2 with our patches ---
mkdir -p "$out/libraries"
node "$root/scripts/build-arduino-library.mjs" --out "$out/zip" > /dev/null
rm -rf "$out/libraries/U8G2GL"
unzip -q "$out"/zip/u8g2gl-runtime-*.zip -d "$out/libraries"
rm -rf "$out/libraries/U8g2-patched"
cp -R "$u8g2" "$out/libraries/U8g2-patched"
for patch in "$here"/u8g2-*.patch; do
    patch -s -p2 -d "$out/libraries/U8g2-patched/src/clib" < "$patch"
done

# --- Step 2: Each sketch: the .ino, and its design under src/ ---
for name in "${@:-colour adjusting slider choosing u8g2fixes}"; do for one in $name; do
    from="$here/$(test_of "$one")"
    sketch="$out/$one"
    rm -rf "$sketch"
    mkdir -p "$sketch/src"
    libraries=(--library "$u8g2")
    if [ -d "$from/ui" ]; then
        cp -R "$from/ui" "$sketch/src/ui"
        libraries+=(--library "$out/libraries/U8G2GL")
    else
        libraries=(--library "$out/libraries/U8g2-patched")
    fi
    # The IDE puts only the sketch's folder on the include path.
    sed -e 's|^#include "u8g2gl_generated_config.h"|#if __has_include(<u8g2gl.h>)\
#include "src/ui/generated/u8g2gl_generated_config.h"\
#endif|' \
        -e 's|^#include "ui.hpp"|#include "src/ui/generated/ui.hpp"|' \
        -e 's|^#include "widgets/|#include "src/ui/widgets/|' \
        "$from/src/main.cpp" > "$sketch/$one.ino"

    # --- Step 3: Compile it ---
    echo "== $one"
    "$cli" compile --fqbn "$fqbn" --warnings all --build-path "$out/build/$one" \
        "${libraries[@]}" "$sketch" > "$out/$one.log" 2>&1 || { grep -m5 "error" "$out/$one.log"; exit 1; }
    grep -E "^Sketch uses|^Global variables|warning:" "$out/$one.log" | grep -v "/U8g2\|/packages/esp32/" || true
done; done
