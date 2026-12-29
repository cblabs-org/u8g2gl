#!/usr/bin/env bash
# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: scripts/install-test-browsers.sh
# Purpose: Installs Playwright's browsers on a CI runner without waiting on a
#          slow package server.
# Description: The browsers come from Playwright's own servers in seconds. The
#              Ubuntu packages they need (140 MB) come from the runner's mirror,
#              which usually takes half a minute and has taken an hour. So each
#              try at the packages has a time limit, and every try after the
#              first uses Ubuntu's main server instead. apt keeps what it has
#              downloaded, so a new try carries on from there. For CI's Ubuntu
#              runners only: it uses sudo and edits the runner's apt sources.
#              Usage, from designer/ after npm ci:
#                bash ../scripts/install-test-browsers.sh chromium [firefox webkit]

set -euo pipefail

if [ "$#" -eq 0 ]; then
  echo "usage: install-test-browsers.sh <browser>..." >&2
  exit 2
fi

playwright="$PWD/node_modules/.bin/playwright"

# --- Step 1: The system packages, up to three tries (seconds allowed for each) ---
try=0
installed=false
for limit in 180 300 300; do
  try=$((try + 1))
  if [ "$try" -eq 2 ]; then
    # /etc/apt/apt-mirrors.txt is where GitHub's images name the mirror; an
    # image without it names the mirror in its sources files.
    echo "::warning::The runner's package mirror was too slow or failed; using archive.ubuntu.com."
    for file in /etc/apt/apt-mirrors.txt /etc/apt/sources.list /etc/apt/sources.list.d/*; do
      if [ -f "$file" ]; then
        sudo sed -i 's/azure\.archive\.ubuntu\.com/archive.ubuntu.com/g' "$file"
      fi
    done
  fi
  # As root throughout, so the limit can stop apt itself: a user's `timeout`
  # may not signal a process that sudo started.
  if sudo env "PATH=$PATH" timeout --kill-after=15 "$limit" "$playwright" install-deps "$@"; then
    installed=true
    break
  fi
  # A try stopped while unpacking leaves dpkg part-way through.
  sudo dpkg --configure -a || true
done
if [ "$installed" != true ]; then
  echo "::error::The browsers' system packages did not install in $try tries."
  exit 1
fi

# --- Step 2: The browsers, two tries ---
timeout --kill-after=15 180 "$playwright" install "$@" ||
  timeout --kill-after=15 300 "$playwright" install "$@"
