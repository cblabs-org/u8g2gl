/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_style_border.cpp
 *
 * Purpose: Proves, in real U8G2 pixels, that a style's `border` draws what §10
 *          promises: a frame of that width on the element's own box, in its draw
 *          colour and corner radius, for every element, by the framework rather
 *          than by each widget. The schema, the manifests and the designer all
 *          said `border` drew an outline long before the runtime drew one, so
 *          an author who set it saw nothing and had no diagnostic. These tests
 *          are what keeps that promise true.
 *
 * Description: Compiles the runtime against real U8G2's headers and links its C
 *              sources and fonts (extern/u8g2, tag 2.36.18), as
 *              test_ambient_state.cpp does, and draws into a 128x64 full buffer
 *              through u8g2gl_render_object() and u8g2gl_repaint_object().
 *              Covers:
 *              - every element type: `border` 0 draws no outline; 1 adds
 *                exactly the frame on its box and nothing else; an element
 *                with a border of its own by default draws the same at 1;
 *              - the three ways `border` is set (attribute, `style_border`,
 *                named style) draw the same, and the element's own 0
 *                beats a named style's 1;
 *              - a corner radius at the §10 bound and one past it, clamped;
 *              - an outline partly off the display, and one partly outside a
 *                container's clip;
 *              - a container's child drawing over the container's outline;
 *              - every width on a square box under draw colours 0, 1 and xor:
 *                exactly the pixels within that width of the edge, for an
 *                element the framework outlines, a button and a progress bar;
 *              - thick rounded borders have no unlit pixel inside them;
 *              - a border of half the box or more fills it;
 *              - the switch under the same colours, at radius 0 and above: its
 *                track frames the box, so `border` changes nothing;
 *              - the repaint path drawing the frame path's outline;
 *              - the caller's draw colour surviving both paths.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstring>

#include "widgets/button/u8g2gl_button.h"
#include "widgets/checkbox/u8g2gl_checkbox.h"
#include "widgets/list/u8g2gl_list.h"
#include "widgets/radio/u8g2gl_radio.h"
#include "widgets/selector/u8g2gl_selector.h"
#include "widgets/gauge/u8g2gl_gauge.h"
#include "widgets/slider/u8g2gl_slider.h"
#include "widgets/spinbox/u8g2gl_spinbox.h"
#include "widgets/clock/u8g2gl_clock.h"
#include "core/u8g2gl_core.h"
#include "draw/u8g2gl_draw.h"
#include "widgets/glyph/u8g2gl_glyph.h"
#include "widgets/label/u8g2gl_label.h"
#include "widgets/progress_bar/u8g2gl_progress_bar.h"
#include "style/u8g2gl_style.h"
#include "widgets/switch/u8g2gl_switch.h"
#include "widgets/xbm/u8g2gl_xbm.h"
#include "styled.h"

namespace {

constexpr int kDisplayWidth = 128;
constexpr int kDisplayHeight = 64;
constexpr size_t kBufferBytes = kDisplayWidth * kDisplayHeight / 8;

using frame_t = std::array<uint8_t, kBufferBytes>;

// An 8x8 XBM with every pixel set, so a draw-colour-0 bitmap clears a square.
const uint8_t kSolidXbm[8] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

// A 16x8 XBM checkerboard: something to draw that is not itself a frame.
const uint8_t kCheckerXbm[16] = {0x55, 0x55, 0xAA, 0xAA, 0x55, 0x55, 0xAA, 0xAA,
                                 0x55, 0x55, 0xAA, 0xAA, 0x55, 0x55, 0xAA, 0xAA};

// The box every element in the sweep occupies: well inside the display, large
// enough for every widget to draw, and wider than tall so a radius clamps on h.
constexpr int16_t kX = 10;
constexpr int16_t kY = 8;
constexpr int16_t kW = 40;
constexpr int16_t kH = 16;

// A real U8G2 C++ object over a full frame buffer, with no hardware behind it.
class real_display {
public:
    real_display() {
        // --- Step 1: The body of u8g2_Setup_ssd1306_128x64_noname_f() ---
        // Copied from u8g2_d_setup.c rather than linked, for the reason
        // test_rbox_bound.cpp gives: that file pulls in every display driver.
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

    // Starts a frame on an empty buffer, or on a lit one so that draw colour 0
    // has something to clear.
    void begin(bool lit) {
        display_.clearBuffer();
        if (lit) {
            std::memset(display_.getBufferPtr(), 0xFF, kBufferBytes);
        }
    }

private:
    U8G2 display_;
};

// pixel
// One pixel of a snapshot, in the SSD1306 vertical-top-LSB layout; false off
// the display.
bool pixel(const frame_t& f, int x, int y) {
    if (x < 0 || x >= kDisplayWidth || y < 0 || y >= kDisplayHeight) {
        return false;
    }
    return ((f[(y / 8) * kDisplayWidth + x] >> (y % 8)) & 1) != 0;
}

// on_square_frame
// Whether (x, y) lies on the one-pixel square frame of box (bx, by, bw, bh):
// the pixels drawFrame lights, worked out independently of it.
bool on_square_frame(int x, int y, int bx, int by, int bw, int bh) {
    const bool in_box = x >= bx && x < bx + bw && y >= by && y < by + bh;
    const bool on_edge = x == bx || x == bx + bw - 1 || y == by || y == by + bh - 1;
    return in_box && on_edge;
}

// frame_union
// Every pixel lit in either snapshot.
frame_t frame_union(const frame_t& a, const frame_t& b) {
    frame_t out{};
    for (size_t i = 0; i < kBufferBytes; ++i) {
        out[i] = static_cast<uint8_t>(a[i] | b[i]);
    }
    return out;
}

// render_scene
// Renders a whole scene the way a generated screen does: one
// u8g2gl_render_object() per object, in document order.
frame_t render_scene(real_display& real, u8g2gl_obj* const* objs, const uint8_t* parents,
                     uint8_t count, bool lit = false) {
    real.begin(lit);
    for (uint8_t i = 0; i < count; ++i) {
        u8g2gl_render_object(real.display(), objs, parents, i);
    }
    return real.snapshot();
}

frame_t render_one(real_display& real, u8g2gl_obj& obj, bool lit = false) {
    u8g2gl_obj* const objs[] = {&obj};
    const uint8_t parents[] = {U8G2GL_NO_PARENT};
    return render_scene(real, objs, parents, 1, lit);
}

// reference_frame
// The outline drawn alone, with nothing else, as the expected pixels.
frame_t reference_frame(real_display& real, int16_t x, int16_t y, int16_t w, int16_t h,
                        int16_t r, uint8_t color = 1, bool lit = false) {
    real.begin(lit);
    real.display().setDrawColor(color);
    u8g2gl_draw_frame(real.display(), x, y, w, h, r);
    return real.snapshot();
}

// Every element type the runtime ships, by the class generated code constructs.
enum element_kind : uint8_t {
    KIND_OBJ,
    KIND_LABEL,
    KIND_BUTTON,
    KIND_SWITCH,
    KIND_PROGRESS_BAR,
    KIND_CLOCK,
    KIND_XBM,
    KIND_GLYPH,
    KIND_CHECKBOX,
    KIND_GAUGE,
    KIND_SLIDER,
    KIND_SPINBOX,
    KIND_RADIO,
    KIND_SELECTOR,
    KIND_LIST,
};

const element_kind kAllKinds[] = {
    KIND_OBJ, KIND_LABEL, KIND_BUTTON, KIND_SWITCH, KIND_PROGRESS_BAR, KIND_CLOCK, KIND_XBM, KIND_GLYPH,
    KIND_CHECKBOX,
    KIND_GAUGE,
    KIND_SLIDER,
    KIND_SPINBOX,
    KIND_RADIO,
    KIND_SELECTOR,
    KIND_LIST,
};

const char* kind_name(element_kind k) {
    switch (k) {
        case KIND_OBJ: return "u8g2gl_obj";
        case KIND_LABEL: return "u8g2gl_label";
        case KIND_BUTTON: return "u8g2gl_button";
        case KIND_SWITCH: return "u8g2gl_switch";
        case KIND_PROGRESS_BAR: return "u8g2gl_progress_bar";
        case KIND_CLOCK: return "u8g2gl_clock";
        case KIND_XBM: return "u8g2gl_xbm";
        case KIND_GLYPH: return "u8g2gl_glyph";
        case KIND_CHECKBOX: return "u8g2gl_checkbox";
        case KIND_GAUGE: return "u8g2gl_gauge";
        case KIND_SLIDER: return "u8g2gl_slider";
        case KIND_SPINBOX: return "u8g2gl_spinbox";
        case KIND_RADIO: return "u8g2gl_radio";
        case KIND_SELECTOR: return "u8g2gl_selector";
        case KIND_LIST: return "u8g2gl_list";
    }
    return "?";
}

// One instance of each element type, so a test can build any of them in place.
struct element_set {
    u8g2gl_obj obj;
    styled<u8g2gl_label> label;
    styled<u8g2gl_button> button;
    u8g2gl_switch sw;
    u8g2gl_progress_bar bar;
    styled<u8g2gl_clock> clock;
    u8g2gl_xbm image;
    styled<u8g2gl_glyph> glyph;
    styled<u8g2gl_checkbox> checkbox;
    u8g2gl_gauge gauge;
    u8g2gl_slider slider;
    styled<u8g2gl_spinbox> spinbox;
    styled<u8g2gl_radio> radio;
    styled<u8g2gl_selector> selector;
    styled<u8g2gl_list> list;
};

// make_element
// Configures one element of `kind` on the sweep's box, drawing something of its
// own wherever the type can, and returns it.
u8g2gl_obj& make_element(element_set& set, element_kind kind) {
    switch (kind) {
        case KIND_OBJ:
            set.obj.set_coords(kX, kY, kW, kH);
            return set.obj;
        case KIND_LABEL:
            set.label.set_coords(kX, kY, kW, kH);
            set.label.set_font(u8g2_font_6x10_tf);
            set.label.set_text("Hi");
            return set.label;
        case KIND_BUTTON:
            set.button.set_coords(kX, kY, kW, kH);
            set.button.set_font(u8g2_font_6x10_tf);
            set.button.set_text("OK");
            return set.button;
        case KIND_SWITCH:
            set.sw.set_coords(kX, kY, kW, kH);
            set.sw.set_value(true);
            return set.sw;
        case KIND_PROGRESS_BAR:
            set.bar.set_coords(kX, kY, kW, kH);
            set.bar.set_value(50);
            set.bar.tick(0);
            return set.bar;
        case KIND_CLOCK:
            set.clock.set_coords(kX, kY, kW, kH);
            set.clock.set_font(u8g2_font_6x10_tf);
            set.clock.set_time(12 * 3600 + 34 * 60);
            return set.clock;
        case KIND_XBM:
            set.image.set_coords(kX, kY, 16, 8);
            set.image.set_src(kCheckerXbm);
            return set.image;
        case KIND_GLYPH:
            set.glyph.set_coords(kX, kY, kW, kH);
            set.glyph.set_font(u8g2_font_6x10_tf);
            set.glyph.set_glyph('A');
            return set.glyph;
        case KIND_CHECKBOX:
            set.checkbox.set_coords(kX, kY, kW, kH);
            set.checkbox.set_font(u8g2_font_6x10_tf);
            set.checkbox.set_text("Hi");
            set.checkbox.set_value(true);
            return set.checkbox;
        case KIND_GAUGE:
            set.gauge.set_coords(kX, kY, kW, kH);
            set.gauge.set_dial(u8g2gl_dial_of<u8g2gl_gauge_needle>::value);
            set.gauge.set_value(50);
            return set.gauge;
        case KIND_SLIDER:
            set.slider.set_coords(kX, kY, kW, kH);
            set.slider.set_value(50);
            return set.slider;
        case KIND_SPINBOX:
            set.spinbox.set_coords(kX, kY, kW, kH);
            set.spinbox.set_font(u8g2_font_6x10_tf);
            return set.spinbox;
        case KIND_RADIO:
            set.radio.set_coords(kX, kY, kW, kH);
            set.radio.set_font(u8g2_font_6x10_tf);
            set.radio.set_text("Hi");
            return set.radio;
        case KIND_SELECTOR:
            set.selector.set_coords(kX, kY, kW, kH);
            set.selector.set_font(u8g2_font_6x10_tf);
            set.selector.set_options("Hi|Lo");
            return set.selector;
        case KIND_LIST:
            set.list.set_coords(kX, kY, kW, kH);
            set.list.set_font(u8g2_font_6x10_tf);
            set.list.set_options("Hi|Lo");
            return set.list;
    }
    return set.obj;
}

}  // namespace

// --- Every element type: 0 draws nothing, 1 adds exactly the frame ---

TEST(StyleBorder, EveryElementTypeAddsExactlyItsBoxFrameAndNothingElse) {
    real_display real;
    for (const element_kind kind : kAllKinds) {
        SCOPED_TRACE(kind_name(kind));

        // --- Step 1: The element with no `border` written at all ---
        element_set unset_set;
        u8g2gl_obj& unset = make_element(unset_set, kind);
        const frame_t unstyled = render_one(real, unset);

        // --- Step 2: `border` 0, and 1 ---
        element_set off_set;
        u8g2gl_obj& off = make_element(off_set, kind);
        const u8g2gl_style no_border = u8g2gl_style().with_border(0);
        off.apply_style(no_border);
        const frame_t plain = render_one(real, off);

        element_set on_set;
        u8g2gl_obj& on = make_element(on_set, kind);
        const u8g2gl_style border = u8g2gl_style().with_border(1);
        on.apply_style(border);
        const frame_t bordered = render_one(real, on);

        // --- Step 3: Unset is the element's own default ---
        // The switch's track is its frame at any `border`. A button and a bar
        // are at 1 by default, the rest at 0.
        const bool defaults_to_one = kind == KIND_BUTTON || kind == KIND_PROGRESS_BAR;
        EXPECT_EQ(on.draws_own_outline(), defaults_to_one || kind == KIND_SWITCH);
        EXPECT_EQ(unstyled, defaults_to_one ? bordered : plain);
        if (kind == KIND_SWITCH) {
            EXPECT_EQ(bordered, plain);
            continue;
        }
        if (kind == KIND_PROGRESS_BAR) {
            continue;  // its fill moves inside the border: test_progress_frame.cpp
        }
        const frame_t outline = reference_frame(real, on.get_x(), on.get_y(), on.get_width(),
                                                on.get_height(), 0);
        EXPECT_EQ(bordered, frame_union(plain, outline));

        // The frame is the square one on the box, by an independent reckoning.
        for (int y = 0; y < kDisplayHeight; ++y) {
            for (int x = 0; x < kDisplayWidth; ++x) {
                if (on_square_frame(x, y, on.get_x(), on.get_y(), on.get_width(), on.get_height())) {
                    ASSERT_TRUE(pixel(bordered, x, y)) << "frame pixel (" << x << ", " << y << ")";
                }
            }
        }
    }
}

// --- The three ways to set `border` agree, and the element's own value wins ---

TEST(StyleBorder, AttributeStyleBorderAndNamedStyleDrawTheSameOutline) {
    real_display real;

    // The attribute and `style_border` both reach the runtime in the element's
    // look; a style applied in C++ goes over it.
    styled<u8g2gl_label> by_attribute;
    by_attribute.set_coords(kX, kY, kW, kH);
    by_attribute.set_border(1);

    u8g2gl_style named;
    named.set_border(1);
    u8g2gl_label by_style;
    by_style.set_coords(kX, kY, kW, kH);
    by_style.apply_style(named);

    const frame_t expected = reference_frame(real, kX, kY, kW, kH, 0);
    EXPECT_EQ(render_one(real, by_attribute), expected);
    EXPECT_EQ(render_one(real, by_style), expected);

    // border="0" is a value and not an absence: it beats the look's 1.
    static constexpr u8g2gl_style no_border = u8g2gl_style().with_border(0);
    styled<u8g2gl_label> overridden;
    overridden.set_coords(kX, kY, kW, kH);
    overridden.set_border(1);
    overridden.apply_style(no_border);
    const frame_t blank = reference_frame(real, kX, kY, 0, 0, 0);
    EXPECT_EQ(render_one(real, overridden), blank);
}

// --- The corner radius follows §10's bound ---

TEST(StyleBorder, RadiusAtTheBoundIsHonouredAndPastItIsClamped) {
    real_display real;
    // 2r <= min(w, h): for a 40x16 box the bound is r = 8.
    constexpr int16_t kBound = kH / 2;

    styled<u8g2gl_obj> at_bound;
    at_bound.set_coords(kX, kY, kW, kH);
    at_bound.set_border(1);
    at_bound.set_radius(kBound);
    const frame_t drawn_at_bound = render_one(real, at_bound);
    EXPECT_EQ(drawn_at_bound, reference_frame(real, kX, kY, kW, kH, kBound));

    // A rounded frame really is rounded: the box's corner pixel is not lit,
    // while the middle of the top edge is.
    EXPECT_FALSE(pixel(drawn_at_bound, kX, kY));
    EXPECT_TRUE(pixel(drawn_at_bound, kX + kW / 2, kY));

    styled<u8g2gl_obj> past_bound;
    past_bound.set_coords(kX, kY, kW, kH);
    past_bound.set_border(1);
    past_bound.set_radius(kBound + 5);
    EXPECT_EQ(render_one(real, past_bound), drawn_at_bound)
        << "a radius past the bound is clamped to it, not drawn outside the box";

    // Nothing of either lands outside the box.
    for (int y = 0; y < kDisplayHeight; ++y) {
        for (int x = 0; x < kDisplayWidth; ++x) {
            const bool in_box = x >= kX && x < kX + kW && y >= kY && y < kY + kH;
            if (!in_box) {
                ASSERT_FALSE(pixel(drawn_at_bound, x, y)) << "(" << x << ", " << y << ")";
            }
        }
    }
}

// --- Only the visible, clipped part of an outline is drawn ---

TEST(StyleBorder, OutlinePartlyOffTheLeftAndTopEdgesDrawsItsVisiblePart) {
    real_display real;
    styled<u8g2gl_obj> obj;
    obj.set_coords(-5, -3, 20, 10);
    obj.set_border(1);
    const frame_t drawn = render_one(real, obj);

    int lit = 0;
    for (int y = 0; y < kDisplayHeight; ++y) {
        for (int x = 0; x < kDisplayWidth; ++x) {
            EXPECT_EQ(pixel(drawn, x, y), on_square_frame(x, y, -5, -3, 20, 10))
                << "(" << x << ", " << y << ")";
            lit += pixel(drawn, x, y) ? 1 : 0;
        }
    }
    // The right edge (x = 14, rows 0..6) and the bottom edge (y = 6, columns
    // 0..14), sharing the corner: the left and top edges are off the display.
    EXPECT_EQ(lit, 7 + 15 - 1);
}

TEST(StyleBorder, OutlinePartlyOutsideItsContainerIsClippedToTheContainer) {
    real_display real;
    u8g2gl_obj container;
    container.set_coords(20, 10, 30, 20);
    styled<u8g2gl_obj> child;
    child.set_coords(40, 15, 20, 10);
    child.set_border(1);
    u8g2gl_obj* const objs[] = {&container, &child};
    const uint8_t parents[] = {U8G2GL_NO_PARENT, 0};
    const frame_t drawn = render_scene(real, objs, parents, 2);

    for (int y = 0; y < kDisplayHeight; ++y) {
        for (int x = 0; x < kDisplayWidth; ++x) {
            const bool in_container = x >= 20 && x < 50 && y >= 10 && y < 30;
            const bool expected = in_container && on_square_frame(x, y, 40, 15, 20, 10);
            EXPECT_EQ(pixel(drawn, x, y), expected) << "(" << x << ", " << y << ")";
        }
    }
    // The child's right edge, at x = 59, is outside the container's x < 50.
    EXPECT_FALSE(pixel(drawn, 59, 20));
    EXPECT_TRUE(pixel(drawn, 49, 15));
}

// --- A child draws over its container's outline ---

TEST(StyleBorder, ContainerChildDrawsOverTheContainerOutline) {
    real_display real;
    styled<u8g2gl_obj> container;
    container.set_coords(kX, kY, kW, kH);
    container.set_border(1);

    // A solid bitmap in draw colour 0 over the container's top-left corner:
    // drawn after the container, it clears the outline where it overlaps.
    styled<u8g2gl_xbm> child;
    child.set_coords(kX, kY, 8, 8);
    child.set_src(kSolidXbm);
    child.set_draw_color(U8G2GL_COLOR_0);

    u8g2gl_obj* const objs[] = {&container, &child};
    const uint8_t parents[] = {U8G2GL_NO_PARENT, 0};
    const frame_t drawn = render_scene(real, objs, parents, 2);

    for (int y = 0; y < kDisplayHeight; ++y) {
        for (int x = 0; x < kDisplayWidth; ++x) {
            const bool under_child = x >= kX && x < kX + 8 && y >= kY && y < kY + 8;
            const bool expected = !under_child && on_square_frame(x, y, kX, kY, kW, kH);
            EXPECT_EQ(pixel(drawn, x, y), expected) << "(" << x << ", " << y << ")";
        }
    }
}

// --- Every width, whoever draws it ---

// within_edge
// Whether (x, y) is in the sweep's box and fewer than `width` pixels from its
// edge: a square border, worked out independently of how it is drawn.
bool within_edge(int x, int y, int width) {
    const bool in_box = x >= kX && x < kX + kW && y >= kY && y < kY + kH;
    const bool in_middle = x >= kX + width && x < kX + kW - width && y >= kY + width && y < kY + kH - width;
    return in_box && !in_middle;
}

TEST(StyleBorder, ASquareBorderIsEveryPixelWithinItsWidthOfTheEdge) {
    real_display real;
    const u8g2gl_color_t colours[] = {U8G2GL_COLOR_0, U8G2GL_COLOR_1, U8G2GL_COLOR_XOR};
    for (const u8g2gl_color_t colour : colours) {
        // Colour 0 can only show on a lit buffer; 1 and xor on an empty one.
        const bool lit = colour == U8G2GL_COLOR_0;
        // 8 is half the box's height, so from there on the box is filled.
        for (const int16_t width : {0, 1, 2, 5, 7, 8, 9, 255}) {
            SCOPED_TRACE(testing::Message() << "colour " << static_cast<int>(colour) << " border " << width);
            u8g2gl_obj outlined;
            u8g2gl_button button;
            u8g2gl_progress_bar bar;
            const u8g2gl_style style = u8g2gl_style().with_border(width).with_draw_color(colour);
            for (u8g2gl_obj* obj : {static_cast<u8g2gl_obj*>(&outlined), static_cast<u8g2gl_obj*>(&button),
                                    static_cast<u8g2gl_obj*>(&bar)}) {
                obj->set_coords(kX, kY, kW, kH);
                obj->apply_style(style);
                const frame_t drawn = render_one(real, *obj, lit);
                int wrong = 0;
                for (int y = 0; y < kDisplayHeight; ++y) {
                    for (int x = 0; x < kDisplayWidth; ++x) {
                        wrong += pixel(drawn, x, y) != (within_edge(x, y, width) != lit) ? 1 : 0;
                    }
                }
                EXPECT_EQ(wrong, 0);
            }
        }
    }
}

// Two U8G2 circles whose radii differ by one leave pixels unlit between them,
// so a thick rounded border drawn as circles alone is speckled. The unlit
// pixels of the box must be its corners, outside the rounding, and its middle,
// all reachable from the centre.
TEST(StyleBorder, AThickRoundedBorderHasNoHoles) {
    real_display real;
    for (int16_t w = 5; w <= 40; w = static_cast<int16_t>(w + 5)) {
        for (int16_t h = 4; h <= 24; ++h) {
            for (int16_t radius = 1; radius <= 13; ++radius) {
                for (int16_t border = 1; border <= 6; ++border) {
                    // --- Step 1: The bordered box, and the same box filled ---
                    u8g2gl_obj obj;
                    obj.set_coords(kX, kY, w, h);
                    const u8g2gl_style style = u8g2gl_style().with_border(border).with_radius(radius);
                    obj.apply_style(style);
                    const frame_t drawn = render_one(real, obj);
                    real.begin(false);
                    u8g2gl_draw_box(real.display(), kX, kY, w, h, true, radius);
                    const frame_t filled = real.snapshot();

                    // --- Step 2: What the centre reaches without crossing it ---
                    std::array<std::array<bool, 64>, 64> open{};
                    std::array<std::array<int, 2>, 64 * 64> queue{};
                    size_t queued = 0;
                    const int cx = kX + w / 2;
                    const int cy = kY + h / 2;
                    if (!pixel(drawn, cx, cy)) {
                        open[cy][cx] = true;
                        queue[queued++] = {cx, cy};
                    }
                    while (queued > 0) {
                        const std::array<int, 2> at = queue[--queued];
                        const int around[4][2] = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
                        for (const auto& step : around) {
                            const int x = at[0] + step[0];
                            const int y = at[1] + step[1];
                            if (x >= 0 && x < 64 && y >= 0 && y < 64 && !open[y][x] && !pixel(drawn, x, y)) {
                                open[y][x] = true;
                                queue[queued++] = {x, y};
                            }
                        }
                    }

                    // --- Step 3: Nothing outside the rounded box, no hole in it ---
                    int outside = 0;
                    int holes = 0;
                    for (int y = 0; y < 64; ++y) {
                        for (int x = 0; x < 64; ++x) {
                            outside += pixel(drawn, x, y) && !pixel(filled, x, y) ? 1 : 0;
                            holes += pixel(filled, x, y) && !pixel(drawn, x, y) && !open[y][x] ? 1 : 0;
                        }
                    }
                    ASSERT_EQ(outside, 0) << w << "x" << h << " radius " << radius << " border " << border;
                    ASSERT_EQ(holes, 0) << w << "x" << h << " radius " << radius << " border " << border;
                    if (2 * border >= (w < h ? w : h)) {
                        ASSERT_EQ(drawn, filled) << w << "x" << h << " radius " << radius << " border " << border;
                    }
                }
            }
        }
    }
}

// --- Square frames in xor are complete, corners included ---

// U8G2's drawRFrame at radius 0 plots each corner twice, which xor cancels, so
// a square frame has to be a drawFrame (test_square_frame.cpp). A radius that
// clamps to 0 is a square frame too.
TEST(StyleBorder, SquareFramesInXorHaveTheirCorners) {
    real_display real;
    u8g2gl_button button;  // its border is 1 pixel wide by default
    styled<u8g2gl_obj> outlined;
    outlined.set_border(1);
    styled<u8g2gl_obj> negative_radius;
    negative_radius.set_border(1);
    negative_radius.set_radius(-1);
    const u8g2gl_style in_xor = u8g2gl_style().with_draw_color(U8G2GL_COLOR_XOR);
    u8g2gl_obj* const drawn[] = {&button, &outlined, &negative_radius};
    for (size_t i = 0; i < 3; ++i) {
        SCOPED_TRACE(testing::Message() << "object " << i);
        drawn[i]->set_coords(kX, kY, kW, kH);
        drawn[i]->apply_style(in_xor);
        const frame_t frame = render_one(real, *drawn[i], false);
        for (int y = 0; y < kDisplayHeight; ++y) {
            for (int x = 0; x < kDisplayWidth; ++x) {
                ASSERT_EQ(pixel(frame, x, y), on_square_frame(x, y, kX, kY, kW, kH)) << "(" << x << ", " << y << ")";
            }
        }
    }

    // A 1-pixel-high box clamps any radius to 0. Its corners are its ends.
    outlined.set_coords(kX, kY, kW, 1);
    outlined.set_radius(4);
    const frame_t line = render_one(real, outlined, false);
    EXPECT_TRUE(pixel(line, kX, kY));
    EXPECT_TRUE(pixel(line, kX + kW - 1, kY));
}

// --- The switch: its own track stands in for it ---

TEST(StyleBorder, TheSwitchFramesItsOwnBoxAtEveryColourAndRadius) {
    real_display real;
    const u8g2gl_color_t colours[] = {U8G2GL_COLOR_0, U8G2GL_COLOR_1, U8G2GL_COLOR_XOR};
    const int16_t radii[] = {0, 3};
    const element_kind kinds[] = {KIND_SWITCH};
    for (const element_kind kind : kinds) {
        for (const u8g2gl_color_t colour : colours) {
            // Colour 0 can only show on a lit buffer; 1 and xor on an empty one.
            const bool lit = colour == U8G2GL_COLOR_0;
            for (const int16_t radius : radii) {
                SCOPED_TRACE(testing::Message() << kind_name(kind) << " colour "
                                                << static_cast<int>(colour) << " radius " << radius);
                element_set without_set;
                u8g2gl_obj& without = make_element(without_set, kind);
                const u8g2gl_style off = u8g2gl_style().with_draw_color(colour).with_radius(radius).with_border(0);
                without.apply_style(off);
                const frame_t plain = render_one(real, without, lit);

                element_set with_set;
                u8g2gl_obj& with = make_element(with_set, kind);
                const u8g2gl_style on = u8g2gl_style(off).with_border(1);
                with.apply_style(on);
                const frame_t bordered = render_one(real, with, lit);

                // Its track already frames its box, so `border` changes no pixel.
                EXPECT_TRUE(with.draws_own_outline());
                EXPECT_EQ(bordered, plain);

                // And the frame survives: the middle of the top edge shows it,
                // lit, or cleared under colour 0. Under xor a second pass would
                // clear it.
                EXPECT_EQ(pixel(bordered, kX + kW / 2, kY), !lit);
            }
        }
    }
}

// --- The repaint path draws the frame path's outline ---

TEST(StyleBorder, RepaintDrawsTheSameOutlineAsTheFramePath) {
    real_display real;
    const int16_t radii[] = {0, 3};
    for (const int16_t radius : radii) {
        SCOPED_TRACE(testing::Message() << "radius " << radius);
        styled<u8g2gl_label> label;
        label.set_coords(kX, kY, kW, kH);
        label.set_font(u8g2_font_6x10_tf);
        label.set_text("Hi");
        label.set_radius(radius);
        label.set_border(1);

        const frame_t framed = render_one(real, label);

        // On a lit buffer, so the repaint's own clear is part of what is checked.
        real.begin(true);
        ASSERT_TRUE(u8g2gl_repaint_object(real.display(), label));
        const frame_t repainted = real.snapshot();

        for (int y = 0; y < kDisplayHeight; ++y) {
            for (int x = 0; x < kDisplayWidth; ++x) {
                const bool in_box = x >= kX && x < kX + kW && y >= kY && y < kY + kH;
                if (in_box) {
                    ASSERT_EQ(pixel(repainted, x, y), pixel(framed, x, y))
                        << "(" << x << ", " << y << ")";
                } else {
                    ASSERT_TRUE(pixel(repainted, x, y)) << "repaint left its bounds at ("
                                                        << x << ", " << y << ")";
                }
            }
        }
    }
}

// --- No draw colour leaks to the caller ---

TEST(StyleBorder, CallerDrawColourIsUnchangedAfterEitherPath) {
    real_display real;
    U8G2& display = real.display();
    styled<u8g2gl_obj> obj;
    obj.set_coords(kX, kY, kW, kH);
    obj.set_draw_color(U8G2GL_COLOR_XOR);
    obj.set_border(1);
    u8g2gl_obj* const objs[] = {&obj};
    const uint8_t parents[] = {U8G2GL_NO_PARENT};

    display.setDrawColor(0);
    u8g2gl_render_object(display, objs, parents, 0);
    EXPECT_EQ(display.getU8g2()->draw_color, 0);

    display.setDrawColor(0);
    ASSERT_TRUE(u8g2gl_repaint_object(display, obj));
    EXPECT_EQ(display.getU8g2()->draw_color, 0);
}
