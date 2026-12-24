#!/usr/bin/env bash
# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: test/xtensa/check_square_boxes.sh
# Purpose: Fails if src/square_boxes.cpp, compiled for ESP32, refers to the
#          rounded drawing: a design with only square boxes would then link
#          U8G2's circle code, about 1.6 KB, for nothing.
# Description: Reads the object files an env's build left. The runtime's own
#              object must define the rounded function under the name looked
#              for, and the boxes' object must call the square one, or a
#              listing that shows neither would pass.
#
# Usage: check_square_boxes.sh <build dir> [<nm>]
#   e.g. check_square_boxes.sh .pio/build/esp32dev_std17
set -euo pipefail

build="$1"
nm="${2:-$HOME/.platformio/packages/toolchain-xtensa-esp-elf/bin/xtensa-esp32-elf-nm}"

fail() {
    echo "::error::$1"
    exit 1
}

# --- Step 1: List both objects; a missing one is a failure, never a pass ---
boxes="$(find "$build" -name 'square_boxes.cpp.o' | head -1)"
runtime="$(find "$build" -name 'u8g2gl_draw.cpp.o' | head -1)"
[ -n "$boxes" ] || fail "no square_boxes.cpp.o under $build"
[ -n "$runtime" ] || fail "no u8g2gl_draw.cpp.o under $build"
boxes_symbols="$("$nm" "$boxes")"
runtime_symbols="$("$nm" "$runtime")"

# --- Step 2: Both names are the ones the runtime uses today ---
grep -q ' T .*u8g2gl_draw_rounded_box' <<< "$runtime_symbols" ||
    fail "the runtime defines no u8g2gl_draw_rounded_box, so this check looks for the wrong name"
grep -q ' U .*u8g2gl_draw_square_box' <<< "$boxes_symbols" ||
    fail "square_boxes.cpp.o calls no u8g2gl_draw_square_box, so its symbols prove nothing"

# --- Step 3: Square boxes name nothing rounded ---
if grep -E 'u8g2gl_draw_rounded_box|u8g2_DrawR(Box|Frame)' <<< "$boxes_symbols"; then
    fail "square boxes refer to the rounded drawing: u8g2gl_draw_box() or u8g2gl_draw_frame() was not inlined (src/draw/u8g2gl_draw.h)"
fi
echo "square_boxes.cpp.o: no reference to the rounded drawing"
