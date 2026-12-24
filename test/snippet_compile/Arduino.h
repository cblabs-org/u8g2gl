/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/snippet_compile/Arduino.h
 * Purpose: The Arduino core header as the constructor snippets see it: what
 *          test/real_u8g2/Arduino.h gives U8G2 (the fixed-width integers and
 *          size_t), plus millis(), which the snippets' tick callback reads
 *          (A-1 WO3). Found before test/real_u8g2/'s, so U8g2lib.h includes
 *          this one too, and the two never both define the guard.
 *
 * Description: millis() is defined in ui_stub.cpp.
 *
 * Exported:
 * - millis(): Milliseconds since start, as the Arduino core declares it
 */
#ifndef U8G2GL_REAL_U8G2_ARDUINO_H
#define U8G2GL_REAL_U8G2_ARDUINO_H

#include <stddef.h>
#include <stdint.h>

/** @brief Milliseconds since start; always 0 here. */
unsigned long millis();

#endif // U8G2GL_REAL_U8G2_ARDUINO_H
