/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/scenarios/support/scenario_u8g2_fonts.h
 * Purpose: Declares the U8G2 built-in fonts the scenario tests' projects name,
 *          so their generated fonts units compile against the host stub. A
 *          `<builtin>` font is a reference to U8G2's own array (§14.1), which
 *          real U8G2 declares in u8g2.h and the stub (test/stubs/U8g2lib.h)
 *          does not: it models the U8G2 class, not its font tables. The same
 *          arrangement as test/generated_fixture/support/fixture_u8g2_fonts.h.
 *
 *          Forced into each scenario's fonts unit only
 *          (test/scenarios/CMakeLists.txt). A scenario that declares another
 *          built-in font adds it here and in the .cpp.
 *
 * Description: `extern` declarations in real U8G2's own spelling; the stand-in
 *              bytes are in scenario_u8g2_fonts.cpp.
 *
 * Exported Symbols:
 * - u8g2_font_6x10_tr:   stand-in for U8G2's 6x10 font, the default `u8g2gl init` declares
 * - u8g2_font_5x7_mf:    stand-in for U8G2's fixed-width 5x7 font, the console scenario's
 * - u8g2_font_5x7_tr: stand-in for U8G2's 5x7 font, the greenhouse scenario's
 * - u8g2_font_helvB08_tr: stand-in for U8G2's bold 8-pixel font, the greenhouse scenario's
 * - u8g2_font_10x20_tr: stand-in for U8G2's 10x20 font, the greenhouse scenario's
 */
#ifndef U8G2GL_SCENARIO_U8G2_FONTS_H
#define U8G2GL_SCENARIO_U8G2_FONTS_H

#include <cstdint>

extern "C" const uint8_t u8g2_font_6x10_tr[];
extern "C" const uint8_t u8g2_font_5x7_mf[];
extern "C" const uint8_t u8g2_font_5x7_tr[];
extern "C" const uint8_t u8g2_font_helvB08_tr[];
extern "C" const uint8_t u8g2_font_10x20_tr[];

#endif  // U8G2GL_SCENARIO_U8G2_FONTS_H
