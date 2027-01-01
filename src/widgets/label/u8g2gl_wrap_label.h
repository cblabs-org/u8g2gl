/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/label/u8g2gl_wrap_label.h
 *
 * Purpose: A label whose text fills its width and carries on below:
 *          `long_mode="wrap"`. Apart from u8g2gl_label, so a program that
 *          wraps no text links none of this.
 *
 *          The element is still `<u8g2gl_label>`: the label's manifest names
 *          this class for one that wraps, and the generator constructs it.
 *          Hand-written code that wants one declares it.
 *
 * Description: Declaration of u8g2gl_wrap_label, and of the one function that
 *              decides where a line ends. Lines are found as they are drawn and
 *              never stored, so a long text costs the RAM of a short one.
 *
 * Exported Functions:
 * - u8g2gl_next_line(): Where a text's first line ends and its second starts
 *
 * Exported Classes:
 * - u8g2gl_text_line: One line of a longer text.
 * - u8g2gl_wrap_label: inheriting from u8g2gl_label.
 *
 *     Overflow:
 *     - set_long_mode():    Select clip / dots / wrap
 *     - get_long_mode():    Query the current mode, of either kind
 *
 *     Lines (meaningful only under wrap):
 *     - set_line_spacing(), get_line_spacing(): Extra pixels between lines
 *     - set_max_lines(), get_max_lines():       The most lines to draw
 *
 *     Child events it raises (u8g2gl_obj::on_child_event()):
 *     - OVERFLOW_CHANGED: Under wrap, its text started or stopped having more
 *                         lines than are drawn
 */
#ifndef U8G2GL_WRAP_LABEL_H
#define U8G2GL_WRAP_LABEL_H

#include <cstdint>
#include "widgets/label/u8g2gl_label.h"

// Forward declaration of U8G2 display class
class U8G2;

/** @brief One line of a longer text: what u8g2gl_next_line() found. */
struct u8g2gl_text_line {
    const char* end;   ///< After its last character that is drawn
    const char* next;  ///< Where the next line starts; nullptr after the last
    int width;         ///< As u8g2gl_text_drawn_width() measures it
};

/**
 * @brief Find where a text's first line ends, in the display's current font.
 *
 * A line ends at a line break in the text, or at the last space before the word
 * that does not fit. A word too wide for a whole line is cut between two
 * characters, never inside a UTF-8 one. Spaces at the end of a line belong to
 * neither line; those at its start are kept.
 *
 * A line holds at least one character, whatever the width, so calling again
 * with `next` always reaches the end of the text.
 *
 * @param display The display, its font set.
 * @param text    A terminated UTF-8 text; not nullptr.
 * @param width   The pixels a line may take; 0 or less for no limit.
 */
u8g2gl_text_line u8g2gl_next_line(U8G2& display, const char* text, int width);

/**
 * @brief A u8g2gl_label that can also draw its text on several lines.
 *
 * Starts in `long_mode="clip"`, and then draws exactly as a u8g2gl_label does.
 */
class u8g2gl_wrap_label : public u8g2gl_label {
public:
    /** @brief Default constructor: `long_mode="clip"`, no extra line spacing. */
    u8g2gl_wrap_label();

    using u8g2gl_label::set_long_mode;

    /** @brief One line, clipped or shortened, as u8g2gl_label::set_long_mode(). */
    void set_long_mode(u8g2gl_long_mode_t mode);

    /**
     * @brief Fill the width and carry on below (u8g2gl_next_line()).
     *
     * `align` places each line and `valign` the block of them. As many whole
     * lines are drawn as the height holds, and never fewer than one. Where text
     * is left over, the last line ends in "...".
     */
    void set_long_mode(u8g2gl_wrap_mode_t mode);

    /**
     * @brief Query the current mode.
     * @return A u8g2gl_long_mode_t or a u8g2gl_wrap_mode_t value: a plain
     *         number, because it may be either. Compare it with U8G2GL_LONG_*.
     */
    uint8_t get_long_mode() const;

    /**
     * @brief Add pixels between lines, which are the font's height apart.
     * @param pixels May be negative, to close up a font with tall accents.
     */
    void set_line_spacing(int8_t pixels);

    /** @brief The extra pixels between lines. */
    int8_t get_line_spacing() const;

    /**
     * @brief Draw no more than this many lines.
     * @param lines 0 for as many as the height holds, which is the most drawn
     *              whatever this says.
     */
    void set_max_lines(uint8_t lines);

    /** @brief The most lines to draw, or 0. */
    uint8_t get_max_lines() const;

protected:
    /** @brief Under wrap, counts the lines and decides whether text is left over. */
    bool measure(U8G2& display, const char* text) override;

    /** @brief Draws the lines under wrap, else as u8g2gl_label. */
    void draw_text(U8G2& display, const char* text, int16_t draw_y, const u8g2gl_style& style) override;

private:
    // u8g2gl_wrap_label::line_pitch
    // From one line's top to the next, and at least 1, so lines move down.
    //   font_height — the glyph box's, in pixels
    int line_pitch(int font_height) const;

    // u8g2gl_wrap_label::draw_last_line
    // The last line when there is more text than lines: as much as fits, "...".
    //   display — U8G2 display driver instance, the style applied
    //   text    — where the line starts
    //   y       — the line's top
    //   align   — the resolved style's alignment
    void draw_last_line(U8G2& display, const char* text, int y, u8g2gl_align_t align);

    int8_t line_spacing_ = 0;  ///< Extra pixels between lines
    uint8_t max_lines_ = 0;    ///< The most lines, or 0
    uint8_t line_count_ = 0;   ///< How many are drawn, as last measured
};

#endif // U8G2GL_WRAP_LABEL_H
