/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/u8g2gl_options.cpp
 *
 * Purpose: Implements reading the options of a selector or a list.
 *
 * Description: One pass over the text each time, which is short; nothing is
 *              kept between calls
 *
 * Implements:
 * - next_char(): One character with its escape undone (file scope)
 * - u8g2gl_options_count()
 * - u8g2gl_options_get()
 */
#include "core/u8g2gl_options.h"

namespace {

// next_char
// Reads one character, taking a backslash with the bar or backslash after it.
//   text — moved past what was read; not at the terminator
//   bar  — set to whether it was a bar between two options
char next_char(const char*& text, bool& bar) {
    char c = *text++;
    bar = c == '|';
    if (c == '\\' && (*text == '|' || *text == '\\')) {
        c = *text++;
    }
    return c;
}

}  // namespace

// u8g2gl_options_count
//   options — options with a bar between them, or nullptr
uint16_t u8g2gl_options_count(const char* options) {
    if (options == nullptr || *options == '\0') {
        return 0;
    }
    uint16_t count = 1;
    while (*options != '\0') {
        bool bar = false;
        next_char(options, bar);
        count = static_cast<uint16_t>(count + (bar ? 1 : 0));
    }
    return count;
}

// u8g2gl_options_get
//   options — options with a bar between them, or nullptr
//   index   — which one, from 0
//   buffer  — where it goes
//   size    — bytes at `buffer`, at least 1
void u8g2gl_options_get(const char* options, uint16_t index, char* buffer, size_t size) {
    size_t length = 0;
    for (uint16_t at = 0; options != nullptr && *options != '\0' && at <= index;) {
        bool bar = false;
        const char c = next_char(options, bar);
        if (bar) {
            ++at;
        } else if (at == index && length + 1 < size) {
            buffer[length++] = c;
        }
    }
    buffer[length] = '\0';
}
