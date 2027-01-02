/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/label/u8g2gl_wrap_label.cpp
 *
 * Purpose: Implementation of u8g2gl_wrap_label and of line breaking.
 *
 * Description: Draws a character at a time, because a line in the middle of a
 *              text has no terminator for drawUTF8() to stop at, and the text may
 *              be in flash and is never copied.
 *
 * Implements:
 * File scope:
 * - U8G2GL_WRAP_MAX_LINES: The most lines counted
 * - utf8_reader: Reads a text a character at a time, as drawUTF8() does
 * - glyph_size, size_of(): A character's advance and its ink
 * - font_height(): The glyph box's
 * - draw_run():    Part of a text, from a point
 *
 * - u8g2gl_next_line(): Where a line ends
 *
 * - u8g2gl_wrap_label: text on several lines
 *     - set_long_mode(), get_long_mode()
 *     - set_line_spacing(), get_line_spacing(), set_max_lines(), get_max_lines()
 *     - measure():        The number of lines, once per change
 *     - draw_text():      Each line, aligned
 *     - line_pitch():     From one line to the next
 *     - draw_last_line(): With "..." where text is left over
 */
#include "widgets/label/u8g2gl_wrap_label.h"
#include "core/u8g2gl_coord.h"

#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

// What design_spec §18 states, held on the targets it is about: every supported
// one has 4-byte pointers.
static_assert(sizeof(void*) != 4 || sizeof(u8g2gl_wrap_label) == 40,
              "a u8g2gl_wrap_label is no longer 40 bytes on a 32-bit target (design_spec §18)");

// The most lines counted: what a byte holds. No panel has more rows of text.
static constexpr int U8G2GL_WRAP_MAX_LINES = 255;

namespace {

// Reads a text a character at a time, as drawUTF8() decodes it.
struct utf8_reader {
    // What U8G2's decoder returns at the end of a text or a line, and part way
    // through a character.
    static constexpr uint16_t END = 0xFFFF;
    static constexpr uint16_t PENDING = 0xFFFE;

    u8x8_t* u8x8;
    const char* at;  ///< After the last character read, or at what ended the text

    utf8_reader(U8G2& display, const char* text) : u8x8(u8g2_GetU8x8(display.getU8g2())), at(text) {
        u8x8_utf8_init(u8x8);
    }

    // next
    // The next character's code, or END without moving past the end.
    uint16_t next() {
        for (;;) {
            const uint16_t code = u8x8_utf8_next(u8x8, static_cast<uint8_t>(*at));
            if (code == END) {
                return END;
            }
            ++at;
            if (code != PENDING) {
                return code;
            }
        }
    }
};

// How far a character moves the next one, and where its own ink ends.
struct glyph_size {
    int advance;
    int ink;
};

// size_of
// Measured as u8g2gl_text_drawn_width() does: a character with no bitmap, or
// one the font lacks, counts by its advance.
//   display — the display, its font set
//   code    — the character
glyph_size size_of(U8G2& display, uint16_t code) {
    u8g2_t* u8g2 = display.getU8g2();
    u8g2->font_decode.glyph_width = 0;
    const int advance = u8g2_GetGlyphWidth(u8g2, code);
    const int width = u8g2->font_decode.glyph_width;
    return {advance, width != 0 ? u8g2->glyph_x_offset + width : advance};
}

// font_height
// The glyph box's height; getDescent() is negative.
int font_height(U8G2& display) {
    return static_cast<int>(display.getAscent()) - static_cast<int>(display.getDescent());
}

// draw_run
// Draws text up to a point in it, as drawUTF8() would draw it on its own.
//   display — the display, the style applied
//   text    — where to start
//   end     — where to stop
//   x, y    — its origin: the top of the glyph box
// Returns the x after it.
int draw_run(U8G2& display, const char* text, const char* end, int x, int y) {
    utf8_reader reader(display, text);
    while (reader.at < end) {
        const uint16_t code = reader.next();
        if (code == utf8_reader::END) {
            break;
        }
        x += static_cast<int>(display.drawGlyph(u8g2gl_coord_pos(static_cast<int16_t>(x)),
                                                u8g2gl_coord_pos(static_cast<int16_t>(y)), code));
    }
    return x;
}

}  // namespace

// u8g2gl_next_line
// Reads until a character does not fit, remembering the last place a line may
// end. A space never fails to fit: at the end of a line it is not drawn.
//   display — U8G2 display driver instance, its font set
//   text    — a terminated UTF-8 text, not nullptr
//   width   — the pixels a line may take; 0 or less for no limit
u8g2gl_text_line u8g2gl_next_line(U8G2& display, const char* text, int width) {
    u8g2gl_text_line line = {text, nullptr, 0};      // up to the last character that is no space
    u8g2gl_text_line at_space = {text, nullptr, 0};  // up to the last word that is whole
    int advance = 0;
    utf8_reader reader(display, text);
    for (;;) {
        // --- Step 1: The end of the text, or a line break in it ---
        const uint16_t code = reader.next();
        if (code == utf8_reader::END) {
            line.next = *reader.at == '\0' ? nullptr : reader.at + 1;
            return line;
        }

        // --- Step 2: A space after a word: the line may end before it ---
        const glyph_size size = size_of(display, code);
        if (code == ' ') {
            if (line.end != text) {
                at_space = line;
                at_space.next = reader.at;
            }
            advance += size.advance;
            continue;
        }

        // --- Step 3: A character that does not fit ends the line ---
        if (width > 0 && line.end != text && advance + size.ink > width) {
            if (at_space.next != nullptr) {
                return at_space;
            }
            line.next = line.end;
            return line;
        }
        line.end = reader.at;
        line.width = advance + size.ink;
        advance += size.advance;
    }
}

// u8g2gl_wrap_label
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_wrap_label::u8g2gl_wrap_label() = default;

// u8g2gl_wrap_label::set_long_mode
// Both kinds of mode, through the one guarded change the base makes.
//   mode — clip, dots or wrap
void u8g2gl_wrap_label::set_long_mode(u8g2gl_long_mode_t mode) {
    change_long_mode(mode);
}

void u8g2gl_wrap_label::set_long_mode(u8g2gl_wrap_mode_t mode) {
    change_long_mode(mode);
}

uint8_t u8g2gl_wrap_label::get_long_mode() const {
    return long_mode_;
}

// u8g2gl_wrap_label::set_line_spacing
// Another spacing may fit another number of lines, as another size may.
//   pixels — extra pixels between lines
void u8g2gl_wrap_label::set_line_spacing(int8_t pixels) {
    if (pixels != line_spacing_) {
        line_spacing_ = pixels;
        on_size_changed();
    }
}

int8_t u8g2gl_wrap_label::get_line_spacing() const {
    return line_spacing_;
}

// u8g2gl_wrap_label::set_max_lines
//   lines — the most to draw, or 0 for as many as fit
void u8g2gl_wrap_label::set_max_lines(uint8_t lines) {
    if (lines != max_lines_) {
        max_lines_ = lines;
        on_size_changed();
    }
}

uint8_t u8g2gl_wrap_label::get_max_lines() const {
    return max_lines_;
}

int u8g2gl_wrap_label::line_pitch(int font_height) const {
    const int pitch = font_height + line_spacing_;
    return pitch > 1 ? pitch : 1;
}

// u8g2gl_wrap_label::measure
// Counted once per change, so a frame knows how tall the block is, and that its
// last line is cut short, before it draws the first.
//   display — U8G2 display driver instance, the label's font set
//   text    — the text; nullptr or "" has no lines
bool u8g2gl_wrap_label::measure(U8G2& display, const char* text) {
    if (long_mode_ != U8G2GL_LONG_WRAP) {
        return u8g2gl_label::measure(display, text);
    }

    // --- Step 1: How many lines may be drawn ---
    // At least one, so a box shorter than the font still shows something.
    int limit = U8G2GL_WRAP_MAX_LINES;
    if (max_lines_ != 0) {
        limit = max_lines_;
    }
    if (h_ > 0) {
        const int height = font_height(display);
        const int fit = h_ > height ? (h_ - height) / line_pitch(height) + 1 : 1;
        if (fit < limit) {
            limit = fit;
        }
    }

    // --- Step 2: How many there are, up to that ---
    // A line break that ends the text leaves nothing over.
    const bool had_overflow = overflow_;
    int count = 0;
    while (text != nullptr && *text != '\0' && count < limit) {
        text = u8g2gl_next_line(display, text, w_).next;
        ++count;
    }
    line_count_ = static_cast<uint8_t>(count);
    overflow_ = text != nullptr && *text != '\0';
    needs_layout_ = false;
    return overflow_ != had_overflow;
}

// u8g2gl_wrap_label::draw_text
//   display — U8G2 display driver instance, the style applied
//   text    — the text to draw, already resolved by render()
//   draw_y  — where a single line would go; unused under wrap
//   style   — the resolved style render() draws with
void u8g2gl_wrap_label::draw_text(U8G2& display, const char* text, int16_t draw_y, const u8g2gl_style& style) {
    if (long_mode_ != U8G2GL_LONG_WRAP) {
        u8g2gl_label::draw_text(display, text, draw_y, style);
        return;
    }

    // --- Step 1: Place the block, by render()'s rules for one line ---
    const int height = font_height(display);
    const int pitch = line_pitch(height);
    const int spare = h_ - (height + (line_count_ - 1) * pitch);
    int y = y_;
    if (h_ > 0 && style.valign == U8G2GL_VALIGN_BOTTOM) {
        y += spare;
    } else if (h_ > 0 && style.valign == U8G2GL_VALIGN_CENTER) {
        y += spare / 2;
    }

    // --- Step 2: Each line, aligned on its own ---
    for (int row = 0; row < line_count_ && text != nullptr; ++row) {
        if (overflow_ && row == line_count_ - 1) {
            draw_last_line(display, text, y, style.align);
            return;
        }
        const u8g2gl_text_line line = u8g2gl_next_line(display, text, w_);
        const int bearing = style.align == U8G2GL_ALIGN_CENTER ? u8g2gl_text_left_bearing(display, text) : 0;
        draw_run(display, text, line.end, aligned_x(line.width, bearing, style.align), y);
        text = line.next;
        y += pitch;
    }
}

// u8g2gl_wrap_label::draw_last_line
// Cut as `dots` cuts a single line: after the last whole character that leaves
// room for "...", whether or not that ends a word. Where not even "..." fits,
// it is drawn from the left and the clip cuts it.
void u8g2gl_wrap_label::draw_last_line(U8G2& display, const char* text, int y, u8g2gl_align_t align) {
    static constexpr char ELLIPSIS[] = "...";
    const int dots = u8g2gl_text_drawn_width(display, ELLIPSIS);

    // --- Step 1: The longest start that fits with "..." ---
    const char* end = text;
    int advance = 0;
    utf8_reader reader(display, text);
    for (uint16_t code = reader.next(); code != utf8_reader::END; code = reader.next()) {
        const int longer = advance + size_of(display, code).advance;
        if (w_ > 0 && longer + dots > w_) {
            break;
        }
        advance = longer;
        end = reader.at;
    }

    // --- Step 2: Draw the two as one text ---
    const int width = advance + dots;
    const int bearing = align == U8G2GL_ALIGN_CENTER ? u8g2gl_text_left_bearing(display, end == text ? ELLIPSIS : text) : 0;
    const int x = w_ > 0 && width > w_ ? x_ : aligned_x(width, bearing, align);
    draw_run(display, ELLIPSIS, ELLIPSIS + sizeof(ELLIPSIS) - 1, draw_run(display, text, end, x, y), y);
}
