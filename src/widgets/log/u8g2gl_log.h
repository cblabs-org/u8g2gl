/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/log/u8g2gl_log.h
 *
 * Purpose: A scrolling text console: text written to it appends, wraps at
 *          `columns`, and scrolls old lines away once `rows` are full. A label
 *          replaces its text; a log keeps a history, for a boot screen
 *          (`WiFi… ok`), on-device diagnostics, or an activity feed
 *          (design_spec §6.3).
 *
 *          It wraps U8G2's own log engine, the C `u8log_t` inside U8G2's
 *          `U8G2LOG` class, not the class itself, so it behaves the same in
 *          every build (W-3 ruling 1). It uses only the engine's disconnected
 *          mode: a write updates the character grid and marks the widget
 *          dirty, and render() draws the grid with u8g2_DrawLog() inside the
 *          widget's clip. The engine's redraw callback, which redraws the
 *          whole panel through firstPage()/nextPage() on every write, is
 *          never installed (ruling 2, [D-2]); the frame gate decides when the
 *          panel updates ([D-15]).
 *
 * Description: The grid is `columns × rows` bytes, one per character cell. The
 *              widget owns none of it: its manifest declares
 *              `<buffer name="cells" bytes="columns*rows">` (§9.7), the
 *              generator emits that array for each instance and hands it over
 *              through attach_buffer() after the setters, and the engine is
 *              initialised on it then. Until a buffer arrives every write is
 *              dropped. No heap, in any build.
 *
 *              One byte is one cell and one glyph, so only ASCII and Latin-1
 *              render; a UTF-8 multi-byte character shows as one junk glyph
 *              per byte (ruling 5). u8g2_DrawLog() steps each glyph by its own
 *              width, so a fixed-width font keeps the columns aligned. Control
 *              bytes are the engine's: `\n` starts the next line (on the last
 *              row it scrolls at once), `\r` returns to the line's start, `\t`
 *              moves to the next multiple of 8 columns and `\f` clears.
 *
 *              bind_line() appends each new value of a string subject as a
 *              line, its newline written *before* the text, except for the
 *              first line since the buffer was attached or the log cleared, so
 *              a log of N rows shows N lines (ruling 9). The value the subject
 *              holds when bound is not logged. A subject notifies only when
 *              its value changes, so an identical value logs nothing; call the
 *              subject's notify() to log a repeat. A line printed with
 *              println() ends with its newline, so a bound line after it
 *              leaves one empty line between.
 *
 *              On a real Arduino build the log derives from Arduino's `Print`,
 *              so `log.println(42)` and any library taking a `Print&` work:
 *              that is, when `ARDUINO` is defined and neither `U8G2GL_EDITOR`
 *              nor `U8G2GL_HOST_TEST` is (ruling 8). The editor Wasm and the
 *              host tests define `ARDUINO` against a stub `Print` that has
 *              only write(); the test build defines `U8G2GL_HOST_TEST` to say
 *              so (test/CMakeLists.txt). Elsewhere the log has its own
 *              print() and println(). printf() is its own in every build:
 *              bounded by U8G2GL_LOG_PRINTF_MAX and heap-free, where ESP32's
 *              Print::printf() can allocate.
 *
 * Exported Classes:
 * - u8g2gl_log: A scrolling text console, extending u8g2gl_obj (and, on a real
 *               Arduino build, Print).
 *
 *     Configuration (fixed once the buffer is attached):
 *     - set_columns():       Characters per line, 1–255
 *     - set_rows():          Lines kept, 1–255
 *     - get_columns(), get_rows(): The grid's size, as the engine holds it once attached
 *
 *     Writing:
 *     - write():             Write one byte, or a buffer of bytes [Print, on Arduino]
 *     - print():             Write a string, a character or a number
 *     - println():           print(), then a newline
 *     - printf():            Format into a bounded stack buffer, then write it
 *     - clear():             Empty the log, cursor to the top left
 *     - is_attached():       Whether a buffer has arrived, so writes are kept
 *
 *     Binding:
 *     - bind_line():         Append each change of a string subject as a line
 *
 *     Lifecycle (overrides):
 *     - attach_buffer():     Initialise the engine on the generated cells (§9.7) [u8g2gl_obj]
 *     - render():            Draw the grid at the box origin with u8g2_DrawLog() [u8g2gl_obj]
 *
 * Exported Types:
 * - u8g2gl_log_print_base:  The log's second base: Print on a real Arduino build, else empty
 *
 * Exported Constants:
 * - U8G2GL_LOG_PRINTF_MAX:  The longest text one printf() writes, in bytes
 * - U8G2GL_LOG_MAX_EXTENT:  The largest columns or rows value, the engine's uint8_t
 * - U8G2GL_LOG_IS_PRINT:    Defined to 1 where the log derives from Arduino's Print
 * - U8G2GL_LOG_PRINT_OVERRIDE: `override` where write() overrides Print's, else nothing
 */
#ifndef U8G2GL_LOG_H
#define U8G2GL_LOG_H

#include <cstddef>
#include <cstdint>

#include "binding/u8g2gl_subject.h"
#include "core/u8g2gl_obj.h"

// U8G2's header is `U8g2lib.h` in every distribution (core/u8g2gl_coord.h
// says where); the log holds U8G2's u8log_t by value, so it needs the type.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

// --- Whether this build is a real Arduino one (ruling 8) ---
#if defined(ARDUINO) && !defined(U8G2GL_EDITOR) && !defined(U8G2GL_HOST_TEST)
/** @brief Defined to 1 where u8g2gl_log derives from Arduino's Print. */
#define U8G2GL_LOG_IS_PRINT 1
#include <Print.h>
#endif

#ifndef U8G2GL_LOG_PRINTF_MAX
/**
 * @brief The longest text one printf() call writes, in bytes; longer output is
 *        cut there. The format buffer is on printf()'s stack, so this costs no
 *        RAM per log. Define it before the runtime is compiled to change it.
 */
#define U8G2GL_LOG_PRINTF_MAX 64
#endif

/** @brief The largest `columns` or `rows`: the engine holds both as uint8_t. */
static constexpr int32_t U8G2GL_LOG_MAX_EXTENT = 255;

#if defined(U8G2GL_LOG_IS_PRINT)
/** @brief The log's second base: Arduino's Print on a real Arduino build. */
using u8g2gl_log_print_base = Print;
/** @brief write() overrides Print's on a real Arduino build, and nothing elsewhere. */
#define U8G2GL_LOG_PRINT_OVERRIDE override
#else
/** @brief The log's second base elsewhere: empty, and laid out in no bytes. */
struct u8g2gl_log_print_base {};
#define U8G2GL_LOG_PRINT_OVERRIDE
#endif

/**
 * @brief A scrolling text console on U8G2's log engine (design_spec §6.3).
 */
class u8g2gl_log : public u8g2gl_obj, public u8g2gl_log_print_base {
public:
    u8g2gl_log() = default;

    // --- Configuration ---

    /**
     * @brief Set how many characters a line holds.
     *
     * The generator sizes the cells from this, so it takes effect when the
     * buffer is attached; a change after that leaves the grid as it is.
     * Clamped to 1–U8G2GL_LOG_MAX_EXTENT.
     *
     * @param columns Characters per line.
     */
    void set_columns(int32_t columns);

    /**
     * @brief Set how many lines the log keeps. As set_columns(), it takes
     *        effect when the buffer is attached. Clamped to 1–255.
     *
     * Lines the box is too short to show are still kept and scrolled; only
     * those that fit inside the box are drawn.
     *
     * @param rows Lines kept.
     */
    void set_rows(int32_t rows);

    /** @brief Characters per line: the engine's once attached, else as last set. */
    uint8_t get_columns() const;

    /** @brief Lines kept: the engine's once attached, else as last set. */
    uint8_t get_rows() const;

    // --- Writing ---

    /**
     * @brief Write one byte to the log, a character or a control byte.
     * @param value The byte. `\f` also starts the next bound line at the top.
     * @return 1 if it was written, 0 before the buffer is attached.
     */
    size_t write(uint8_t value) U8G2GL_LOG_PRINT_OVERRIDE;

    /**
     * @brief Write @p size bytes, as write(uint8_t) does each.
     * @return How many were written: @p size, or 0 before the buffer is attached.
     */
    size_t write(const uint8_t* buffer, size_t size) U8G2GL_LOG_PRINT_OVERRIDE;

#if defined(U8G2GL_LOG_IS_PRINT)
    // Print's own overloads, which the declarations above would hide.
    using Print::print;
    using Print::println;
    using Print::write;
#else
    /** @brief Write a NUL-terminated string; nullptr writes nothing. @return Bytes written. */
    size_t print(const char* text);
    /** @brief Write one character. @return Bytes written. */
    size_t print(char c);
    /** @brief Write a number in decimal. @return Bytes written. */
    size_t print(int value);
    /** @copydoc print(int) */
    size_t print(unsigned int value);
    /** @copydoc print(int) */
    size_t print(long value);
    /** @copydoc print(int) */
    size_t print(unsigned long value);

    /** @brief Write a newline. @return Bytes written. */
    size_t println();
    /** @brief print(), then a newline. @return Bytes written. */
    size_t println(const char* text);
    /** @copydoc println(const char*) */
    size_t println(char c);
    /** @copydoc println(const char*) */
    size_t println(int value);
    /** @copydoc println(const char*) */
    size_t println(unsigned int value);
    /** @copydoc println(const char*) */
    size_t println(long value);
    /** @copydoc println(const char*) */
    size_t println(unsigned long value);
#endif

    /**
     * @brief Format as the C library's printf does, into a stack buffer of
     *        U8G2GL_LOG_PRINTF_MAX bytes, and write the result.
     *
     * Bounded and heap-free in every build; on Arduino it replaces Print's own
     * printf(), which can allocate.
     *
     * @param format A printf format.
     * @return How many bytes were written; output past the bound is cut.
     */
    size_t printf(const char* format, ...) __attribute__((format(printf, 2, 3)));

    /**
     * @brief Empty the log: every cell a space, the cursor at the top left,
     *        and the next bound line written with no newline before it.
     */
    void clear();

    /** @brief Whether the buffer has been attached, so a write is kept. */
    bool is_attached() const;

    // --- Binding ---

    /**
     * @brief Append each new value of a string subject as a line (W-3
     *        rulings 4 and 9).
     *
     * The newline goes before the text, except when nothing has been written
     * since the buffer was attached or the log cleared, so N rows show N lines. The
     * value the subject holds when bound is not logged. The subject notifies
     * only on a change, so writing the same value again adds no line: call its
     * notify() to log a repeat.
     *
     * @param subject String subject to observe; must outlive this log.
     * @return false if @p subject is null or the binding pool is full.
     */
    bool bind_line(u8g2gl_subject_string_base* subject);

    // --- Lifecycle ---

    /**
     * @brief Initialise the engine on the generated cells (§9.7).
     *
     * Index 0 is the manifest's `cells`. The grid is the columns and rows set
     * before it, narrowed to fit @p size should it be shorter. Every cell
     * starts as a space and the cursor at the top left. A second call, the
     * editor's after a property change, starts the log afresh on the new block.
     */
    void attach_buffer(uint8_t buffer_index, uint8_t* bytes, size_t size) override;

    /**
     * @brief Draw the grid with u8g2_DrawLog() at the box origin, in the
     *        widget's font, inside the clip the framework has set.
     *
     * Draws nothing before the buffer is attached or without a font.
     */
    void render(U8G2& display) override;

private:
    /**
     * @brief Observer callback for bind_line(): appends the subject's value.
     * @param binding Binding handle from u8g2gl_obj::add_value_binding().
     */
    static void on_line_changed(void* binding);

    // append_line: one bound line, its newline first unless it is the first.
    void append_line(const char* text);

    u8log_t log_{};                 ///< The engine's state; its grid is the attached block
    uint8_t columns_ = 21;          ///< As last set; the manifest's default
    uint8_t rows_ = 8;              ///< As last set; the manifest's default
    bool attached_ = false;         ///< Whether log_ is initialised on a block
    bool wrote_ = false;            ///< Whether anything has been written since attach or clear
    bool skip_bound_value_ = false; ///< True only inside bind_line(): the value at bind time is not logged
};

#endif // U8G2GL_LOG_H
