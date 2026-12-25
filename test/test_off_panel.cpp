/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_off_panel.cpp
 *
 * Purpose: Proves, in real U8G2 pixels, that an element whose box runs past
 *          the panel's far edges draws only its part on the panel and never
 *          writes outside the frame buffer ([D-20]). The
 *          validator lets a screen's top-level element run past the right or
 *          bottom edge with a warning, keeping its declared size, so the
 *          runtime is what keeps the pixels inside the panel: the object's
 *          clip (its box intersected with the display, u8g2gl_apply_clip())
 *          and U8G2's own clipping for a drawn box.
 *
 * Description: A 128x64 SSD1306 full buffer, set up over memory this test
 *              owns, with guard bytes after the last tile row: any write past
 *              the buffer changes a guard byte. Three cases:
 *              (a) a filled object past the right and bottom edges lights the
 *                  whole on-panel part, to the last column and row;
 *              (b) a bordered object past the bottom edge draws its on-panel
 *                  sides only: no bottom side folded back onto the panel;
 *              (c) a drawn box at the panel's far corner, and one far past it.
 *              Each checks the lit pixels against the expected rectangle and
 *              the guard bytes against their pattern.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstdint>

#include "core/u8g2gl_core.h"
#include "draw/u8g2gl_draw.h"
#include "widgets/progress_bar/u8g2gl_progress_bar.h"
#include "styled.h"

namespace {

constexpr int kWidth = 128;
constexpr int kHeight = 64;
constexpr size_t kBufferBytes = kWidth * kHeight / 8;
constexpr size_t kGuardBytes = 64;
constexpr uint8_t kGuard = 0xA5;

// guarded_display
// A real U8G2 over a frame buffer followed by guard bytes, so a write past
// the buffer is caught rather than silently corrupting memory.
class guarded_display {
public:
    guarded_display() {
        // --- Step 1: The buffer, then the guard pattern after it ---
        memory_.fill(0);
        for (size_t i = kBufferBytes; i < memory_.size(); ++i) {
            memory_[i] = kGuard;
        }

        // --- Step 2: U8G2 over that memory, no hardware ---
        u8g2_t* u8g2 = display_.getU8g2();
        u8g2_SetupDisplay(u8g2, u8x8_d_ssd1306_128x64_noname, u8x8_cad_001, u8x8_byte_empty, u8x8_dummy_cb);
        u8g2_SetupBuffer(u8g2, memory_.data(), kHeight / 8, u8g2_ll_hvline_vertical_top_lsb, U8G2_R0);
        u8g2_InitDisplay(u8g2);
        display_.clearBuffer();
    }

    U8G2& display() { return display_; }

    // pixel
    // One pixel of the vertical-top-LSB buffer.
    bool pixel(int x, int y) const {
        return ((memory_[static_cast<size_t>((y / 8) * kWidth + x)] >> (y % 8)) & 1) != 0;
    }

    // guard_intact
    // Whether every guard byte still holds its pattern.
    bool guard_intact() const {
        for (size_t i = kBufferBytes; i < memory_.size(); ++i) {
            if (memory_[i] != kGuard) {
                return false;
            }
        }
        return true;
    }

    // lit_outside
    // Lit pixels outside [x0, x1) x [y0, y1); `inside` receives those within.
    int lit_outside(int x0, int y0, int x1, int y1, int& inside) const {
        int outside = 0;
        inside = 0;
        for (int y = 0; y < kHeight; ++y) {
            for (int x = 0; x < kWidth; ++x) {
                if (!pixel(x, y)) {
                    continue;
                }
                if (x >= x0 && x < x1 && y >= y0 && y < y1) {
                    ++inside;
                } else {
                    ++outside;
                }
            }
        }
        return outside;
    }

private:
    std::array<uint8_t, kBufferBytes + kGuardBytes> memory_{};
    U8G2 display_;
};

}  // namespace

// --- (a) A filled object past the right and bottom edges ---
// A 100% solid progress bar at (100, 50, 40, 20): 12 columns past the right
// edge and 6 rows past the bottom. Its on-panel part is (100..127, 50..63).
TEST(OffPanel, FilledObjectDrawsItsOnPanelPartToTheLastColumnAndRow) {
    guarded_display real;
    u8g2gl_progress_bar bar;
    bar.set_coords(100, 50, 40, 20);
    bar.set_fill_style(U8G2GL_FILL_SOLID);
    bar.set_value(100);
    u8g2gl_obj* const objs[] = {&bar};
    const uint8_t parents[] = {U8G2GL_NO_PARENT};

    u8g2gl_render_object(real.display(), objs, parents, 0);

    int inside = 0;
    EXPECT_EQ(real.lit_outside(100, 50, 128, 64, inside), 0);
    EXPECT_GT(inside, 0);
    EXPECT_TRUE(real.pixel(127, 50)) << "the last column is drawn";
    EXPECT_TRUE(real.pixel(100, 63)) << "the last row is drawn";
    EXPECT_TRUE(real.guard_intact()) << "nothing is written past the buffer";
}

// --- (b) A bordered object past the bottom edge ---
// The style outline of (0, 54, 60, 26): its top, left and right sides are on
// the panel; its bottom side (y 79) is not, and must not reappear wrapped.
TEST(OffPanel, BorderedObjectDrawsOnlyItsOnPanelSides) {
    guarded_display real;
    styled<u8g2gl_obj> row;
    row.set_coords(0, 54, 60, 26);
    row.set_border(true);
    u8g2gl_obj* const objs[] = {&row};
    const uint8_t parents[] = {U8G2GL_NO_PARENT};

    u8g2gl_render_object(real.display(), objs, parents, 0);

    int inside = 0;
    EXPECT_EQ(real.lit_outside(0, 54, 60, 64, inside), 0);
    EXPECT_TRUE(real.pixel(30, 54)) << "top side";
    EXPECT_TRUE(real.pixel(0, 63)) << "left side, to the last row";
    EXPECT_TRUE(real.pixel(59, 63)) << "right side, to the last row";
    EXPECT_FALSE(real.pixel(30, 63)) << "no bottom side on the panel: it lies at y 79";
    EXPECT_TRUE(real.guard_intact());
}

// --- (c) A drawn box at, and far past, the panel's far corner ---
TEST(OffPanel, DrawnBoxPastTheFarCornerStaysInTheBuffer) {
    guarded_display real;
    U8G2& display = real.display();

    u8g2gl_draw_box(display, 120, 56, 20, 20, true, 0);
    int inside = 0;
    EXPECT_EQ(real.lit_outside(120, 56, 128, 64, inside), 0);
    EXPECT_EQ(inside, 8 * 8) << "every on-panel pixel of the box";

    // Far past both edges, as a bound size might make it: still nothing outside.
    u8g2gl_draw_box(display, 100, 40, 3000, 3000, true, 0);
    EXPECT_EQ(real.lit_outside(100, 40, 128, 64, inside), 0);
    EXPECT_EQ(inside, 28 * 24);
    EXPECT_TRUE(real.guard_intact());
}
