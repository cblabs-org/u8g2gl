/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_nested_clip.cpp
 *
 * Purpose: Proves u8g2gl_get_clip() and u8g2gl_nested_clip against real U8G2,
 *          whose state struct is what the getter reads and whose drawing is
 *          what the clip must hold in. The stub records clip calls; only real
 *          U8G2 shows which pixels a window keeps.
 *
 * Description: - the getter: the whole display with no clip set, and a round
 *                trip with u8g2gl_apply_clip() in both directions;
 *              - the exclusive far corner: a guard's last column and row are
 *                drawn, the next ones are not;
 *              - nesting two and three deep: each level draws only inside the
 *                intersection of every guard around it, and each destructor
 *                puts back the window of the level outside it;
 *              - an empty intersection: nothing is drawable and the window is
 *                untouched;
 *              - a guard never widens the clip it is constructed in;
 *              - restore after a narrowed clip set by hand;
 *              - a guard inside a widget's render() under the framework's clip
 *                (u8g2gl_render_object()): the rows stay inside both, and the
 *                framework's style outline, drawn after render(), is still
 *                clipped to the container, so the guard restored its clip.
 */
#include <gtest/gtest.h>
#include "styled.h"

#include <U8g2lib.h>

#include "core/u8g2gl_core.h"
#include "draw/u8g2gl_draw.h"
#include "core/u8g2gl_tree.h"

namespace {

constexpr int kDisplayWidth = 128;
constexpr int kDisplayHeight = 64;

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

    // pixel
    // One pixel of the buffer, in the SSD1306 vertical-top-LSB layout.
    bool pixel(int x, int y) {
        const uint8_t* buf = display_.getBufferPtr();
        return ((buf[(y / 8) * kDisplayWidth + x] >> (y % 8)) & 1) != 0;
    }

    // lit_exactly
    // Whether the lit pixels are exactly those of `r` (empty: none at all).
    bool lit_exactly(const u8g2gl_rect& r) {
        for (int y = 0; y < kDisplayHeight; ++y) {
            for (int x = 0; x < kDisplayWidth; ++x) {
                const bool in = x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
                if (pixel(x, y) != in) {
                    return false;
                }
            }
        }
        return true;
    }

    // flood
    // Clears the buffer and fills the whole display: what survives is what the
    // clip in force allows.
    void flood() {
        display_.clearBuffer();
        display_.setDrawColor(1);
        u8g2gl_draw_box(display_, 0, 0, kDisplayWidth, kDisplayHeight);
    }

private:
    U8G2 display_;
};

// Two rects are the same window.
bool same(const u8g2gl_rect& a, const u8g2gl_rect& b) {
    return a.x == b.x && a.y == b.y && a.w == b.w && a.h == b.h;
}

constexpr u8g2gl_rect kWhole = {0, 0, kDisplayWidth, kDisplayHeight};

}  // namespace

// --- The getter ---

TEST(NestedClip, GetClipWithNoClipIsTheWholeDisplay) {
    real_display real;
    EXPECT_TRUE(same(u8g2gl_get_clip(real.display()), kWhole));
    real.display().setClipWindow(3, 4, 5, 6);
    real.display().setMaxClipWindow();
    EXPECT_TRUE(same(u8g2gl_get_clip(real.display()), kWhole));
}

TEST(NestedClip, GetClipRoundTripsApplyClip) {
    real_display real;
    U8G2& display = real.display();

    // A rect applied reads back as itself.
    const u8g2gl_rect window = {10, 5, 20, 8};
    ASSERT_TRUE(u8g2gl_apply_clip(display, window));
    EXPECT_TRUE(same(u8g2gl_get_clip(display), window));

    // What is read, applied, sets the same U8G2 window.
    const u8g2_t* u8g2 = display.getU8g2();
    const u8g2_uint_t before[4] = {u8g2->clip_x0, u8g2->clip_y0, u8g2->clip_x1, u8g2->clip_y1};
    ASSERT_TRUE(u8g2gl_apply_clip(display, u8g2gl_get_clip(display)));
    EXPECT_EQ(u8g2->clip_x0, before[0]);
    EXPECT_EQ(u8g2->clip_y0, before[1]);
    EXPECT_EQ(u8g2->clip_x1, before[2]);
    EXPECT_EQ(u8g2->clip_y1, before[3]);

    // A rect partly off the display reads back as its on-display part, the
    // window u8g2gl_apply_clip() set.
    ASSERT_TRUE(u8g2gl_apply_clip(display, {-5, 60, 20, 20}));
    EXPECT_TRUE(same(u8g2gl_get_clip(display), {0, 60, 15, 4}));
}

// --- The exclusive far corner ---

TEST(NestedClip, LastColumnAndRowAreInsideTheNextAreNot) {
    real_display real;
    const u8g2gl_rect rect = {20, 10, 40, 20};
    {
        u8g2gl_nested_clip clip(real.display(), rect);
        ASSERT_TRUE(clip.drawable());
        real.flood();
    }
    EXPECT_TRUE(real.pixel(59, 29));
    EXPECT_FALSE(real.pixel(60, 29));
    EXPECT_FALSE(real.pixel(59, 30));
    EXPECT_TRUE(real.lit_exactly(rect));
}

// --- Nesting ---

TEST(NestedClip, TwoDeepDrawsInTheIntersectionAndRestoresEachLevel) {
    real_display real;
    U8G2& display = real.display();
    const u8g2gl_rect outer_rect = {10, 10, 60, 40};
    {
        u8g2gl_nested_clip outer(display, outer_rect);
        ASSERT_TRUE(outer.drawable());
        {
            u8g2gl_nested_clip inner(display, {50, 20, 40, 10});
            ASSERT_TRUE(inner.drawable());
            EXPECT_TRUE(same(u8g2gl_get_clip(display), {50, 20, 20, 10}));
            real.flood();
            EXPECT_TRUE(real.lit_exactly({50, 20, 20, 10}));
        }
        EXPECT_TRUE(same(u8g2gl_get_clip(display), outer_rect));
        real.flood();
        EXPECT_TRUE(real.lit_exactly(outer_rect));
    }
    EXPECT_TRUE(same(u8g2gl_get_clip(display), kWhole));
    real.flood();
    EXPECT_TRUE(real.lit_exactly(kWhole));
}

TEST(NestedClip, ThreeDeepEachLevelIsTheIntersectionOfEveryGuardAroundIt) {
    real_display real;
    U8G2& display = real.display();
    const u8g2gl_rect a = {0, 0, 100, 50};
    const u8g2gl_rect ab = {20, 10, 80, 40};       // a ∩ {20, 10, 100, 50}
    const u8g2gl_rect abc = {20, 30, 30, 20};      // ab ∩ {0, 30, 50, 34}
    {
        u8g2gl_nested_clip first(display, a);
        {
            u8g2gl_nested_clip second(display, {20, 10, 100, 50});
            EXPECT_TRUE(same(u8g2gl_get_clip(display), ab));
            {
                u8g2gl_nested_clip third(display, {0, 30, 50, 34});
                ASSERT_TRUE(third.drawable());
                EXPECT_TRUE(same(u8g2gl_get_clip(display), abc));
                real.flood();
                EXPECT_TRUE(real.lit_exactly(abc));
            }
            EXPECT_TRUE(same(u8g2gl_get_clip(display), ab));
            real.flood();
            EXPECT_TRUE(real.lit_exactly(ab));
        }
        EXPECT_TRUE(same(u8g2gl_get_clip(display), a));
    }
    EXPECT_TRUE(same(u8g2gl_get_clip(display), kWhole));
}

// --- An empty intersection ---

TEST(NestedClip, EmptyIntersectionIsNotDrawableAndLeavesTheWindow) {
    real_display real;
    U8G2& display = real.display();
    const u8g2gl_rect outer_rect = {10, 10, 20, 20};
    u8g2gl_nested_clip outer(display, outer_rect);
    const u8g2_t* u8g2 = display.getU8g2();
    const u8g2_uint_t before[4] = {u8g2->clip_x0, u8g2->clip_y0, u8g2->clip_x1, u8g2->clip_y1};
    {
        u8g2gl_nested_clip inner(display, {50, 50, 10, 10});
        EXPECT_FALSE(inner.drawable());
        EXPECT_EQ(u8g2->clip_x0, before[0]);
        EXPECT_EQ(u8g2->clip_y0, before[1]);
        EXPECT_EQ(u8g2->clip_x1, before[2]);
        EXPECT_EQ(u8g2->clip_y1, before[3]);
    }
    EXPECT_TRUE(same(u8g2gl_get_clip(display), outer_rect));

    // An empty rect is as empty as a disjoint one.
    u8g2gl_nested_clip zero(display, {15, 15, 0, 5});
    EXPECT_FALSE(zero.drawable());
    EXPECT_TRUE(same(u8g2gl_get_clip(display), outer_rect));
}

// --- Never wider ---

TEST(NestedClip, AGuardNeverWidensTheClipItIsIn) {
    real_display real;
    U8G2& display = real.display();
    const u8g2gl_rect outer_rect = {30, 20, 10, 10};
    u8g2gl_nested_clip outer(display, outer_rect);
    {
        u8g2gl_nested_clip wide(display, kWhole);
        ASSERT_TRUE(wide.drawable());
        EXPECT_TRUE(same(u8g2gl_get_clip(display), outer_rect));
        real.flood();
        EXPECT_TRUE(real.lit_exactly(outer_rect));
    }
}

// --- Restore after a narrowed clip ---

TEST(NestedClip, RestoresAClipSetBeforeIt) {
    real_display real;
    U8G2& display = real.display();
    const u8g2gl_rect framework = {5, 5, 50, 50};
    ASSERT_TRUE(u8g2gl_apply_clip(display, framework));
    {
        u8g2gl_nested_clip clip(display, {0, 0, 20, 20});
        EXPECT_TRUE(same(u8g2gl_get_clip(display), {5, 5, 15, 15}));
    }
    EXPECT_TRUE(same(u8g2gl_get_clip(display), framework));
    real.flood();
    EXPECT_TRUE(real.lit_exactly(framework));
}

// --- A guard inside a widget's render(), under the framework's clip ---

namespace {

// A widget drawing three rows, each a solid band as wide as the widget,
// clipped to a cell narrower than itself: what a list's rows do.
class rows_widget : public u8g2gl_obj {
public:
    static constexpr int16_t kRowHeight = 6;
    static constexpr int16_t kCellWidth = 30;

    void render(U8G2& display) override {
        display.setDrawColor(1);
        for (int16_t row = 0; row < 3; ++row) {
            const u8g2gl_rect cell = {x_, static_cast<int16_t>(y_ + row * (kRowHeight + 2)), kCellWidth, kRowHeight};
            u8g2gl_nested_clip clip(display, cell);
            if (!clip.drawable()) {
                continue;
            }
            u8g2gl_draw_box(display, x_, cell.y, w_, kRowHeight);
        }
    }
};

}  // namespace

TEST(NestedClip, GuardInsideRenderStaysInTheFrameworkClipAndRestoresIt) {
    real_display real;
    U8G2& display = real.display();

    // --- Step 1: A container narrower than the widget, which hangs out of it ---
    // Container: 10..49 x 10..39. Widget: 20..99 x 12..39, its border on.
    u8g2gl_obj container;
    container.set_coords(10, 10, 40, 30);
    styled<rows_widget> widget;
    widget.set_coords(20, 12, 80, 28);  // absolute: the generator resolves relative ones
    widget.set_border(true);
    u8g2gl_obj* const objs[] = {&container, &widget};
    const uint8_t parents[] = {U8G2GL_NO_PARENT, 0};

    // --- Step 2: Render the widget as the framework does ---
    display.clearBuffer();
    u8g2gl_render_object(display, objs, parents, 1);

    // --- Step 3: Every lit pixel is inside the framework's clip ---
    // The widget's effective clip is its box within the container's: 20..49 x
    // 12..39. The rows' cells are 20..49 wide too, so each row is that band;
    // the outline is the widget's frame, clipped to the same window.
    const u8g2gl_rect effective = {20, 12, 30, 28};
    for (int y = 0; y < kDisplayHeight; ++y) {
        for (int x = 0; x < kDisplayWidth; ++x) {
            if (real.pixel(x, y)) {
                const bool inside = x >= effective.x && x < effective.x + effective.w && y >= effective.y &&
                                    y < effective.y + effective.h;
                EXPECT_TRUE(inside) << "(" << x << ", " << y << ") is outside the framework clip";
            }
        }
    }

    // --- Step 4: The rows are drawn, each clipped to its cell ---
    for (int16_t row = 0; row < 3; ++row) {
        const int y = 12 + row * (rows_widget::kRowHeight + 2);
        EXPECT_TRUE(real.pixel(30, y + 1)) << "row " << row;
    }
    // Between rows, inside the outline: unlit.
    EXPECT_FALSE(real.pixel(30, 12 + rows_widget::kRowHeight));

    // --- Step 5: The outline was drawn after render() under the framework's clip ---
    // Its bottom edge, row 39, is lit inside the container's columns; had the
    // last guard left a row's cell as the clip, it would not be.
    EXPECT_TRUE(real.pixel(20, 39));
    EXPECT_TRUE(real.pixel(40, 39));

    // --- Step 6: After the object, the full display, as between objects ---
    EXPECT_TRUE(same(u8g2gl_get_clip(display), kWhole));
}
