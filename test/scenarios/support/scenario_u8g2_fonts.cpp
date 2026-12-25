/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/scenarios/support/scenario_u8g2_fonts.cpp
 * Purpose: Stand-in bytes for the fonts scenario_u8g2_fonts.h declares. The
 *          stub never decodes a font; it records the pointer setFont() was
 *          given, so one distinct byte per font is enough for both targets'
 *          call logs to show which font each drew with.
 */
#include "scenario_u8g2_fonts.h"

const uint8_t u8g2_font_6x10_tr[] = {0x06};
const uint8_t u8g2_font_5x7_mf[] = {0x05};
const uint8_t u8g2_font_5x7_tr[] = {0x15};
const uint8_t u8g2_font_helvB08_tr[] = {0x08};
const uint8_t u8g2_font_10x20_tr[] = {0x10};
