/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/arduino_library/stub/Arduino.h
 * Purpose: The Arduino core, as far as the host compile test's sketch uses
 *          it (scripts/build-arduino-library.mjs --host-compile). The test
 *          compiles the Arduino library with only the IDE's include path, and
 *          a sketch calls millis() and delay(), which test/real_u8g2/Arduino.h
 *          deliberately does not declare: that stub serves U8G2's headers
 *          alone. This one adds the two calls and nothing of U8G2's.
 *
 * Description: Declarations only; the test is compile-only and never links.
 *
 * Exported Functions:
 * - millis(): Milliseconds since boot
 * - delay():  Wait a number of milliseconds
 */
#ifndef U8G2GL_ARDUINO_LIBRARY_STUB_ARDUINO_H
#define U8G2GL_ARDUINO_LIBRARY_STUB_ARDUINO_H

#include "../../real_u8g2/Arduino.h"

/** @brief Milliseconds since boot, as the Arduino core declares it. */
unsigned long millis();

/** @brief Wait `ms` milliseconds, as the Arduino core declares it. */
void delay(unsigned long ms);

#endif // U8G2GL_ARDUINO_LIBRARY_STUB_ARDUINO_H
