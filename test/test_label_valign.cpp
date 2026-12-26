/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_label_valign.cpp
 *
 * Purpose: Proves a label's `valign` in real U8G2 pixels. Where the text sits
 *          vertically is a matter of glyph metrics, which only real U8G2 has,
 *          so each case renders the label through u8g2gl_render_object() and
 *          compares the frame with a reference drawn by U8G2 itself at the row
 *          `valign` promises: the glyph box's top at the label's top for `top`,
 *          its bottom at the label's bottom for `bottom`, and today's centring
 *          for `center`, unchanged to the pixel.
 *
 * Description: Two fonts of different heights, each in a box taller than the
 *              font, and:
 *              - clip: every value against its reference;
 *              - scroll: a label wider than its box, before and after the
 *                marquee has moved, against its reference;
 *              - dots: the text and its ellipsis lie wholly in the rows the
 *                glyph box occupies for that value;
 *              - centre is the default, and setting it explicitly draws the
 *                same frame as never setting it;
 *              - a named style's valign places the text as the label's own
 *                does, and the label's own wins over the style's.
 *              The reference is drawn under the state the framework
 *              establishes for every render (font position top, reference
 *              height over every glyph; u8g2gl_state_saver) and the label's
 *              own clip, so it differs from the label only in being drawn by
 *              hand at the expected row.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstring>

#include "core/u8g2gl_core.h"
#include "widgets/label/u8g2gl_label.h"
#include "widgets/label/u8g2gl_scroll_label.h"
#include "style/u8g2gl_style.h"
#include "core/u8g2gl_tree.h"
#include "styled.h"

namespace {

constexpr int kDisplayWidth = 128;
constexpr int kDisplayHeight = 64;
constexpr size_t kBufferBytes = kDisplayWidth * kDisplayHeight / 8;

using frame_t = std::array<uint8_t, kBufferBytes>;

// The label's box: taller than either font, so the three values differ.
constexpr int16_t kX = 10;
constexpr int16_t kY = 8;
constexpr int16_t kW = 60;
constexpr int16_t kH = 30;

// A real U8G2 C++ object over a full frame buffer, with no hardware behind it.
class real_display {
public:
    real_display() {
        // --- Step 1: The body of u8g2_Setup_ssd1306_128x64_noname_f() ---
        u8g2_t* u8g2 = display_.getU8g2();
        uint8_t tile_buf_height = 0;
        u8g2_SetupDisplay(u8g2, u8x8_d_ssd1306_128x64_noname, u8x8_cad_001,
                          u8x8_byte_empty, u8x8_dummy_cb);
        uint8_t* buf = u8g2_m_16_8_f(&tile_buf_height);
        u8g2_SetupBuffer(u8g2, buf, tile_buf_height, u8g2_ll_hvline_vertical_top_lsb, U8G2_R0);

        // --- Step 2: Initialise and clear, as a frame does ---
        u8g2_InitDisplay(u8g2);
        display_.clearBuffer();
    }

    U8G2& display() { return display_; }

    // u8g2_m_16_8_f() returns one static buffer shared by every instance, so a
    // comparison copies each frame out before the next is drawn.
    frame_t snapshot() {
        frame_t out{};
        std::memcpy(out.data(), display_.getBufferPtr(), kBufferBytes);
        return out;
    }

private:
    U8G2 display_;
};

// pixel
// One pixel of a snapshot, in the SSD1306 vertical-top-LSB layout.
bool pixel(const frame_t& f, int x, int y) {
    return ((f[(y / 8) * kDisplayWidth + x] >> (y % 8)) & 1) != 0;
}

// lit_count
// How many pixels of a snapshot are set: a guard against comparing two blanks.
int lit_count(const frame_t& f) {
    int n = 0;
    for (int y = 0; y < kDisplayHeight; ++y) {
        for (int x = 0; x < kDisplayWidth; ++x) {
            n += pixel(f, x, y) ? 1 : 0;
        }
    }
    return n;
}

// glyph_box_height
// The height the label measures, ascent minus descent, under the reference
// height the framework establishes for every render: every glyph of the font.
int glyph_box_height(U8G2& display, const uint8_t* font) {
    display.setFont(font);
    display.setFontRefHeightAll();
    return static_cast<int>(display.getAscent()) - static_cast<int>(display.getDescent());
}

// expected_top
// Where valign puts the glyph box's top, worked out from the definition rather
// than read from the label: the label's top, centred (today's formula), or the
// label's bottom less the box.
int expected_top(u8g2gl_valign_t valign, int font_height) {
    switch (valign) {
        case U8G2GL_VALIGN_TOP:
            return kY;
        case U8G2GL_VALIGN_BOTTOM:
            return kY + kH - font_height;
        case U8G2GL_VALIGN_CENTER:
        default:
            return kY + (kH - font_height) / 2;
    }
}

// render_label
// One frame holding only the label, drawn as the framework draws it.
frame_t render_label(real_display& real, u8g2gl_label& label) {
    real.display().clearBuffer();
    u8g2gl_obj* const objs[] = {&label};
    const uint8_t parents[] = {U8G2GL_NO_PARENT};
    u8g2gl_render_object(real.display(), objs, parents, 0);
    return real.snapshot();
}

// render_reference
// The same text drawn by hand at (x, top), under the framework's font state
// and the label's own clip.
frame_t render_reference(real_display& real, const uint8_t* font, const char* text, int x, int top) {
    U8G2& display = real.display();
    display.clearBuffer();
    display.setFont(font);
    display.setFontPosTop();
    display.setFontRefHeightAll();
    display.setDrawColor(1);
    display.setFontMode(0);
    const u8g2gl_rect box = {kX, kY, kW, kH};
    u8g2gl_apply_clip(display, box);
    // U8G2's top position puts the glyph box's first row one below its y.
    display.drawUTF8(static_cast<u8g2_uint_t>(x), static_cast<u8g2_uint_t>(top - 1), text);
    display.setMaxClipWindow();
    return real.snapshot();
}

// The two fonts, of different heights.
const uint8_t* const kFonts[] = {u8g2_font_6x10_tf, u8g2_font_helvR08_tr};
const u8g2gl_valign_t kValues[] = {U8G2GL_VALIGN_TOP, U8G2GL_VALIGN_CENTER, U8G2GL_VALIGN_BOTTOM};

}  // namespace

// Every value, at both fonts, under the default long_mode: the frame is the
// reference drawn at the row the value promises.
TEST(LabelValignPixels, ClipDrawsAtThePromisedRowForEveryValueAndFont) {
    real_display real;
    for (const uint8_t* font : kFonts) {
        const int font_height = glyph_box_height(real.display(), font);
        ASSERT_LT(font_height, kH) << "the box must be taller than the font";
        for (u8g2gl_valign_t valign : kValues) {
            styled<u8g2gl_label> label;
            label.set_coords(kX, kY, kW, kH);
            label.set_font(font);
            label.set_text("Hgjy");
            label.set_valign(valign);

            const frame_t drawn = render_label(real, label);
            const frame_t reference = render_reference(real, font, "Hgjy", kX, expected_top(valign, font_height));
            EXPECT_GT(lit_count(drawn), 0);
            EXPECT_EQ(drawn, reference) << "valign " << static_cast<int>(valign);
        }
    }
}

// A label exactly as tall as its font holds every row the font draws. The
// ink is found by drawing the same label unclipped, so a row the box cuts off
// shows as a difference; the box's own first and last rows bound it. U8G2's
// top position starts a pixel below y, which lost the last row of g, j, p, q,
// y and the comma in every such label (runtime 0.29.3).
TEST(LabelValignPixels, ALabelAsTallAsItsFontLosesNoRow) {
    real_display real;
    // Wide enough for the text in every font, so only the height can cut it.
    constexpr int16_t kWide = 110;
    const uint8_t* const fonts[] = {u8g2_font_6x10_tf, u8g2_font_helvR08_tr, u8g2_font_5x7_tr, u8g2_font_helvB12_tr};
    for (const uint8_t* font : fonts) {
        const int font_height = glyph_box_height(real.display(), font);
        for (u8g2gl_valign_t valign : kValues) {
            styled<u8g2gl_label> label;
            label.set_coords(kX, kY, kWide, static_cast<int16_t>(font_height));
            label.set_font(font);
            label.set_text("{gjpqy|},");
            label.set_valign(valign);
            const frame_t clipped = render_label(real, label);
            label.set_overflow(U8G2GL_OVERFLOW_VISIBLE);
            const frame_t whole = render_label(real, label);

            EXPECT_GT(lit_count(clipped), 0);
            EXPECT_EQ(clipped, whole) << "font height " << font_height << ", valign " << static_cast<int>(valign);
        }
    }
}

// The three values draw three different frames: top and bottom really move the
// text, by the whole of the spare height between them.
TEST(LabelValignPixels, TopAndBottomAreTheFullSpareHeightApart) {
    real_display real;
    const uint8_t* font = u8g2_font_6x10_tf;
    const int font_height = glyph_box_height(real.display(), font);
    frame_t frames[3];
    int i = 0;
    for (u8g2gl_valign_t valign : kValues) {
        styled<u8g2gl_label> label;
        label.set_coords(kX, kY, kW, kH);
        label.set_font(font);
        label.set_text("H");
        label.set_valign(valign);
        frames[i++] = render_label(real, label);
    }
    EXPECT_NE(frames[0], frames[1]);
    EXPECT_NE(frames[1], frames[2]);

    // The bottom frame is the top frame moved down by kH - font_height rows.
    const int shift = kH - font_height;
    for (int y = 0; y < kDisplayHeight; ++y) {
        for (int x = 0; x < kDisplayWidth; ++x) {
            const bool moved = (y - shift >= 0) && pixel(frames[0], x, y - shift);
            EXPECT_EQ(pixel(frames[2], x, y), moved) << "(" << x << ", " << y << ")";
        }
    }
}

// center is the default: never setting it and setting it draw the same frame.
TEST(LabelValignPixels, CenterIsTheDefaultAndUnchanged) {
    real_display real;
    styled<u8g2gl_label> unset;
    unset.set_coords(kX, kY, kW, kH);
    unset.set_font(u8g2_font_helvR08_tr);
    unset.set_text("Plat");
    EXPECT_EQ(unset.get_valign(), U8G2GL_VALIGN_CENTER);
    const frame_t before = render_label(real, unset);

    styled<u8g2gl_label> set;
    set.set_coords(kX, kY, kW, kH);
    set.set_font(u8g2_font_helvR08_tr);
    set.set_text("Plat");
    set.set_valign(U8G2GL_VALIGN_CENTER);
    EXPECT_EQ(render_label(real, set), before);
}

// valign is a style property (§10), as align is: a named style that sets it
// moves the text to the promised row for every value, at both fonts, and
// draws exactly what the label's own setting of the same value draws.
TEST(LabelValignPixels, StyleSetsValignForEveryValueAndFont) {
    real_display real;
    for (const uint8_t* font : kFonts) {
        const int font_height = glyph_box_height(real.display(), font);
        for (u8g2gl_valign_t valign : kValues) {
            u8g2gl_style style;
            style.set_valign(valign);
            styled<u8g2gl_label> label;
            label.set_coords(kX, kY, kW, kH);
            label.set_font(font);
            label.set_text("Hgjy");
            label.apply_style(style);
            EXPECT_EQ(label.get_valign(), valign);

            const frame_t drawn = render_label(real, label);
            EXPECT_EQ(drawn, render_reference(real, font, "Hgjy", kX, expected_top(valign, font_height)))
                << "valign " << static_cast<int>(valign);
        }
    }
}

// A style's bottom really changes the label's pixels: it differs from the
// unstyled (centred) frame.
TEST(LabelValignPixels, StyleValignChangesThePixels) {
    real_display real;
    styled<u8g2gl_label> plain;
    plain.set_coords(kX, kY, kW, kH);
    plain.set_font(u8g2_font_6x10_tf);
    plain.set_text("Plat");
    const frame_t centred = render_label(real, plain);

    u8g2gl_style bottom;
    bottom.set_valign(U8G2GL_VALIGN_BOTTOM);
    styled<u8g2gl_label> styled;
    styled.set_coords(kX, kY, kW, kH);
    styled.set_font(u8g2_font_6x10_tf);
    styled.set_text("Plat");
    styled.apply_style(bottom);
    EXPECT_GT(lit_count(centred), 0);
    EXPECT_NE(render_label(real, styled), centred);
}

// The label's own valign wins over its style's, whether the style is applied
// before or after it, as generated code applies styles then own attributes.
// An applied style goes over the look, so a valign it sets wins and one it
// leaves alone keeps the element's own.
TEST(LabelValignPixels, AnAppliedValignOverridesTheLooks) {
    real_display real;
    const uint8_t* font = u8g2_font_helvR08_tr;
    const int font_height = glyph_box_height(real.display(), font);
    const frame_t top = render_reference(real, font, "Plat", kX, expected_top(U8G2GL_VALIGN_TOP, font_height));
    const frame_t bottom = render_reference(real, font, "Plat", kX, expected_top(U8G2GL_VALIGN_BOTTOM, font_height));

    const u8g2gl_style look = u8g2gl_style().with_font(font).with_valign(U8G2GL_VALIGN_TOP);
    static constexpr u8g2gl_style at_bottom = u8g2gl_style().with_valign(U8G2GL_VALIGN_BOTTOM);
    static constexpr u8g2gl_style says_nothing = u8g2gl_style().with_font_mode(U8G2GL_FONT_MODE_TRANSPARENT);

    u8g2gl_label label;
    label.set_coords(kX, kY, kW, kH);
    label.set_text("Plat");
    label.set_look(look);
    EXPECT_EQ(render_label(real, label), top);
    label.apply_style(at_bottom);
    EXPECT_EQ(render_label(real, label), bottom);
    label.apply_style(says_nothing);
    EXPECT_EQ(render_label(real, label), top);
}

// A scrolling label takes the same row: at the origin and after the marquee
// has stepped, each frame is the reference at the promised row, shifted left
// by the scroll.
TEST(LabelValignPixels, ScrollingLabelDrawsAtThePromisedRow) {
    real_display real;
    const char* text = "A marquee line far wider than its box";
    for (const uint8_t* font : kFonts) {
        const int font_height = glyph_box_height(real.display(), font);
        for (u8g2gl_valign_t valign : kValues) {
            styled<u8g2gl_scroll_label> label;
            label.set_coords(kX, kY, kW, kH);
            label.set_font(font);
            label.set_text(text);
            label.set_long_mode(U8G2GL_LONG_SCROLL);
            label.set_scroll_px_per_sec(100);
            label.set_initial_delay_ms(0);
            label.set_valign(valign);
            const int top = expected_top(valign, font_height);

            // --- At the origin: the first render measures and draws unscrolled ---
            frame_t drawn = render_label(real, label);
            EXPECT_GT(lit_count(drawn), 0);
            EXPECT_EQ(drawn, render_reference(real, font, text, kX, top)) << "valign " << static_cast<int>(valign);

            // --- After three steps: the text has moved left, not up or down ---
            uint32_t now = 1000;
            label.tick(now);  // starts the (zero) initial delay
            for (int step = 0; step < 3; ++step) {
                now += 10;
                label.tick(now);
            }
            drawn = render_label(real, label);
            // A label scrolled by s draws at x - s; the reference draws there too,
            // wrapping a negative origin as U8G2 expects (u8g2gl_coord_pos()).
            const int scrolled_x = kX - 3;
            EXPECT_EQ(drawn, render_reference(real, font, text, scrolled_x, top)) << "valign " << static_cast<int>(valign);
        }
    }
}

// dots draws the text and its ellipsis in the glyph box's rows for the value,
// and nowhere else.
TEST(LabelValignPixels, DotsStayInThePromisedRows) {
    real_display real;
    for (const uint8_t* font : kFonts) {
        const int font_height = glyph_box_height(real.display(), font);
        for (u8g2gl_valign_t valign : kValues) {
            styled<u8g2gl_label> label;
            label.set_coords(kX, kY, kW, kH);
            label.set_font(font);
            label.set_text("A line far too long for the box");
            label.set_long_mode(U8G2GL_LONG_DOTS);
            label.set_valign(valign);
            const frame_t drawn = render_label(real, label);
            const int top = expected_top(valign, font_height);

            int inside = 0;
            for (int y = 0; y < kDisplayHeight; ++y) {
                for (int x = 0; x < kDisplayWidth; ++x) {
                    if (!pixel(drawn, x, y)) {
                        continue;
                    }
                    EXPECT_TRUE(y >= top && y < top + font_height)
                        << "valign " << static_cast<int>(valign) << " lit (" << x << ", " << y << ")";
                    ++inside;
                }
            }
            EXPECT_GT(inside, 0);
            // The ellipsis is the last thing drawn at the right edge: its
            // columns are lit within the promised rows.
            bool edge_lit = false;
            for (int y = top; y < top + font_height; ++y) {
                for (int x = kX + kW - 6; x < kX + kW; ++x) {
                    edge_lit = edge_lit || pixel(drawn, x, y);
                }
            }
            EXPECT_TRUE(edge_lit) << "valign " << static_cast<int>(valign);
        }
    }
}
