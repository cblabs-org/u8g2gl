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
 * Purpose: Proves, on real U8G2 pixels, the one focus rule every built-in
 *          follows (§12.2, runtime 0.28.3): focused with no `focus_style`, it
 *          draws inverted; focused with a `focus_style` that sets `invert`, it
 *          draws inverted; focused with a `focus_style` that does not (only a
 *          `border`), it draws that style alone, not inverted; disabled, never
 *          inverted; unfocused, its normal look. Before runtime 0.28.3 only
 *          the button and the switch inverted on focus alone, and they also
 *          inverted under a focus style without `invert`.
 *
 * Description: Each frame holds one object, drawn as the framework draws it
 *              (u8g2gl_render_object: the state guard and the object's clip).
 *              The five claims are checked for the label, glyph, bitmap,
 *              clock, progress bar, button and switch by one routine
 *              (check_focus_rule). The inverted look is the element drawn
 *              with `invert` set and no focus; for an element drawn in one
 *              colour over an empty, square box it is also checked to be the
 *              normal look with every pixel of the box swapped and nothing
 *              outside it touched. The switch, whose track is a pill, is
 *              checked separately for what its inverted look promises: a
 *              filled track, the handle cut out of it on the side its state
 *              puts it, and the corners outside the pill left dark.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstring>

#include "core/u8g2gl_core.h"
#include "core/u8g2gl_types.h"
#include "style/u8g2gl_style.h"
#include "widgets/button/u8g2gl_button.h"
#include "widgets/checkbox/u8g2gl_checkbox.h"
#include "widgets/clock/u8g2gl_clock.h"
#include "widgets/glyph/u8g2gl_glyph.h"
#include "widgets/label/u8g2gl_label.h"
#include "widgets/progress_bar/u8g2gl_progress_bar.h"
#include "widgets/switch/u8g2gl_switch.h"
#include "widgets/xbm/u8g2gl_xbm.h"
#include "styled.h"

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

// box_t
// Where an element is drawn, for the claims about its box.
struct box_t {
    int16_t x, y, w, h;
};

constexpr box_t kBox = {kX, kY, kW, kH};

// expect_box_swapped
// Asserts that `inverted` is `normal` with every pixel of `box` swapped and
// every pixel outside it unchanged: what `invert` promises for a square box.
void expect_box_swapped(const frame_t& normal, const frame_t& inverted, box_t box) {
    int mismatches = 0;
    for (int y = 0; y < kDisplayHeight; ++y) {
        for (int x = 0; x < kDisplayWidth; ++x) {
            const bool inside = x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
            const bool expected = inside ? !pixel(normal, x, y) : pixel(normal, x, y);
            if (pixel(inverted, x, y) != expected) {
                ++mismatches;
            }
        }
    }
    EXPECT_EQ(mismatches, 0);
}

// expect_framed_not_inverted
// Asserts that `framed` is `normal` everywhere but the box's one-pixel edge,
// and that the middle of the box's top and bottom edges is lit: a `border`
// frame drawn, the content not inverted. The corners are not checked, so a
// rounded track (the switch) passes too.
void expect_framed_not_inverted(const frame_t& normal, const frame_t& framed, box_t box) {
    int mismatches = 0;
    for (int y = 0; y < kDisplayHeight; ++y) {
        for (int x = 0; x < kDisplayWidth; ++x) {
            const bool on_edge = (x == box.x || x == box.x + box.w - 1 || y == box.y ||
                                  y == box.y + box.h - 1) &&
                                 x >= box.x && x < box.x + box.w && y >= box.y &&
                                 y < box.y + box.h;
            if (!on_edge && pixel(framed, x, y) != pixel(normal, x, y)) {
                ++mismatches;
            }
        }
    }
    EXPECT_EQ(mismatches, 0);
    EXPECT_TRUE(pixel(framed, box.x + box.w / 2, box.y));
    EXPECT_TRUE(pixel(framed, box.x + box.w / 2, box.y + box.h - 1));
}

// selected_style
// The usual focus style: `<style name="selected" invert="true" />`.
u8g2gl_style selected_style() {
    u8g2gl_style style;
    style.set_invert(true);
    return style;
}

// framed_style
// A focus style that cues focus without inverting: `<style border="1" />`.
u8g2gl_style framed_style() {
    u8g2gl_style style;
    style.set_border(1);
    return style;
}

// check_focus_rule
// The five claims of the focus rule (§12.2) for one element: focused with no
// focus style, inverted; with a `border`-only focus style, framed and not
// inverted; with an `invert` focus style, inverted; focused and disabled,
// never inverted; unfocused (and after losing focus), the normal look.
//   setup      — configures a fresh element: coordinates, content
//   box        — where setup puts it
//   square_box — whether its inverted look is its box swapped pixel for pixel
template <typename T>
void check_focus_rule(void (*setup)(T&), box_t box, bool square_box) {
    real_display real;
    const u8g2gl_style selected = selected_style();
    const u8g2gl_style framed = framed_style();

    // --- Step 1: The normal look, and the inverted look by `invert` alone ---
    T obj;
    setup(obj);
    const frame_t normal = render(real, obj);
    ASSERT_GT(lit_count(normal), 0);
    T by_invert;
    setup(by_invert);
    by_invert.set_invert(true);
    const frame_t inverted = render(real, by_invert);
    ASSERT_NE(inverted, normal);
    if (square_box) {
        expect_box_swapped(normal, inverted, box);
    }

    // --- Step 2: Focused with no focus style, inverted ---
    {
        const alone_in_focus focused(obj, nullptr);
        EXPECT_EQ(render(real, obj), inverted) << "focused, no focus style";

        // --- Step 3: Focused and disabled, the normal look ---
        obj.set_disabled(true);
        EXPECT_EQ(render(real, obj), normal) << "focused and disabled";
        obj.set_disabled(false);
    }
    EXPECT_EQ(render(real, obj), normal) << "focus lost, no focus style";

    // --- Step 4: Focused with a `border`-only focus style, framed, not inverted ---
    {
        const alone_in_focus focused(obj, &framed);
        const frame_t framed_frame = render(real, obj);
        EXPECT_NE(framed_frame, inverted) << "focused, border-only focus style";
        expect_framed_not_inverted(normal, framed_frame, box);
    }
    EXPECT_EQ(render(real, obj), normal) << "focus lost, border-only focus style";

    // --- Step 5: Focused with an `invert` focus style, inverted ---
    {
        const alone_in_focus focused(obj, &selected);
        EXPECT_EQ(render(real, obj), inverted) << "focused, invert focus style";
        obj.set_disabled(true);
        EXPECT_EQ(render(real, obj), normal) << "focused with invert style, disabled";
        obj.set_disabled(false);
    }
    EXPECT_EQ(render(real, obj), normal) << "focus lost, invert focus style";
}

void setup_label(styled<u8g2gl_label>& label) {
    label.set_coords(kX, kY, kW, kH);
    label.set_font(u8g2_font_6x10_tf);
    label.set_text("Wi-Fi");
}

void setup_glyph(styled<u8g2gl_glyph>& glyph) {
    glyph.set_coords(kX, kY, kW, kH);
    glyph.set_font(u8g2_font_6x10_tf);
    glyph.set_glyph('A');
}

// The bitmap's own size is its box: 8x8 at kX, kY.
constexpr box_t kXbmBox = {kX, kY, 8, 8};

void setup_xbm(styled<u8g2gl_xbm>& xbm) {
    xbm.set_coords(kXbmBox.x, kXbmBox.y, kXbmBox.w, kXbmBox.h);
    xbm.set_src(kChecker);
}

void setup_clock(styled<u8g2gl_clock>& clock) {
    clock.set_coords(kX, kY, kW, kH);
    clock.set_font(u8g2_font_6x10_tf);
    clock.set_time(12 * 3600 + 34 * 60);
}

void setup_progress_bar(styled<u8g2gl_progress_bar>& bar) {
    bar.set_coords(kX, kY, kW, kH);
    bar.set_value(50);
}

void setup_button(styled<u8g2gl_button>& btn) {
    btn.set_coords(kX, kY, kW, kH);
    btn.set_font(u8g2_font_6x10_tf);
    btn.set_text("OK");
}

void setup_checkbox(styled<u8g2gl_checkbox>& box) {
    box.set_coords(kX, kY, kW, kH);
    box.set_font(u8g2_font_6x10_tf);
    box.set_text("Hi");
    box.set_value(true);
}

void setup_switch_on(styled<u8g2gl_switch>& sw) {
    sw.set_coords(kX, kY, kW, kH);
    sw.set_value(true);
}

void setup_switch_off(styled<u8g2gl_switch>& sw) {
    sw.set_coords(kX, kY, kW, kH);
    sw.set_value(false);
}

// make_switch
// A switch in the box, in the given state.
void make_switch(u8g2gl_switch& sw, bool on) {
    sw.set_coords(kX, kY, kW, kH);
    sw.set_value(on);
}

}  // namespace

// --- The rule, for every built-in the ring can stop on ---

TEST(FocusRule, Label) {
    check_focus_rule<styled<u8g2gl_label>>(setup_label, kBox, true);
}

TEST(FocusRule, Glyph) {
    check_focus_rule<styled<u8g2gl_glyph>>(setup_glyph, kBox, true);
}

TEST(FocusRule, Xbm) {
    check_focus_rule<styled<u8g2gl_xbm>>(setup_xbm, kXbmBox, true);
}

TEST(FocusRule, Clock) {
    check_focus_rule<styled<u8g2gl_clock>>(setup_clock, kBox, true);
}

TEST(FocusRule, ProgressBar) {
    check_focus_rule<styled<u8g2gl_progress_bar>>(setup_progress_bar, kBox, true);
}

TEST(FocusRule, Button) {
    check_focus_rule<styled<u8g2gl_button>>(setup_button, kBox, false);
}

TEST(FocusRule, Checkbox) {
    check_focus_rule<styled<u8g2gl_checkbox>>(setup_checkbox, kBox, true);
}

TEST(FocusRule, SwitchOn) {
    check_focus_rule<styled<u8g2gl_switch>>(setup_switch_on, kBox, false);
}

TEST(FocusRule, SwitchOff) {
    check_focus_rule<styled<u8g2gl_switch>>(setup_switch_off, kBox, false);
}

// The behaviour change of 0.28.3: a button whose focus style does not set
// `invert` no longer inverts when focused; the focus style alone is its cue.
TEST(FocusRule, ButtonWithFontOnlyFocusStyleIsNotInverted) {
    real_display real;
    u8g2gl_style bold;
    bold.set_font(u8g2_font_6x10_tf);
    styled<u8g2gl_button> btn;
    btn.set_coords(kX, kY, kW, kH);
    btn.set_font(u8g2_font_6x10_tf);  // the focus style's own, so it changes nothing drawn
    btn.set_text("OK");
    const frame_t normal = render(real, btn);
    const alone_in_focus focused(btn, &bold);
    EXPECT_EQ(render(real, btn), normal);
}

// An empty row in a menu still shows the highlight.
TEST(LabelFocus, EmptyTextStillShowsHighlight) {
    real_display real;
    for (const bool with_style : {false, true}) {
        const u8g2gl_style selected = selected_style();
        styled<u8g2gl_label> label;
        label.set_coords(kX, kY, kW, kH);
        label.set_font(u8g2_font_6x10_tf);
        label.set_text("");
        const frame_t normal = render(real, label);
        EXPECT_EQ(lit_count(normal), 0);
        const alone_in_focus focused(label, with_style ? &selected : nullptr);
        EXPECT_EQ(lit_count(render(real, label)), kW * kH) << "with_style=" << with_style;
    }
}

// --- The switch's inverted look keeps its state readable ---

// A filled pill with the handle cut out on the side its state puts it, and the
// corners outside the pill dark.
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
        const alone_in_focus focused(sw, nullptr);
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
