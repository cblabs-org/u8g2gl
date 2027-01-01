/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/u8g2gl_options.h
 *
 * Purpose: The written options of a selector or a list: one text in flash with
 *          a bar between them, "Off|Low|High", so that a choice costs the bytes
 *          of its words and no table of pointers.
 *
 * Description: `\|` writes a bar and `\\` a backslash; any other backslash is
 *              itself. An empty text has no options; "a||b" has three, the
 *              middle one empty.
 *
 * Exported Constants:
 * - U8G2GL_OPTION_TEXT_SIZE: The buffer one option is copied into
 *
 * Exported Functions:
 * - u8g2gl_options_count(): How many options a text holds
 * - u8g2gl_options_get():   Copy one of them out
 */
#ifndef U8G2GL_OPTIONS_H
#define U8G2GL_OPTIONS_H

#include <cstddef>
#include <cstdint>

/**
 * @brief Bytes for one option as it is drawn, the terminator included. A longer
 *        one is cut; the command-line tool refuses it.
 */
constexpr size_t U8G2GL_OPTION_TEXT_SIZE = 64;

/**
 * @brief How many options a text holds.
 * @param options Options with a bar between them, or nullptr for none.
 * @return The count; 0 for nullptr or an empty text.
 */
uint16_t u8g2gl_options_count(const char* options);

/**
 * @brief Copy one option out, with its escapes undone.
 * @param options Options with a bar between them, or nullptr for none.
 * @param index   Which one, from 0. One past the last copies nothing.
 * @param buffer  Where it goes. Always terminated, and cut to fit.
 * @param size    Bytes at @p buffer, at least 1.
 */
void u8g2gl_options_get(const char* options, uint16_t index, char* buffer, size_t size);

#endif  // U8G2GL_OPTIONS_H
