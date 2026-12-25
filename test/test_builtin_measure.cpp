/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_builtin_measure.cpp
 *
 * Purpose: Proves in real U8G2 pixels that the button, the progress bar's
 *          percentage and the clock measure text as the label does
 *          (test_label_advance.cpp): centred text centres its lit span, so a
 *          first glyph's left bearing does not push the ink right, and
 *          right-aligned text ends on the last column it may use. Before
 *          runtime 0.26.0 all three measured with getUTF8Width(), which counts
 *          a first glyph's left bearing twice.
 *
 * Description: u8g2_font_luRS08_tr for the button and the bar: its "1" has a
 *              2 px left bearing and trailing space. u8g2_font_luRS10_tr for
 *              the clock: its "0" has a 1 px left bearing and a column of
 *              trailing space, so the "00" its columns are made from is drawn
 *              narrower than getUTF8Width() says. Each case renders the widget
 *              through u8g2gl_render_object() and reads lit columns, or compares
 *              the frame with one U8G2 draws by hand, its positions found from
 *              pixels, so the expectation is independent of the widget.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstring>

#include "widgets/button/u8g2gl_button.h"
#include "widgets/clock/u8g2gl_clock.h"
#include "core/u8g2gl_core.h"
#include "widgets/progress_bar/u8g2gl_progress_bar.h"
#include "core/u8g2gl_tree.h"
#include "styled.h"

namespace {

constexpr int kDisplayWidth = 128;
constexpr int kDisplayHeight = 64;
constexpr size_t kBufferBytes = kDisplayWidth * kDisplayHeight / 8;

using frame_t = std::array<uint8_t, kBufferBytes>;

// "1" has a 2 px left bearing, as in test_label_advance.cpp.
const uint8_t* const kTextFont = u8g2_font_luRS08_tr;

// "0" has a 1 px left bearing and its ink ends a column short of its advance.
const uint8_t* const kClockFont = u8g2_font_luRS10_tr;

// A real U8G2 C++ object over a full frame buffer, with no hardware behind
// it, set up as test_label_advance.cpp sets it up.
class real_display {
public:
    real_display() {
        u8g2_t* u8g2 = display_.getU8g2();
        uint8_t tile_buf_height = 0;
        u8g2_SetupDisplay(u8g2, u8x8_d_ssd1306_128x64_noname, u8x8_cad_001, u8x8_byte_empty, u8x8_dummy_cb);
        uint8_t* buf = u8g2_m_16_8_f(&tile_buf_height);
        u8g2_SetupBuffer(u8g2, buf, tile_buf_height, u8g2_ll_hvline_vertical_top_lsb, U8G2_R0);
        u8g2_InitDisplay(u8g2);
        display_.clearBuffer();
    }

    U8G2& display() { return display_; }

    // u8g2_m_16_8_f() returns one static buffer, so each frame is copied out.
    frame_t snapshot() {
        frame_t out{};
        std::memcpy(out.data(), display_.getBufferPtr(), kBufferBytes);
        return out;
    }

private:
    U8G2 display_;
};

// lit
// Whether a snapshot's pixel (x, y) is lit.
bool lit(const frame_t& f, int x, int y) {
    return ((f[(y / 8) * kDisplayWidth + x] >> (y % 8)) & 1) != 0;
}

// column_lit
// Whether any pixel of column x is lit in rows [y0, y1).
bool column_lit(const frame_t& f, int x, int y0, int y1) {
    for (int y = y0; y < y1; ++y) {
        if (lit(f, x, y)) {
            return true;
        }
    }
    return false;
}

// first_lit_column
// The leftmost lit column in the window [x0, x1) × [y0, y1), or -1.
int first_lit_column(const frame_t& f, int x0, int x1, int y0, int y1) {
    for (int x = x0; x < x1; ++x) {
        if (column_lit(f, x, y0, y1)) {
            return x;
        }
    }
    return -1;
}

// last_lit_column
// The rightmost lit column in the window [x0, x1) × [y0, y1), or -1.
int last_lit_column(const frame_t& f, int x0, int x1, int y0, int y1) {
    for (int x = x1 - 1; x >= x0; --x) {
        if (column_lit(f, x, y0, y1)) {
            return x;
        }
    }
    return -1;
}

// ink_span
// Where a text's ink starts and ends, from its origin, in `font`: drawn
// unclipped from x = 8 into a cleared buffer, which is cleared again after.
// `end` is the last lit column plus one, so it is the text's drawn width.
struct span {
    int start;
    int end;
};
span ink_span(real_display& real, const uint8_t* font, const char* text) {
    constexpr int kOrigin = 8;
    U8G2& display = real.display();
    display.clearBuffer();
    display.setFont(font);
    display.setFontPosTop();
    display.setMaxClipWindow();
    display.drawUTF8(kOrigin, 0, text);
    const frame_t f = real.snapshot();
    display.clearBuffer();
    return {first_lit_column(f, 0, kDisplayWidth, 0, kDisplayHeight) - kOrigin,
            last_lit_column(f, 0, kDisplayWidth, 0, kDisplayHeight) + 1 - kOrigin};
}

// render_alone
// One frame holding only `obj`, drawn as the framework draws it.
frame_t render_alone(real_display& real, u8g2gl_obj& obj) {
    real.display().clearBuffer();
    u8g2gl_obj* const objs[] = {&obj};
    const uint8_t parents[] = {U8G2GL_NO_PARENT};
    u8g2gl_render_object(real.display(), objs, parents, 0);
    return real.snapshot();
}

// expect_centred
// The ink in columns [x0, x1) of rows [y0, y1) has a right margin equal to
// its left margin or one more: the lit span centred, an odd column right.
void expect_centred(const frame_t& f, int x0, int x1, int y0, int y1, const char* what) {
    const int first = first_lit_column(f, x0, x1, y0, y1);
    const int last = last_lit_column(f, x0, x1, y0, y1);
    ASSERT_GE(first, 0) << what << ": nothing drawn";
    const int left = first - x0;
    const int right = (x1 - 1) - last;
    EXPECT_TRUE(right == left || right == left + 1) << what << ": left margin " << left << ", right " << right;
}

// clock_text_width
// getUTF8Width() of `text` in `font`: the clock's columns are measured by it.
int clock_text_width(U8G2& display, const uint8_t* font, const char* text) {
    display.setFont(font);
    return static_cast<int>(display.getUTF8Width(text));
}

// clock_reference
// An HH:MM clock drawn by hand from `start`, its columns placed as the clock
// places them (each field right-aligned in a "00"-wide column, a colon between
// with a pixel either side), its top at `top`.
frame_t clock_reference(real_display& real, int start, int top, const char* hours, const char* minutes) {
    U8G2& display = real.display();
    const int column_w = clock_text_width(display, kClockFont, "00");
    const int colon_w = clock_text_width(display, kClockFont, ":");
    const int hour_w = clock_text_width(display, kClockFont, hours);
    const int minute_w = clock_text_width(display, kClockFont, minutes);
    display.clearBuffer();
    display.setFont(kClockFont);
    display.setFontPosTop();
    display.setFontRefHeightAll();
    display.setDrawColor(1);
    display.setFontMode(0);
    display.setMaxClipWindow();
    const auto at = [](int x) { return static_cast<u8g2_uint_t>(x); };
    // U8G2's top position puts the glyph box's first row one below its y.
    const int y = top - 1;
    display.drawUTF8(at(start + column_w - hour_w), at(y), hours);
    display.drawUTF8(at(start + column_w + 1), at(y), ":");
    display.drawUTF8(at(start + column_w + 1 + colon_w + 1 + column_w - minute_w), at(y), minutes);
    return real.snapshot();
}

// clock_top
// The row the clock puts its glyph box's top at: centred in `h` under the
// reference height the framework establishes.
int clock_top(U8G2& display, int y, int h) {
    display.setFont(kClockFont);
    display.setFontRefHeightAll();
    const int font_height = static_cast<int>(display.getAscent()) - static_cast<int>(display.getDescent());
    return y + (h > font_height ? (h - font_height) / 2 : 0);
}

// a_clock
// An HH:MM clock in kClockFont at (x, y), w × h, aligned `align`, at hh:mm.
void a_clock(styled<u8g2gl_clock>& clock, int16_t x, int16_t y, int16_t w, int16_t h, u8g2gl_align_t align, uint32_t hh,
             uint32_t mm) {
    clock.set_coords(x, y, w, h);
    clock.set_font(kClockFont);
    clock.set_align(align);
    clock.set_time(hh * 3600 + mm * 60);
}

}  // namespace

// The fonts have the bearings the cases need, or the cases prove nothing.
TEST(BuiltinMeasurePixels, TheFontsHaveTheBearingsTheCasesNeed) {
    real_display real;
    EXPECT_EQ(ink_span(real, kTextFont, "1").start, 2) << "luRS08 '1' must have a left bearing";
    EXPECT_EQ(ink_span(real, kClockFont, "0").start, 1) << "luRS10 '0' must have a left bearing";
    const span zeros = ink_span(real, kClockFont, "00");
    EXPECT_LT(zeros.end, clock_text_width(real.display(), kClockFont, "00"))
        << "getUTF8Width(\"00\") must be wider than \"00\" is drawn";
}

// A centred button text whose first glyph has a left bearing: its lit pixels
// sit centred in the button, in boxes of both parities. getUTF8Width() is the
// drawn width plus that bearing, so centring by it agreed until the box was
// narrower than it but not than the ink ("11" in 12 px, "1 min" in 30 px):
// then (w - width) / 2 truncated towards zero and the ink sat a pixel right.
TEST(BuiltinMeasurePixels, ACentredButtonCentresItsLitSpan) {
    for (int16_t w : {int16_t{12}, int16_t{30}, int16_t{31}}) {
        for (const char* text : {"1", "11", "1 min"}) {
            real_display real;
            if (ink_span(real, kTextFont, text).end > w) {
                continue;
            }
            styled<u8g2gl_button> button;
            button.set_coords(10, 4, w, 16);
            button.set_border_width(0);
            button.set_font(kTextFont);
            button.set_text(text);
            const frame_t f = render_alone(real, button);
            expect_centred(f, 10, 10 + w, 4, 20, text);
        }
    }
}

// A right-aligned button text ends on the last column inside the border and
// padding, whatever trailing space its last glyph has.
TEST(BuiltinMeasurePixels, ARightAlignedButtonTextEndsOnTheLastColumnInsideBorderAndPadding) {
    constexpr int16_t kX = 10;
    constexpr int16_t kY = 4;
    constexpr int16_t kW = 60;
    constexpr int16_t kH = 20;
    constexpr int kBorder = 2;
    constexpr int kPadding = 3;
    for (const char* text : {"1", "1 min", "min"}) {
        real_display real;
        styled<u8g2gl_button> button;
        button.set_coords(kX, kY, kW, kH);
        button.set_border_width(kBorder);
        button.set_padding(kPadding);
        button.set_align(U8G2GL_ALIGN_RIGHT);
        button.set_font(kTextFont);
        button.set_text(text);
        const frame_t f = render_alone(real, button);
        // Inside the border: its columns are lit on every row.
        const int last = last_lit_column(f, kX + kBorder, kX + kW - kBorder, kY + kBorder, kY + kH - kBorder);
        EXPECT_EQ(last, kX + kW - kBorder - kPadding - 1) << text;
    }
}

// A progress bar's percentage whose first glyph has a left bearing ("1%"):
// its lit pixels sit centred in the bar, in boxes of both parities and in one
// (15 px) narrower than getUTF8Width("1%") but not than its ink, where the old
// centring put the ink a pixel right. Unframed at 1 %, so the fill is empty
// and the text is all that is drawn.
TEST(BuiltinMeasurePixels, AProgressPercentageCentresItsLitSpan) {
    for (int16_t w : {int16_t{15}, int16_t{30}, int16_t{31}}) {
        real_display real;
        styled<u8g2gl_progress_bar> bar;
        bar.set_coords(10, 4, w, 14);
        bar.set_frame(false);
        bar.set_animate_duration_ms(0);
        bar.set_font(kTextFont);
        bar.set_show_percent_text(true);
        bar.set_value(1);
        ASSERT_EQ(bar.get_value(), 1);
        const frame_t f = render_alone(real, bar);
        expect_centred(f, 10, 10 + w, 4, 18, "1%");
    }
}

// A right-aligned clock's ink ends on its box's last column, as a
// right-aligned label's does: the group is measured by what "00" draws, not by
// getUTF8Width(), in HH:MM and in HH:MM:SS.
TEST(BuiltinMeasurePixels, ARightAlignedClockEndsOnItsBoxsLastColumn) {
    constexpr int16_t kX = 10;
    constexpr int16_t kW = 100;
    for (u8g2gl_clock_format_t format : {U8G2GL_CLOCK_HH_MM, U8G2GL_CLOCK_HH_MM_SS}) {
        for (uint32_t hh : {0u, 10u}) {
            real_display real;
            styled<u8g2gl_clock> clock;
            a_clock(clock, kX, 4, kW, 20, U8G2GL_ALIGN_RIGHT, hh, 0);
            clock.set_format(format);
            const frame_t f = render_alone(real, clock);
            EXPECT_EQ(last_lit_column(f, 0, kDisplayWidth, 0, kDisplayHeight), kX + kW - 1)
                << "format " << static_cast<int>(format) << ", " << hh << ":00";
        }
    }
}

// A centred clock showing its template time, 00:00, has its lit span
// centred, as a centred label's is, in boxes of both parities and in one a
// pixel narrower than the columns' getUTF8Width() footprint, where the old
// centring left no right margin.
TEST(BuiltinMeasurePixels, ACentredClockCentresItsLitSpan) {
    real_display probe;
    U8G2& display = probe.display();
    const int footprint = 2 * clock_text_width(display, kClockFont, "00") + clock_text_width(display, kClockFont, ":") + 2;
    for (int16_t w : {int16_t{80}, int16_t{81}, static_cast<int16_t>(footprint - 1)}) {
        real_display real;
        styled<u8g2gl_clock> clock;
        a_clock(clock, 10, 4, w, 20, U8G2GL_ALIGN_CENTER, 0, 0);
        const frame_t f = render_alone(real, clock);
        expect_centred(f, 10, 10 + w, 0, kDisplayHeight, "00:00");
    }
}

// The clock's digit columns do not move as the time changes: aligned right or
// centre, 10:00 and 11:11 draw exactly as by hand from the corner 00:00's ink
// puts the group at, though their own ink differs ("1" is narrower than "0").
TEST(BuiltinMeasurePixels, TheClocksDigitColumnsDoNotMoveBetweenTimes) {
    constexpr int16_t kX = 10;
    constexpr int16_t kY = 4;
    constexpr int16_t kW = 81;
    constexpr int16_t kH = 20;
    for (u8g2gl_align_t align : {U8G2GL_ALIGN_RIGHT, U8G2GL_ALIGN_CENTER}) {
        real_display real;
        const int top = clock_top(real.display(), kY, kH);

        // --- Where the group starts: 00:00's first lit column, less "00"'s bearing ---
        styled<u8g2gl_clock> zero;
        a_clock(zero, kX, kY, kW, kH, align, 0, 0);
        const frame_t zero_frame = render_alone(real, zero);
        const int start = first_lit_column(zero_frame, 0, kDisplayWidth, 0, kDisplayHeight) -
                          ink_span(real, kClockFont, "00").start;
        EXPECT_EQ(zero_frame, clock_reference(real, start, top, "00", "00"));
        if (align == U8G2GL_ALIGN_RIGHT) {
            // The minutes column ends where "00" is drawn to: the box's last column.
            U8G2& display = real.display();
            const int minutes_at = clock_text_width(display, kClockFont, "00") + 1 +
                                   clock_text_width(display, kClockFont, ":") + 1;
            EXPECT_EQ(start, kX + kW - minutes_at - ink_span(real, kClockFont, "00").end);
        }

        // --- Other times draw from the same corner ---
        const struct {
            uint32_t hh;
            uint32_t mm;
            const char* hours;
            const char* minutes;
        } times[] = {{10, 0, "10", "00"}, {11, 11, "11", "11"}};
        for (const auto& t : times) {
            styled<u8g2gl_clock> clock;
            a_clock(clock, kX, kY, kW, kH, align, t.hh, t.mm);
            EXPECT_EQ(render_alone(real, clock), clock_reference(real, start, top, t.hours, t.minutes))
                << "align " << static_cast<int>(align) << ", " << t.hours << ":" << t.minutes;
        }
    }
}
