/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/log/u8g2gl_log.cpp
 *
 * Purpose: Implements the scrolling text console on U8G2's log engine, in its
 *          disconnected mode only: writes go to the character grid and mark
 *          the widget dirty, and render() draws the grid inside the clip
 *          ([D-2]).
 *
 * Implements:
 * - u8g2gl_log: the console
 *     - set_columns(), set_rows(), get_columns(), get_rows()
 *     - write(), print(), println(), printf(), clear(), is_attached()
 *     - bind_line(), on_line_changed(), append_line()
 *     - attach_buffer(), render() [u8g2gl_obj]
 * - clamp_extent(): A columns or rows value held to the engine's 1–255
 */
#include "widgets/log/u8g2gl_log.h"

#include <cstdarg>
#include <cstdio>

#include "core/u8g2gl_coord.h"
#include "core/u8g2gl_format_private.h"

// clamp_extent
// A columns or rows value held to 1–U8G2GL_LOG_MAX_EXTENT: the engine stores
// both as uint8_t, and a grid with no cells has nowhere to write.
//   value — as the caller gave it
static uint8_t clamp_extent(int32_t value) {
    if (value < 1) {
        return 1;
    }
    return static_cast<uint8_t>(value > U8G2GL_LOG_MAX_EXTENT ? U8G2GL_LOG_MAX_EXTENT : value);
}

// --- Configuration ---

// u8g2gl_log
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_log::u8g2gl_log() = default;

// u8g2gl_log::set_columns
// Recorded only: the grid is laid out when the buffer, sized from this, is
// attached. Re-laying it out now would make the engine index past the block.
//   columns — characters per line
void u8g2gl_log::set_columns(int32_t columns) {
    columns_ = clamp_extent(columns);
}

// u8g2gl_log::set_rows
// Recorded only, as set_columns().
//   rows — lines kept
void u8g2gl_log::set_rows(int32_t rows) {
    rows_ = clamp_extent(rows);
}

uint8_t u8g2gl_log::get_columns() const {
    return attached_ ? log_.width : columns_;
}

uint8_t u8g2gl_log::get_rows() const {
    return attached_ ? log_.height : rows_;
}

// --- Writing ---

// u8g2gl_log::write
// One byte into the engine. The engine's redraw callback is never set, so
// this only changes the grid; the frame is requested through the dirty flag.
// `\f` empties the log, so the next bound line starts at the top with no
// newline before it, as the first one does.
//   value — the byte
size_t u8g2gl_log::write(uint8_t value) {
    if (!attached_) {
        return 0;
    }
    u8log_WriteChar(&log_, value);
    wrote_ = value != '\f';
    mark_dirty();
    return 1;
}

// u8g2gl_log::write (buffer)
// Each byte as write(uint8_t) writes it.
//   buffer — the bytes; size — how many
size_t u8g2gl_log::write(const uint8_t* buffer, size_t size) {
    if (!attached_ || buffer == nullptr) {
        return 0;
    }
    for (size_t i = 0; i < size; ++i) {
        write(buffer[i]);
    }
    return size;
}

#if !defined(U8G2GL_LOG_IS_PRINT)
// u8g2gl_log::print
// The non-Arduino overloads. A number is formatted into a buffer on the stack
// large enough for any 64-bit value, so none is cut.
size_t u8g2gl_log::print(const char* text) {
    size_t written = 0;
    while (text != nullptr && *text != '\0') {
        written += write(static_cast<uint8_t>(*text++));
    }
    return written;
}

size_t u8g2gl_log::print(char c) {
    return write(static_cast<uint8_t>(c));
}

size_t u8g2gl_log::print(int value) {
    return print(static_cast<long>(value));
}

size_t u8g2gl_log::print(unsigned int value) {
    return print(static_cast<unsigned long>(value));
}

size_t u8g2gl_log::print(long value) {
    char digits[24];
    u8g2gl_format_signed(digits, sizeof(digits), value);
    return print(digits);
}

size_t u8g2gl_log::print(unsigned long value) {
    char digits[24];
    u8g2gl_format_unsigned(digits, sizeof(digits), value);
    return print(digits);
}

// u8g2gl_log::println
// print(), then '\n'. Arduino's Print writes "\r\n"; the engine draws both the
// same, the '\r' only returning to a line the '\n' then leaves.
size_t u8g2gl_log::println() {
    return write(static_cast<uint8_t>('\n'));
}

size_t u8g2gl_log::println(const char* text) {
    const size_t written = print(text);
    return written + println();
}

size_t u8g2gl_log::println(char c) {
    const size_t written = print(c);
    return written + println();
}

size_t u8g2gl_log::println(int value) {
    const size_t written = print(value);
    return written + println();
}

size_t u8g2gl_log::println(unsigned int value) {
    const size_t written = print(value);
    return written + println();
}

size_t u8g2gl_log::println(long value) {
    const size_t written = print(value);
    return written + println();
}

size_t u8g2gl_log::println(unsigned long value) {
    const size_t written = print(value);
    return written + println();
}
#endif

// u8g2gl_log::printf
// Formats into a stack buffer of U8G2GL_LOG_PRINTF_MAX bytes and writes what
// fits. vsnprintf() returns the length it wanted, so the bytes written are
// taken from the buffer, not from that.
//   format — a printf format, checked by the compiler
size_t u8g2gl_log::printf(const char* format, ...) {
    char text[U8G2GL_LOG_PRINTF_MAX + 1];
    va_list args;
    va_start(args, format);
    const int wanted = std::vsnprintf(text, sizeof(text), format, args);
    va_end(args);
    if (wanted <= 0) {
        return 0;
    }
    const size_t length = static_cast<size_t>(wanted) < sizeof(text) ? static_cast<size_t>(wanted) : sizeof(text) - 1;
    return write(reinterpret_cast<const uint8_t*>(text), length);
}

// u8g2gl_log::clear
// The engine's own clear, '\f', which also resets the first-line rule.
void u8g2gl_log::clear() {
    write(static_cast<uint8_t>('\f'));
}

bool u8g2gl_log::is_attached() const {
    return attached_;
}

// --- Binding ---

// u8g2gl_log::bind_line
// add_value_binding() calls the observer once at once, with the value the
// subject holds; that value is not a change, so the flag makes the observer
// skip it. The flag is cleared whatever happens, so a failed bind
// cannot swallow a later line.
//   subject — string subject to observe; must outlive this log
bool u8g2gl_log::bind_line(u8g2gl_subject_string_base* subject) {
    skip_bound_value_ = true;
    const bool bound = add_value_binding(subject, U8G2GL_SUBJECT_STRING, &u8g2gl_log::on_line_changed);
    skip_bound_value_ = false;
    return bound;
}

// u8g2gl_log::on_line_changed
// Observer callback registered only by bind_line(), so the downcast is safe.
//   binding — handle from add_value_binding(); inactive after destruction
void u8g2gl_log::on_line_changed(void* binding) {
    auto* log = static_cast<u8g2gl_log*>(binding_object(binding));
    auto* subject = static_cast<u8g2gl_subject_string_base*>(binding_subject(binding));
    if (log == nullptr || subject == nullptr) {
        return;
    }
    if (log->skip_bound_value_) {
        log->skip_bound_value_ = false;
        return;
    }
    log->append_line(subject->get());
}

// u8g2gl_log::append_line
// The newline goes first: since U8G2 2.36 a '\n' on the last row
// scrolls at once, so "text\n" would leave the last row empty and show one
// line fewer than the log has rows. The first line since attach or clear has
// nothing above it to end. An empty value is still a line: it marks the log
// written, so the next value starts below it.
//   text — the subject's value
void u8g2gl_log::append_line(const char* text) {
    if (!attached_) {
        return;
    }
    if (wrote_) {
        write(static_cast<uint8_t>('\n'));
    }
    while (text != nullptr && *text != '\0') {
        write(static_cast<uint8_t>(*text++));
    }
    wrote_ = true;
    mark_dirty();
}

// --- Lifecycle ---

// u8g2gl_log::attach_buffer
// Lays the grid out on the generated cells. u8log_Init() zeroes the engine's
// state, so its redraw callback is null: the disconnected mode. A block
// shorter than columns × rows (never one the generator or the editor sizes)
// keeps the columns and as many whole rows as fit; one too short for a row is
// not used, and writes stay dropped.
//   buffer_index — 0, the manifest's `cells`; any other is not this widget's
//   bytes, size  — the block
void u8g2gl_log::attach_buffer(uint8_t buffer_index, uint8_t* bytes, size_t size) {
    if (buffer_index != 0) {
        return;
    }
    size_t rows = rows_;
    if (static_cast<size_t>(columns_) * rows > size) {
        rows = size / columns_;
    }
    // The framework never passes nullptr; hand-written code might, and a
    // detached log drops writes rather than writing through it.
    if (bytes == nullptr || rows == 0) {
        attached_ = false;
        return;
    }
    u8log_Init(&log_, columns_, static_cast<uint8_t>(rows), bytes);
    attached_ = true;
    wrote_ = false;
    mark_dirty();
}

// u8g2gl_log::render
// The grid's top-left cell at the box's top-left corner: the framework's state
// guard sets the glyph box's top as the font position and
// setFontRefHeightAll() around every render (§11.3), so u8g2_DrawLog()'s y is
// the top of the first line and each line is
// the font's full height. Its setFontDirection(0) is the guard's direction
// too. The clip is the framework's; rows below the box are clipped, not
// skipped.
//   display — the U8G2 instance
void u8g2gl_log::render(U8G2& display) {
    const u8g2gl_style style = get_resolved_style();
    if (!attached_ || style.font == nullptr) {
        return;
    }
    display.setFont(style.font);
    display.setDrawColor(static_cast<uint8_t>(style.draw_color));
    display.setFontMode(static_cast<uint8_t>(style.font_mode));
    u8g2_DrawLog(display.getU8g2(), u8g2gl_coord_pos(x_), u8g2gl_coord_pos(y_), &log_);
}
