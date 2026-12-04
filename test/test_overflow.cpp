/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_overflow.cpp
 *
 * Purpose: Proves `overflow` (§11.3, DB1-GAPS Q3a) in real U8G2 pixels: an
 *          object with U8G2GL_OVERFLOW_VISIBLE is clipped to its parent's clip
 *          instead of its own box, so it draws past itself but never past its
 *          container, and at the top level never past the panel; its children
 *          are clipped as before, to their own boxes; and a draw call inside a
 *          visible container is clipped to the container's box, as an object
 *          child there would be.
 *
 * Description: A widget that fills a rectangle wider than its own box stands
 *              in for text that does not fit. Rendered through
 *              u8g2gl_render_object() on a 128x64 SSD1306 full buffer, its lit
 *              pixels are counted inside and outside the expected region.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include "u8g2gl/u8g2gl_core.h"
#include "u8g2gl/u8g2gl_draw.h"
#include "u8g2gl/u8g2gl_tree.h"

namespace {

constexpr int kWidth = 128;
constexpr int kHeight = 64;

// spill_widget
// Fills a box 100 px wide from its own origin, whatever its own width: what a
// clock whose digits are wider than its box draws.
class spill_widget : public u8g2gl_obj {
public:
    void render(U8G2& display) override {
        display.setDrawColor(1);
        u8g2gl_draw_box(display, get_x(), get_y(), 100, get_h(), true, 0);
    }
};

// real_display
// A real U8G2 full buffer over an SSD1306 128x64 layout, no hardware.
class real_display {
public:
    real_display() {
        u8g2_t* u8g2 = display_.getU8g2();
        uint8_t tiles = 0;
        u8g2_SetupDisplay(u8g2, u8x8_d_ssd1306_128x64_noname, u8x8_cad_001, u8x8_byte_empty, u8x8_dummy_cb);
        uint8_t* buf = u8g2_m_16_8_f(&tiles);
        u8g2_SetupBuffer(u8g2, buf, tiles, u8g2_ll_hvline_vertical_top_lsb, U8G2_R0);
        u8g2_InitDisplay(u8g2);
        display_.clearBuffer();
    }

    U8G2& display() { return display_; }

    bool pixel(int x, int y) {
        const uint8_t* buf = display_.getBufferPtr();
        return ((buf[(y / 8) * kWidth + x] >> (y % 8)) & 1) != 0;
    }

    // lit_outside
    // Lit pixels outside [x0, x1) x [y0, y1); `inside` receives those within.
    int lit_outside(int x0, int y0, int x1, int y1, int& inside) {
        int outside = 0;
        inside = 0;
        for (int y = 0; y < kHeight; ++y) {
            for (int x = 0; x < kWidth; ++x) {
                if (!pixel(x, y)) {
                    continue;
                }
                const bool in = x >= x0 && x < x1 && y >= y0 && y < y1;
                in ? ++inside : ++outside;
            }
        }
        return outside;
    }

private:
    U8G2 display_;
};

}  // namespace

// --- The default clips to the object's own box ---
TEST(Overflow, ClipIsTheDefaultAndClipsToTheOwnBox) {
    real_display real;
    u8g2gl_obj panel;
    panel.set_coords(10, 10, 60, 30);
    spill_widget spill;
    spill.set_coords(10, 10, 20, 10);
    EXPECT_EQ(spill.get_overflow(), U8G2GL_OVERFLOW_CLIP);
    u8g2gl_obj* const objs[] = {&panel, &spill};
    const uint8_t parents[] = {U8G2GL_NO_PARENT, 0};

    u8g2gl_render_object(real.display(), objs, parents, 1);

    int inside = 0;
    EXPECT_EQ(real.lit_outside(10, 10, 30, 20, inside), 0);
    EXPECT_EQ(inside, 20 * 10);
}

// --- Visible draws past its own box, to its container's edge and no further ---
TEST(Overflow, VisibleDrawsPastItsBoxButNotPastItsParent) {
    real_display real;
    u8g2gl_obj panel;
    panel.set_coords(10, 10, 60, 30);
    spill_widget spill;
    spill.set_coords(10, 10, 20, 10);
    spill.set_overflow(U8G2GL_OVERFLOW_VISIBLE);
    u8g2gl_obj* const objs[] = {&panel, &spill};
    const uint8_t parents[] = {U8G2GL_NO_PARENT, 0};

    u8g2gl_render_object(real.display(), objs, parents, 1);

    int inside = 0;
    EXPECT_EQ(real.lit_outside(10, 10, 70, 20, inside), 0) << "nothing past the container's right edge (x 69)";
    EXPECT_EQ(inside, 60 * 10) << "everything from its origin to the container's edge";
    EXPECT_TRUE(real.pixel(30, 15)) << "past its own box";
    EXPECT_TRUE(real.pixel(69, 15));
    EXPECT_FALSE(real.pixel(70, 15));
}

// --- At the top level, visible is clipped by the panel alone ---
TEST(Overflow, VisibleAtTheTopLevelIsClippedByThePanel) {
    real_display real;
    spill_widget spill;
    spill.set_coords(80, 50, 12, 10);
    spill.set_overflow(U8G2GL_OVERFLOW_VISIBLE);
    u8g2gl_obj* const objs[] = {&spill};
    const uint8_t parents[] = {U8G2GL_NO_PARENT};

    u8g2gl_render_object(real.display(), objs, parents, 0);

    int inside = 0;
    EXPECT_EQ(real.lit_outside(80, 50, 128, 60, inside), 0);
    EXPECT_EQ(inside, 48 * 10);
}

// --- A visible container's children clip as before: to their own boxes ---
// The child of a visible container is clipped to its box within the
// container's, and a draw call scoped to the container to the container's box.
TEST(Overflow, AVisibleContainersChildrenAreClippedAsBefore) {
    real_display real;
    u8g2gl_obj outer;
    outer.set_coords(0, 0, 128, 64);
    u8g2gl_obj inner;
    inner.set_coords(10, 10, 40, 30);
    inner.set_overflow(U8G2GL_OVERFLOW_VISIBLE);
    spill_widget child;
    child.set_coords(10, 10, 20, 10);
    u8g2gl_obj* const objs[] = {&outer, &inner, &child};
    const uint8_t parents[] = {U8G2GL_NO_PARENT, 0, 1};

    // The container's own clip is its parent's; its content, and so the
    // child's clip, are still bounded by its box.
    const u8g2gl_rect effective = u8g2gl_effective_clip(objs, parents, 1);
    const u8g2gl_rect content = u8g2gl_content_clip(objs, parents, 1);
    EXPECT_EQ(effective.x, 0);
    EXPECT_EQ(effective.w, 128);
    EXPECT_EQ(content.x, 10);
    EXPECT_EQ(content.w, 40);

    u8g2gl_render_object(real.display(), objs, parents, 2);
    int inside = 0;
    EXPECT_EQ(real.lit_outside(10, 10, 30, 20, inside), 0) << "the child keeps its own clip";

    real.display().clearBuffer();
    {
        u8g2gl_clip_scope clip(real.display(), objs, parents, 1);  // a draw call inside `inner`
        ASSERT_TRUE(clip.drawable());
        u8g2gl_draw_box(real.display(), 10, 10, 100, 5, true, 0);
    }
    EXPECT_EQ(real.lit_outside(10, 10, 50, 15, inside), 0) << "clipped to the container's box";
    EXPECT_EQ(inside, 40 * 5);
}

// --- set_overflow() round-trips through its flag, leaving the others alone ---
TEST(Overflow, SetOverflowRoundTripsAndKeepsTheOtherFlags) {
    u8g2gl_obj obj;
    obj.set_hidden(true);
    obj.set_overflow(U8G2GL_OVERFLOW_VISIBLE);
    EXPECT_EQ(obj.get_overflow(), U8G2GL_OVERFLOW_VISIBLE);
    EXPECT_TRUE(obj.is_hidden());
    obj.set_overflow(U8G2GL_OVERFLOW_CLIP);
    EXPECT_EQ(obj.get_overflow(), U8G2GL_OVERFLOW_CLIP);
    EXPECT_TRUE(obj.is_hidden());
}
