#!/usr/bin/env bash
# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: phase-3-charts/arduino-sketch.sh
# Purpose: Lays a board test out as an Arduino sketch and compiles it with
#          Arduino's own package for the Nano ESP32 and the runtime in this
#          checkout. It flashes nothing: it prints the command that does.
# Description: The command replaces the sketch only. Arduino's package uploads
#              through the sketch that is running (DFU), so the bootloader, the
#              partition table and the recovery image stay as they are.
#
#              Usage: arduino-sketch.sh <project folder> [<output folder>]
#                e.g. arduino-sketch.sh 3.2-chart
#              ARDUINO_CLI names arduino-cli when it is not on the PATH.
set -euo pipefail

BOARD=arduino:esp32:nano_nora
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here" && git rev-parse --show-toplevel)
test_dir="$here/$1/board-test"
out=${2:-"$root/build/board-tests"}
name=board_test_${1//[^A-Za-z0-9]/_}
cli=${ARDUINO_CLI:-arduino-cli}

# --- Step 1: The library, as the Arduino IDE would have it ---
node "$root/scripts/build-arduino-library.mjs" --out "$out/library"
library=$(dirname "$(find "$out/library" -name library.properties | head -1)")

# --- Step 2: The sketch: the IDE compiles src/, and finds no header by folder ---
sketch="$out/$name"
rm -rf "$sketch"
mkdir -p "$sketch/src"
cp -R "$test_dir/ui" "$sketch/src/ui"
sed 's|#include "ui.hpp"|#include "src/ui/generated/ui.hpp"|' "$test_dir/src/main.cpp" > "$sketch/$name.ino"

# --- Step 3: Compile it ---
"$cli" compile --fqbn "$BOARD" --library "$library" --warnings all --build-path "$out/$name.build" "$sketch"
echo "To flash it: $cli upload --fqbn $BOARD --port <port> --input-dir $out/$name.build $sketch"
