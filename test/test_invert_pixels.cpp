/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_invert_pixels.cpp
 *
 * Purpose: Proves, on real U8G2 pixels, that every built-in the focus ring can
 *          stop on shows focus (§12.2) by the button's rule: inverted when the
 *          ring has focused it with a `focus_style` that sets `invert` (the
 *          usual `selected` style), and, for the button and the switch, when
 *          it is focused at all; never while disabled. Before runtime 0.28.1
 *          only the button honoured `invert`: a focused switch, label, glyph,
 *          bitmap, clock or progress bar drew exactly as an unfocused one.
 *
 * Description: Each frame holds one object, drawn as the framework draws it
 *              (u8g2gl_render_object: the state guard and the object's clip).
 *              For an element drawn in one colour over an empty, square box,
 *              the inverted look is checked to be the normal look with every
 *              pixel of the box swapped and nothing outside it touched. The
 *              switch, whose track is a pill, is checked for what its inverted
 *              look promises instead: a filled track, the handle cut out of it
 *              on the side its state puts it, and the corners outside the pill
 *              left dark.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstring>

#include "core/u8g2gl_core.h"
#include "core/u8g2gl_types.h"
#include "style/u8g2gl_style.h"
#include "widgets/button/u8g2gl_button.h"
#include "widgets/clock/u8g2gl_clock.h"
#include "widgets/glyph/u8g2gl_glyph.h"
#include "widgets/label/u8g2gl_label.h"
#include "widgets/progress_bar/u8g2gl_progress_bar.h"
#include "widgets/switch/u8g2gl_switch.h"
#include "widgets/xbm/u8g2gl_xbm.h"

namespace {

constexpr int kDisplayWidth = 128;
constexpr int kDisplayHeight = 64;
constexpr size_t kBufferBytes = kDisplayWidth * kDisplayHeight / 8;

using frame_t = std::array<uint8_t, kBufferBytes>;

// The box every element is drawn in, away from the display's edges so a
// stray pixel outside it would show.
constexpr int16_t kX = 10;
constexpr int16_t kY = 8;
constexpr int16_t kW = 40;
constexpr int16_t kH = 16;

// An 8x8 checkerboard XBM, for the bitmap.
const uint8_t kChecker[8] = {0x55, 0xAA, 0x55, 0xAA, 0x55, 0xAA, 0x55, 0xAA};

// A real U8G2 C++ object over a full frame buffer, with no hardware behind it,
// as test_glyph_pixels.cpp builds it.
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
// Whether (x, y) is set in a snapshot, in the buffer's layout
// (u8g2_ll_hvline_vertical_top_lsb: a byte is a column of 8 rows).
bool pixel(const frame_t& f, int x, int y) {
    return ((f[static_cast<size_t>((y / 8) * kDisplayWidth + x)] >> (y % 8)) & 1) != 0;
}

// lit_count
// How many pixels of a snapshot are set: a guard against comparing two blanks.
int lit_count(const frame_t& f) {
    int n = 0;
    for (uint8_t byte : f) {
        for (int bit = 0; bit < 8; ++bit) {
            n += (byte >> bit) & 1;
        }
    }
    return n;
}

// render
// One frame holding only `obj`, drawn as the framework draws it.
frame_t render(real_display& real, u8g2gl_obj& obj) {
    real.display().clearBuffer();
    u8g2gl_obj* const objs[] = {&obj};
    const uint8_t parents[] = {U8G2GL_NO_PARENT};
    u8g2gl_render_object(real.display(), objs, parents, 0);
    return real.snapshot();
}

// expect_box_swapped
// Asserts that `inverted` is `normal` with every pixel of the box swapped and
// every pixel outside it unchanged: what `invert` promises for a square box.
void expect_box_swapped(const frame_t& normal, const frame_t& inverted) {
    int mismatches = 0;
    for (int y = 0; y < kDisplayHeight; ++y) {
        for (int x = 0; x < kDisplayWidth; ++x) {
            const bool inside = x >= kX && x < kX + kW && y >= kY && y < kY + kH;
            const bool expected = inside ? !pixel(normal, x, y) : pixel(normal, x, y);
            if (pixel(inverted, x, y) != expected) {
                ++mismatches;
            }
        }
    }
    EXPECT_EQ(mismatches, 0);
}

// selected_style
// The usual focus style: `<style name="selected" invert="true" />`.
u8g2gl_style selected_style() {
    u8g2gl_style style;
    style.set_invert(true);
    return style;
}

// check_focus_inverts
// The three claims for one element whose content draws over a square box:
// focused with the selected style, its box is inverted exactly; focused and
// disabled, it draws as unfocused; focus lost, it draws as it did before.
//   obj — the element, set up and unfocused
template <typename T>
void check_focus_inverts(T& obj) {
    real_display real;
    const u8g2gl_style selected = selected_style();

    // --- Step 1: Unfocused, the normal look ---
    const frame_t normal = render(real, obj);
    ASSERT_GT(lit_count(normal), 0);

    // --- Step 2: Focused with `selected`, the box inverted ---
    obj.set_focused(true, &selected);
    const frame_t focused = render(real, obj);
    EXPECT_NE(focused, normal);
    expect_box_swapped(normal, focused);

    // --- Step 3: Disabled while focused, no highlight ---
    obj.set_disabled(true);
    EXPECT_EQ(render(real, obj), normal);
    obj.set_disabled(false);

    // --- Step 4: Focus lost, the normal look again ---
    obj.set_focused(false, &selected);
    EXPECT_EQ(render(real, obj), normal);
}

// make_switch
// A switch in the box, in the given state.
void make_switch(u8g2gl_switch& sw, bool on) {
    sw.set_coords(kX, kY, kW, kH);
    sw.set_value(on);
}

}  // namespace

// --- The switch: focus alone inverts it, as it does the button ---

// The bug WO5b fixes: a focused switch drew exactly as an unfocused one.
TEST(SwitchFocus, FocusedDiffersFromUnfocused) {
    real_display real;
    for (bool on : {false, true}) {
        u8g2gl_switch sw;
        make_switch(sw, on);
        const frame_t normal = render(real, sw);
        sw.set_focused(true, nullptr);
        EXPECT_NE(render(real, sw), normal) << "on=" << on;
    }
}

// The usual focus style inverts it too, and so does `invert` set directly.
TEST(SwitchFocus, SelectedStyleAndInvertBothInvert) {
    real_display real;
    const u8g2gl_style selected = selected_style();

    u8g2gl_switch by_ring;
    make_switch(by_ring, true);
    by_ring.set_focused(true, &selected);
    const frame_t ring_frame = render(real, by_ring);

    u8g2gl_switch by_style;
    make_switch(by_style, true);
    by_style.set_invert(true);
    const frame_t style_frame = render(real, by_style);

    u8g2gl_switch plain;
    make_switch(plain, true);
    const frame_t normal = render(real, plain);

    EXPECT_NE(ring_frame, normal);
    EXPECT_EQ(ring_frame, style_frame);
}

// Disabled, neither focus nor `invert` highlights it.
TEST(SwitchFocus, DisabledAndFocusedDrawsUnfocused) {
    real_display real;
    u8g2gl_switch sw;
    make_switch(sw, true);
    const frame_t normal = render(real, sw);

    sw.set_focused(true, nullptr);
    sw.set_invert(true);
    sw.set_disabled(true);
    EXPECT_EQ(render(real, sw), normal);
}

// Losing focus restores the normal look.
TEST(SwitchFocus, FocusLostRestoresNormalLook) {
    real_display real;
    u8g2gl_switch sw;
    make_switch(sw, false);
    const frame_t normal = render(real, sw);
    sw.set_focused(true, nullptr);
    (void)render(real, sw);
    sw.set_focused(false, nullptr);
    EXPECT_EQ(render(real, sw), normal);
}

// The inverted look keeps the state readable: a filled pill with the handle
// cut out on the side its state puts it, and the corners outside the pill dark.
TEST(SwitchFocus, InvertedShowsTrackHandleAndState) {
    real_display real;
    // Rows and columns well inside the handle and the track, either side.
    const int mid_y = kY + kH / 2;
    const int left_x = kX + kW / 4;
    const int right_x = kX + (3 * kW) / 4;

    frame_t frames[2];
    for (bool on : {false, true}) {
        u8g2gl_switch sw;
        make_switch(sw, on);
        sw.set_focused(true, nullptr);
        frames[on ? 1 : 0] = render(real, sw);
        const frame_t& f = frames[on ? 1 : 0];

        // The handle's side is cleared, the other side of the track is lit.
        const int handle_x = on ? right_x : left_x;
        const int track_x = on ? left_x : right_x;
        EXPECT_FALSE(pixel(f, handle_x, mid_y)) << "on=" << on;
        EXPECT_TRUE(pixel(f, track_x, mid_y)) << "on=" << on;

        // The track's straight top and bottom edges are lit, the pill's
        // corners (outside its radius) are not, and nothing outside the box.
        EXPECT_TRUE(pixel(f, kX + kW / 2, kY));
        EXPECT_TRUE(pixel(f, kX + kW / 2, kY + kH - 1));
        EXPECT_FALSE(pixel(f, kX, kY));
        EXPECT_FALSE(pixel(f, kX + kW - 1, kY + kH - 1));
        EXPECT_FALSE(pixel(f, kX - 1, mid_y));
        EXPECT_FALSE(pixel(f, kX + kW, mid_y));
    }
    // On and off still differ when focused.
    EXPECT_NE(frames[0], frames[1]);
}

// --- The button: the rule the others follow, unchanged ---

TEST(ButtonFocus, FocusedInvertsAndDisabledDoesNot) {
    real_display real;
    u8g2gl_button btn;
    btn.set_coords(kX, kY, kW, kH);
    btn.set_font(u8g2_font_6x10_tf);
    btn.set_text("OK");
    const frame_t normal = render(real, btn);

    btn.set_focused(true, nullptr);
    EXPECT_NE(render(real, btn), normal);

    btn.set_disabled(true);
    EXPECT_EQ(render(real, btn), normal);
}

// --- The other built-ins: `invert` from the focus style inverts their box ---

TEST(LabelFocus, SelectedStyleInvertsBox) {
    u8g2gl_label label;
    label.set_coords(kX, kY, kW, kH);
    label.set_font(u8g2_font_6x10_tf);
    label.set_text("Wi-Fi");
    check_focus_inverts(label);
}

// An empty row in a menu still shows the highlight.
TEST(LabelFocus, EmptyTextStillShowsHighlight) {
    real_display real;
    const u8g2gl_style selected = selected_style();
    u8g2gl_label label;
    label.set_coords(kX, kY, kW, kH);
    label.set_font(u8g2_font_6x10_tf);
    label.set_text("");
    const frame_t normal = render(real, label);
    EXPECT_EQ(lit_count(normal), 0);
    label.set_focused(true, &selected);
    EXPECT_EQ(lit_count(render(real, label)), kW * kH);
}

TEST(GlyphFocus, SelectedStyleInvertsBox) {
    u8g2gl_glyph glyph;
    glyph.set_coords(kX, kY, kW, kH);
    glyph.set_font(u8g2_font_6x10_tf);
    glyph.set_glyph('A');
    check_focus_inverts(glyph);
}

TEST(XbmFocus, SelectedStyleInvertsBox) {
    u8g2gl_xbm xbm;
    // The bitmap's own size is its box here, so the box is 8x8 at the origin
    // of kX, kY; check the claims directly rather than against the 40x16 box.
    xbm.set_coords(kX, kY, 8, 8);
    xbm.set_src(kChecker);

    real_display real;
    const u8g2gl_style selected = selected_style();
    const frame_t normal = render(real, xbm);
    ASSERT_GT(lit_count(normal), 0);

    xbm.set_focused(true, &selected);
    const frame_t focused = render(real, xbm);
    for (int y = 0; y < kDisplayHeight; ++y) {
        for (int x = 0; x < kDisplayWidth; ++x) {
            const bool inside = x >= kX && x < kX + 8 && y >= kY && y < kY + 8;
            ASSERT_EQ(pixel(focused, x, y), inside ? !pixel(normal, x, y) : pixel(normal, x, y))
                << x << "," << y;
        }
    }

    xbm.set_disabled(true);
    EXPECT_EQ(render(real, xbm), normal);
}

TEST(ProgressBarFocus, SelectedStyleInvertsBox) {
    u8g2gl_progress_bar bar;
    bar.set_coords(kX, kY, kW, kH);
    bar.set_value(50);
    check_focus_inverts(bar);
}

TEST(ClockFocus, SelectedStyleInvertsBox) {
    u8g2gl_clock clock;
    clock.set_coords(kX, kY, kW, kH);
    clock.set_font(u8g2_font_6x10_tf);
    clock.set_time(12 * 3600 + 34 * 60);
    check_focus_inverts(clock);
}

// Only the button and the switch invert on focus alone: a label focused with
// no focus style keeps its look, as the reference says ("any element shows its
// focus_style").
TEST(LabelFocus, FocusWithoutStyleKeepsLook) {
    real_display real;
    u8g2gl_label label;
    label.set_coords(kX, kY, kW, kH);
    label.set_font(u8g2_font_6x10_tf);
    label.set_text("Wi-Fi");
    const frame_t normal = render(real, label);
    label.set_focused(true, nullptr);
    EXPECT_EQ(render(real, label), normal);
}
