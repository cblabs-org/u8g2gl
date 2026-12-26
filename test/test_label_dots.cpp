/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_label_dots.cpp
 *
 * Purpose: Proves a label's `long_mode="dots"` in real U8G2 pixels. A text
 *          wider than its label draws as the longest prefix of whole UTF-8
 *          glyphs that fits with "..." after it, and that shortened text is
 *          aligned as a text that fits would be. Which glyphs fit, and where
 *          the shortened text then sits, are matters of glyph metrics, which
 *          only real U8G2 has.
 *
 * Description: Each case renders the label through u8g2gl_render_object() and
 *              compares the frame with a reference U8G2 draws by hand: the
 *              expected shortened text at the expected x, under the state the
 *              framework establishes for every render and the label's own
 *              clip. The expected text is found independently of the label,
 *              by measuring every whole-glyph prefix with "..." after it and
 *              keeping the longest that fits. The cases:
 *              - left, centre and right overflow, at two fonts;
 *              - a two-byte glyph at the cut point, kept whole or left out;
 *              - a box narrower than "...", which draws it left-aligned and
 *                clipped, whatever the alignment;
 *              - a bound text that changes from fitting to overflowing and
 *                back;
 *              - a buffer rewritten in place, re-measured by refresh_text();
 *              - valign top with dots.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstring>
#include <string>

#include "core/u8g2gl_core.h"
#include "widgets/label/u8g2gl_label.h"
#include "binding/u8g2gl_subject.h"
#include "core/u8g2gl_tree.h"
#include "styled.h"

// These tests bind by hand, so the program supplies the pool, before any test
// runs; the runtime has none (§16).
[[maybe_unused]] static const bool s_binding_pool_set = U8G2GL_SET_BINDING_POOL(16);

namespace {

constexpr int kDisplayWidth = 128;
constexpr int kDisplayHeight = 64;
constexpr size_t kBufferBytes = kDisplayWidth * kDisplayHeight / 8;

using frame_t = std::array<uint8_t, kBufferBytes>;

// The label's box: room for some glyphs and "...", far short of the text.
constexpr int16_t kX = 10;
constexpr int16_t kY = 8;
constexpr int16_t kW = 60;
constexpr int16_t kH = 30;

constexpr const char* kLongText = "A line far too long for the box";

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

// measure
// A text's drawn width in a font: its last lit column plus one, the text drawn
// unclipped from x = 0 into a cleared buffer, which is cleared again after.
// Found from pixels rather than by the label's own measurement, so the
// reference is independent of it. Every text measured here ends in a glyph
// with ink.
int measure(U8G2& display, const uint8_t* font, const std::string& text) {
    display.clearBuffer();
    display.setFont(font);
    display.setFontPosTop();
    display.setMaxClipWindow();
    display.drawUTF8(0, 0, text.c_str());
    const uint8_t* buf = display.getBufferPtr();
    int last = -1;
    for (int x = 0; x < kDisplayWidth; ++x) {
        for (int page = 0; page < kDisplayHeight / 8; ++page) {
            if (buf[page * kDisplayWidth + x] != 0) {
                last = x;
            }
        }
    }
    display.clearBuffer();
    return last + 1;
}

// bearing
// Where a text's ink starts in a font, from its origin: its first lit column,
// the text drawn unclipped from x = 8 into a cleared buffer, less 8, so a
// glyph overhanging left still counts. Found from pixels, as measure() is.
int bearing(U8G2& display, const uint8_t* font, const std::string& text) {
    constexpr int kOrigin = 8;
    display.clearBuffer();
    display.setFont(font);
    display.setFontPosTop();
    display.setMaxClipWindow();
    display.drawUTF8(kOrigin, 0, text.c_str());
    const uint8_t* buf = display.getBufferPtr();
    int first = kOrigin;
    for (int x = kDisplayWidth - 1; x >= 0; --x) {
        for (int page = 0; page < kDisplayHeight / 8; ++page) {
            if (buf[page * kDisplayWidth + x] != 0) {
                first = x;
            }
        }
    }
    display.clearBuffer();
    return first - kOrigin;
}

// glyph_box_height
// The height the label measures, ascent minus descent, under the reference
// height the framework establishes for every render: every glyph of the font.
int glyph_box_height(U8G2& display, const uint8_t* font) {
    display.setFont(font);
    display.setFontRefHeightAll();
    return static_cast<int>(display.getAscent()) - static_cast<int>(display.getDescent());
}

// expected_shortened
// The text dots promises for `text` in a box `width` wide, found by brute
// force rather than by the label's own search: every prefix that ends on a
// glyph boundary is measured with "..." after it, and the longest that fits
// is kept. When not even "..." fits, it is "..." alone.
std::string expected_shortened(U8G2& display, const uint8_t* font, const std::string& text, int width) {
    std::string best = "...";
    for (size_t end = 1; end <= text.size(); ++end) {
        const bool boundary = end == text.size() || (static_cast<uint8_t>(text[end]) & 0xC0) != 0x80;
        if (!boundary) {
            continue;
        }
        const std::string candidate = text.substr(0, end) + "...";
        if (measure(display, font, candidate) <= width) {
            best = candidate;
        }
    }
    return best;
}

// expected_x
// Where the shortened text starts: aligned in the box as a text that fits is,
// its lit span (from `ink_start` to its drawn width) centred, or at the box's
// left when it is wider than the box ("..." alone, too wide).
int expected_x(u8g2gl_align_t align, int16_t x, int16_t w, int text_width, int ink_start) {
    if (text_width > w || align == U8G2GL_ALIGN_LEFT) {
        return x;
    }
    if (align == U8G2GL_ALIGN_CENTER) {
        return x + (w - (text_width - ink_start)) / 2 - ink_start;
    }
    return x + (w - text_width);
}

// centred_top
// The row valign center (the default) puts the glyph box's top at.
int centred_top(int16_t y, int16_t h, int font_height) {
    return y + (h - font_height) / 2;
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
// `text` drawn by hand at (x, top), under the framework's font state and the
// clip of `box`, the label's own.
frame_t render_reference(real_display& real, const uint8_t* font, const std::string& text, int x, int top,
                         const u8g2gl_rect& box) {
    U8G2& display = real.display();
    display.clearBuffer();
    display.setFont(font);
    display.setFontPosTop();
    display.setFontRefHeightAll();
    display.setDrawColor(1);
    display.setFontMode(0);
    u8g2gl_apply_clip(display, box);
    // U8G2's top position puts the glyph box's first row one below its y.
    display.drawUTF8(static_cast<u8g2_uint_t>(x), static_cast<u8g2_uint_t>(top - 1), text.c_str());
    display.setMaxClipWindow();
    return real.snapshot();
}

// The two fonts: a monospace one with Latin-1 (for é) and a proportional one.
const uint8_t* const kFonts[] = {u8g2_font_6x10_tf, u8g2_font_helvR08_tr};
const u8g2gl_align_t kAligns[] = {U8G2GL_ALIGN_LEFT, U8G2GL_ALIGN_CENTER, U8G2GL_ALIGN_RIGHT};

}  // namespace

// The independent search agrees with arithmetic on the monospace font, so the
// reference the other cases compare with is itself checked: 6x10 advances 6 px
// a glyph, and "..." is drawn two advances and the last dot's ink wide.
TEST(LabelDotsPixels, TheReferenceSearchAgreesWithArithmetic) {
    real_display real;
    U8G2& display = real.display();
    const uint8_t* font = u8g2_font_6x10_tf;
    const int dots_width = measure(display, font, "...");
    ASSERT_GT(dots_width, 12);
    ASSERT_LT(dots_width, 18);
    // Whole glyphs that fit: 6 * n + dots_width <= kW.
    const size_t glyphs = static_cast<size_t>((kW - dots_width) / 6);
    EXPECT_EQ(expected_shortened(display, font, kLongText, kW),
              std::string(kLongText).substr(0, glyphs) + "...");
}

// Left, centre and right, at both fonts: the shortened text is drawn whole
// and aligned in the box, so its first glyph is at the box's left under left,
// and nothing of the text is lost off either side under centre and right.
TEST(LabelDotsPixels, OverflowDrawsTheShortenedTextAlignedForEveryAlignAndFont) {
    real_display real;
    for (const uint8_t* font : kFonts) {
        const int font_height = glyph_box_height(real.display(), font);
        ASSERT_GT(measure(real.display(), font, kLongText), kW) << "the text must overflow";
        const std::string shortened = expected_shortened(real.display(), font, kLongText, kW);
        ASSERT_GT(shortened.size(), std::strlen("...")) << "some glyphs must fit before the ellipsis";
        const int shortened_width = measure(real.display(), font, shortened);

        for (u8g2gl_align_t align : kAligns) {
            styled<u8g2gl_label> label;
            label.set_coords(kX, kY, kW, kH);
            label.set_font(font);
            label.set_align(align);
            label.set_long_mode(U8G2GL_LONG_DOTS);
            label.set_text(kLongText);

            const frame_t drawn = render_label(real, label);
            const frame_t reference = render_reference(real, font, shortened,
                                                       expected_x(align, kX, kW, shortened_width,
                                                                  bearing(real.display(), font, shortened)),
                                                       centred_top(kY, kH, font_height), {kX, kY, kW, kH});
            EXPECT_GT(lit_count(drawn), 0);
            EXPECT_EQ(drawn, reference) << "align " << static_cast<int>(align) << ", expected \"" << shortened << "\"";
        }
    }
}

// A two-byte glyph (é, U+00E9) at the cut point is kept whole when it and
// "..." fit, and left out whole when they do not: never half a glyph.
TEST(LabelDotsPixels, AMultiByteGlyphAtTheCutIsKeptWholeOrLeftOut) {
    real_display real;
    const uint8_t* font = u8g2_font_6x10_tf;
    const int font_height = glyph_box_height(real.display(), font);
    const std::string text = "Caf\xC3\xA9 au lait, s'il vous pla\xC3\xAEt";
    const int with_e = measure(real.display(), font, "Caf\xC3\xA9...");
    ASSERT_EQ(with_e, measure(real.display(), font, "Caf...") + 6) << "é must be one 6 px glyph";

    struct cut_case {
        int16_t w;
        const char* shortened;
    };
    const cut_case cases[] = {
        {static_cast<int16_t>(with_e), "Caf\xC3\xA9..."},
        {static_cast<int16_t>(with_e - 1), "Caf..."},
    };
    for (const cut_case& c : cases) {
        ASSERT_EQ(expected_shortened(real.display(), font, text, c.w), c.shortened);
        styled<u8g2gl_label> label;
        label.set_coords(kX, kY, c.w, kH);
        label.set_font(font);
        label.set_long_mode(U8G2GL_LONG_DOTS);
        label.set_text(text.c_str());

        const frame_t drawn = render_label(real, label);
        EXPECT_GT(lit_count(drawn), 0);
        EXPECT_EQ(drawn, render_reference(real, font, c.shortened, kX, centred_top(kY, kH, font_height),
                                          {kX, kY, c.w, kH}))
            << "width " << c.w;
    }
}

// A box narrower than "..." draws "..." from its left edge whatever the
// alignment, and the clip cuts it at the box's right edge.
TEST(LabelDotsPixels, ABoxNarrowerThanTheEllipsisDrawsItLeftAlignedAndClipped) {
    real_display real;
    for (const uint8_t* font : kFonts) {
        const int font_height = glyph_box_height(real.display(), font);
        const int16_t w = static_cast<int16_t>(measure(real.display(), font, "...") - 2);
        ASSERT_GT(w, 0);
        for (u8g2gl_align_t align : kAligns) {
            styled<u8g2gl_label> label;
            label.set_coords(kX, kY, w, kH);
            label.set_font(font);
            label.set_align(align);
            label.set_long_mode(U8G2GL_LONG_DOTS);
            label.set_text(kLongText);

            const frame_t drawn = render_label(real, label);
            EXPECT_GT(lit_count(drawn), 0);
            EXPECT_EQ(drawn, render_reference(real, font, "...", kX, centred_top(kY, kH, font_height), {kX, kY, w, kH}))
                << "align " << static_cast<int>(align);
        }
    }
}

// A bound text that changes from fitting to overflowing and back is re-measured
// each time: the whole text centred, then the shortened text centred, then the
// whole text again, with no stale ellipsis.
TEST(LabelDotsPixels, ABoundTextReMeasuresFromFittingToOverflowingAndBack) {
    real_display real;
    const uint8_t* font = u8g2_font_helvR08_tr;
    const int font_height = glyph_box_height(real.display(), font);
    const int top = centred_top(kY, kH, font_height);
    const u8g2gl_rect box = {kX, kY, kW, kH};

    u8g2gl_subject_string_n<48> message;
    message.set("Fits");
    styled<u8g2gl_label> label;
    label.set_coords(kX, kY, kW, kH);
    label.set_font(font);
    label.set_align(U8G2GL_ALIGN_CENTER);
    label.set_long_mode(U8G2GL_LONG_DOTS);
    ASSERT_TRUE(label.bind_text(&message));

    const auto whole = [&](const char* text) {
        return render_reference(real, font, text, expected_x(U8G2GL_ALIGN_CENTER, kX, kW, measure(real.display(), font, text),
                                                              bearing(real.display(), font, text)),
                                top, box);
    };

    EXPECT_EQ(render_label(real, label), whole("Fits"));

    message.set(kLongText);
    const std::string shortened = expected_shortened(real.display(), font, kLongText, kW);
    EXPECT_EQ(render_label(real, label), whole(shortened.c_str()));

    message.set("Fits again");
    EXPECT_EQ(render_label(real, label), whole("Fits again"));
}

// A buffer the label points at, rewritten in place, is drawn by its old
// measurement until refresh_text() says so; set_text() with the same pointer
// stays a no-op. After refresh_text() the long text is shortened, and after a
// second rewrite and refresh the short text is drawn whole again.
TEST(LabelDotsPixels, RefreshTextReMeasuresABufferRewrittenInPlace) {
    real_display real;
    const uint8_t* font = u8g2_font_helvR08_tr;
    const int font_height = glyph_box_height(real.display(), font);
    const int top = centred_top(kY, kH, font_height);
    const u8g2gl_rect box = {kX, kY, kW, kH};

    char buffer[48] = "Fits";
    styled<u8g2gl_label> label;
    label.set_coords(kX, kY, kW, kH);
    label.set_font(font);
    label.set_align(U8G2GL_ALIGN_CENTER);
    label.set_long_mode(U8G2GL_LONG_DOTS);
    label.set_text(buffer);

    const auto whole = [&](const char* text) {
        return render_reference(real, font, text, expected_x(U8G2GL_ALIGN_CENTER, kX, kW, measure(real.display(), font, text),
                                                              bearing(real.display(), font, text)),
                                top, box);
    };
    const std::string shortened = expected_shortened(real.display(), font, kLongText, kW);

    EXPECT_EQ(render_label(real, label), whole("Fits"));

    // --- Rewritten in place: the stale measurement draws no ellipsis ---
    std::strcpy(buffer, kLongText);
    const frame_t stale = render_label(real, label);
    EXPECT_NE(stale, whole(shortened.c_str()));
    label.set_text(buffer);  // the same pointer: a no-op, as documented
    EXPECT_EQ(render_label(real, label), stale);

    // --- refresh_text(): re-measured, so shortened ---
    label.refresh_text();
    EXPECT_EQ(render_label(real, label), whole(shortened.c_str()));

    // --- And back: the short text is whole again, with no stale ellipsis ---
    std::strcpy(buffer, "Fits again");
    label.refresh_text();
    EXPECT_EQ(render_label(real, label), whole("Fits again"));
}

// valign top with dots: the shortened text, aligned, with the glyph box's top
// at the label's top edge.
TEST(LabelDotsPixels, ValignTopPlacesTheShortenedTextAtTheTop) {
    real_display real;
    for (const uint8_t* font : kFonts) {
        const std::string shortened = expected_shortened(real.display(), font, kLongText, kW);
        const int shortened_width = measure(real.display(), font, shortened);
        styled<u8g2gl_label> label;
        label.set_coords(kX, kY, kW, kH);
        label.set_font(font);
        label.set_align(U8G2GL_ALIGN_RIGHT);
        label.set_valign(U8G2GL_VALIGN_TOP);
        label.set_long_mode(U8G2GL_LONG_DOTS);
        label.set_text(kLongText);

        const frame_t drawn = render_label(real, label);
        EXPECT_GT(lit_count(drawn), 0);
        EXPECT_EQ(drawn, render_reference(real, font, shortened, expected_x(U8G2GL_ALIGN_RIGHT, kX, kW, shortened_width, 0),
                                          kY, {kX, kY, kW, kH}));
    }
}
