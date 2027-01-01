/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/glyph/u8g2gl_glyph.h
 *
 * Purpose: Single Unicode font glyph display widget. Provides u8g2gl_glyph
 *          for rendering icons, symbols, and single characters directly from
 *          U8G2 font icon sets (e.g. Open Iconic, weather icons). Avoids the
 *          storage overhead of separate bitmap byte arrays by leveraging
 *          glyphs already compiled into font tables. Zero heap allocation
 *          ([D-1], [PD-3]).
 *
 * Description: Declarations for the u8g2gl_glyph widget class, codepoint
 *              accessors, static lifecycle methods, and style-driven rendering.
 *
 *              The glyph drawn is either one codepoint (`set_glyph()`) or one
 *              character of a table (`set_glyphs()`), chosen by an index
 *              (`set_index()`, or `bind_index()` from an int subject, which an
 *              enum subject is). The table is a UTF-8 string, one glyph per
 *              character; the widget keeps a pointer to it, never a copy, and
 *              decodes it when it draws. A space in it, an index outside it,
 *              or a character past 16 bits draws nothing. The glyph is placed
 *              in the widget's box by the resolved `align` and `valign`, as a
 *              one-character u8g2gl_label is.
 *
 *              Precedence: while a table is set it is drawn, whatever
 *              set_glyph() holds; with neither a table nor a codepoint
 *              (the default, as glyph="0" always was) nothing is drawn.
 *
 * Exported Classes:
 * - u8g2gl_glyph: Single glyph display widget inheriting from u8g2gl_obj.
 *
 *     Content:
 *     - set_glyph():   Set 16-bit glyph codepoint
 *     - get_glyph():   Retrieve current glyph codepoint
 *     - set_glyphs():  Set the UTF-8 table the index chooses from
 *     - get_glyphs():  Retrieve the table
 *     - set_index():   Choose the table's glyph by index
 *     - get_index():   Retrieve the index
 *     - bind_index():  Drive the index from an int subject
 *     - drawn_glyph(): The codepoint render() draws, or 0 for none
 *
 *     Lifecycle (overrides):
 *     - tick():   Advance animation state; always returns U8G2GL_IDLE [u8g2gl_obj]
 *     - render(): Draw glyph using U8G2 drawGlyph, placed by align and valign [u8g2gl_obj]
 */
#ifndef U8G2GL_GLYPH_H
#define U8G2GL_GLYPH_H

#include <cstdint>
#include "core/u8g2gl_obj.h"
#include "binding/u8g2gl_subject.h"

// Forward declaration of U8G2 display class
class U8G2;

/**
 * @brief Single font glyph display widget.
 *
 * Renders an individual Unicode or font-specific glyph by 16-bit codepoint
 * (e.g., icons from U8G2 Open Iconic fonts). Applies resolved font, draw color,
 * and font mode from style.
 */
class u8g2gl_glyph : public u8g2gl_obj {
public:
    /**
     * @brief Default constructor.
     *
     * Constructs a glyph widget with codepoint 0 (unassigned).
     */
    u8g2gl_glyph();

    // --- Content ---

    /**
     * @brief Set the glyph codepoint to display.
     *
     * Marks the object dirty to request a redraw.
     *
     * @param codepoint 16-bit character or symbol codepoint.
     */
    void set_glyph(uint16_t codepoint);

    /**
     * @brief Retrieve the current glyph codepoint.
     *
     * @return 16-bit glyph codepoint, or 0 if unassigned.
     */
    uint16_t get_glyph() const;

    /**
     * @brief Set the table of glyphs the index chooses from.
     *
     * A UTF-8 string, one glyph per character: index 0 is its first
     * character. The widget keeps the pointer, never a copy, so the string
     * must outlive it — generated code passes a string literal. While a table
     * is set, it is drawn rather than set_glyph()'s codepoint; nullptr goes
     * back to that codepoint. Marks the object dirty.
     *
     * @param table UTF-8 string of glyphs, or nullptr for none.
     */
    void set_glyphs(const char* table);

    /**
     * @brief Retrieve the table of glyphs.
     *
     * @return The pointer set_glyphs() was given, or nullptr.
     */
    const char* get_glyphs() const;

    /**
     * @brief Choose which of the table's glyphs is drawn.
     *
     * Marks the object dirty when the index changes. An index below 0 or past
     * the table's end draws nothing.
     *
     * @param index Zero-based index into the table.
     */
    void set_index(int32_t index);

    /**
     * @brief Retrieve the index.
     *
     * @return The index set_index() was given; 0 by default.
     */
    int32_t get_index() const;

    /**
     * @brief Drive the index from an int subject (an enum subject is one).
     *
     * @param subject The subject; its value is applied now and on each change.
     * @return false only when no binding pool is set
     *         (U8G2GL_SET_BINDING_POOL()) or the pool is full.
     */
    bool bind_index(u8g2gl_subject_int_base* subject);

    /**
     * @brief The codepoint render() draws.
     *
     * With a table, its index-th character; otherwise set_glyph()'s codepoint.
     *
     * @return The codepoint, or 0 when nothing is drawn: no glyph, an index
     *         outside the table, a space, malformed UTF-8, or a character
     *         past 16 bits, which U8G2's drawGlyph() cannot take.
     */
    uint16_t drawn_glyph() const;

    // --- Lifecycle ---

    /**
     * @brief Advance animation state and report next deadline.
     *
     * Glyphs are static visual elements. Always returns U8G2GL_IDLE to
     * permit low-power sleep hinting ([D-15]).
     *
     * @param now_ms Current timestamp in milliseconds (unused).
     * @return U8G2GL_IDLE indicating no scheduled animation frames.
     */
    uint32_t tick(uint32_t now_ms) override;

    /**
     * @brief Render the glyph into the U8G2 display buffer.
     *
     * Applies resolved styling (font, draw color, font mode) and draws the
     * glyph with U8G2's drawGlyph, placed in the box as a one-character
     * u8g2gl_label is: horizontally by `align` against the glyph's width,
     * vertically by `valign` against the font's height. A widget with no
     * width or no height places the glyph at its x or y on that axis.
     *
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;

protected:
    // --- Shared with u8g2gl_turned_glyph ---

    /** @brief Where a glyph goes in its box, in pixels from the box's corner. */
    struct place {
        int x = 0;  ///< Its origin
        int y = 0;  ///< The top of the font's glyph box
    };

    /**
     * @brief Fills the inverted box and sets the font and colours.
     * @return The codepoint to draw, or 0 for none.
     */
    uint16_t prepare(U8G2& display, const u8g2gl_style& style);

    /** @brief Places a glyph drawn at `scale` times its size in a box `w` by `h`. */
    static place placed(U8G2& display, const u8g2gl_style& style, uint16_t codepoint, int w, int h, int scale);

private:
    /**
     * @brief Observer callback for bind_index(); applies the subject's value.
     * @param binding Binding handle from u8g2gl_obj::add_value_binding().
     */
    static void on_index_changed(void* binding);

    const char* glyphs_ = nullptr;  ///< UTF-8 table, not owned; nullptr draws glyph_
    int32_t index_ = 0;             ///< Index into glyphs_
    uint16_t glyph_ = 0;            ///< 16-bit glyph codepoint (0 = unassigned)
};

#endif // U8G2GL_GLYPH_H
