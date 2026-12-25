/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_restyle.cpp
 *
 * Purpose: Proves in real U8G2 pixels that an element already drawn, then given
 *          another font, is drawn exactly as one that had that font from the
 *          start. A label measures its text once and keeps the answer, so one
 *          that missed the change centres, shortens and scrolls by the old
 *          font's widths.
 *
 * Description: Each class that draws text is drawn in a wide font, restyled to a
 *              narrow one, and compared with a new element in the narrow font;
 *              and back. The font arrives every way it can: an applied style, a
 *              variable style changed and applied again, a cleared style, a new
 *              look, and the focus style.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstring>

#include "core/u8g2gl_core.h"
#include "core/u8g2gl_tree.h"
#include "widgets/button/u8g2gl_button.h"
#include "widgets/clock/u8g2gl_clock.h"
#include "widgets/label/u8g2gl_label.h"
#include "widgets/label/u8g2gl_scroll_label.h"
#include "widgets/log/u8g2gl_log.h"
#include "styled.h"

namespace {

constexpr size_t kBufferBytes = 128 * 64 / 8;
using frame_t = std::array<uint8_t, kBufferBytes>;

const uint8_t* const kWide = u8g2_font_10x20_tr;
const uint8_t* const kNarrow = u8g2_font_4x6_tr;

// A real U8G2 C++ object over a full frame buffer with no hardware behind it.
class real_display {
public:
    real_display() {
        u8g2_t* u8g2 = display_.getU8g2();
        uint8_t tile_buf_height = 0;
        u8g2_SetupDisplay(u8g2, u8x8_d_ssd1306_128x64_noname, u8x8_cad_001, u8x8_byte_empty, u8x8_dummy_cb);
        uint8_t* buf = u8g2_m_16_8_f(&tile_buf_height);
        u8g2_SetupBuffer(u8g2, buf, tile_buf_height, u8g2_ll_hvline_vertical_top_lsb, U8G2_R0);
        u8g2_InitDisplay(u8g2);
    }

    // One element's frame, drawn through the wrapper a screen uses.
    frame_t draw(u8g2gl_obj& obj) {
        display_.clearBuffer();
        u8g2gl_obj* const objs[] = {&obj};
        const uint8_t parents[] = {U8G2GL_NO_PARENT};
        u8g2gl_render_object(display_, objs, parents, 0);
        frame_t out{};
        std::memcpy(out.data(), display_.getBufferPtr(), kBufferBytes);
        return out;
    }

private:
    U8G2 display_;
};

// A style of one font, centred: the alignment is what a stale width shows in.
u8g2gl_style in_font(const uint8_t* font) {
    u8g2gl_style style;
    style.set_font(font);
    style.set_align(U8G2GL_ALIGN_CENTER);
    return style;
}

// The elements under test, each configured the same way every time.
struct a_label : u8g2gl_label {
    a_label() { set_coords(4, 4, 100, 24); set_text("Boiler 21"); }
};
struct a_dots_label : u8g2gl_label {
    a_dots_label() { set_coords(4, 4, 60, 24); set_text("Boiler room"); set_long_mode(U8G2GL_LONG_DOTS); }
};
struct a_scroll_label : u8g2gl_scroll_label {
    a_scroll_label() { set_coords(4, 4, 60, 24); set_text("Boiler room"); set_long_mode(U8G2GL_LONG_SCROLL); }
};
struct a_button : u8g2gl_button {
    a_button() { set_coords(4, 4, 100, 24); set_text("Boiler 21"); }
};
struct a_clock : u8g2gl_clock {
    a_clock() { set_coords(4, 4, 100, 24); set_time(12 * 3600 + 34 * 60); }
};
struct a_log : u8g2gl_log {
    a_log() {
        set_coords(4, 4, 100, 48);
        attach_buffer(0, cells_, sizeof(cells_));
        print("one\ntwo");
    }
    uint8_t cells_[256] = {};
};

template <class T>
class Restyle : public ::testing::Test {};
using every_text_class = ::testing::Types<a_label, a_dots_label, a_scroll_label, a_button, a_clock, a_log>;
TYPED_TEST_SUITE(Restyle, every_text_class, );

// The frame of a new element that has had this font from the start.
template <class T>
frame_t fresh(real_display& real, const uint8_t* font) {
    const u8g2gl_style style = in_font(font);
    T element;
    element.apply_style(style);
    return real.draw(element);
}

TYPED_TEST(Restyle, AnotherFontAppliedAfterDrawingIsMeasuredAgain) {
    real_display real;
    const frame_t wide = fresh<TypeParam>(real, kWide);
    const frame_t narrow = fresh<TypeParam>(real, kNarrow);
    ASSERT_NE(wide, narrow);

    const u8g2gl_style in_wide = in_font(kWide);
    const u8g2gl_style in_narrow = in_font(kNarrow);
    TypeParam element;
    element.apply_style(in_wide);
    EXPECT_EQ(real.draw(element), wide);
    element.apply_style(in_narrow);
    EXPECT_EQ(real.draw(element), narrow);
    element.apply_style(in_wide);
    EXPECT_EQ(real.draw(element), wide);
}

TYPED_TEST(Restyle, AVariableStylesNewFontIsMeasuredAgain) {
    real_display real;
    u8g2gl_style mine = in_font(kWide);
    TypeParam element;
    element.apply_style(mine);
    EXPECT_EQ(real.draw(element), fresh<TypeParam>(real, kWide));
    mine.set_font(kNarrow);
    element.apply_style(mine);
    EXPECT_EQ(real.draw(element), fresh<TypeParam>(real, kNarrow));

    // Changed again and then cleared or replaced: what was measured is neither font.
    mine.set_font(kWide);
    const u8g2gl_style in_narrow = in_font(kNarrow);
    element.set_look(in_narrow);
    element.clear_style();
    EXPECT_EQ(real.draw(element), fresh<TypeParam>(real, kNarrow));
}

TYPED_TEST(Restyle, AClearedStyleAndANewLookAreMeasuredAgain) {
    real_display real;
    const frame_t wide = fresh<TypeParam>(real, kWide);
    const frame_t narrow = fresh<TypeParam>(real, kNarrow);
    const u8g2gl_style in_wide = in_font(kWide);
    const u8g2gl_style in_narrow = in_font(kNarrow);
    TypeParam element;
    element.set_look(in_narrow);
    element.apply_style(in_wide);
    EXPECT_EQ(real.draw(element), wide);
    element.clear_style();
    EXPECT_EQ(real.draw(element), narrow);
    element.set_look(in_wide);
    EXPECT_EQ(real.draw(element), wide);
}

TYPED_TEST(Restyle, AFocusStylesFontIsMeasuredAgainOnGainingAndLosingFocus) {
    real_display real;
    const frame_t wide = fresh<TypeParam>(real, kWide);
    const frame_t narrow = fresh<TypeParam>(real, kNarrow);
    const u8g2gl_style in_wide = in_font(kWide);
    const u8g2gl_style in_narrow = in_font(kNarrow);
    TypeParam element;
    element.set_look(in_narrow);
    EXPECT_EQ(real.draw(element), narrow);
    {
        const alone_in_focus focused(element, &in_wide);
        EXPECT_EQ(real.draw(element), wide);
    }
    EXPECT_EQ(real.draw(element), narrow);
}

}  // namespace
