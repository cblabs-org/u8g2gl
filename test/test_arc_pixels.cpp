/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_arc_pixels.cpp
 *
 * Purpose: Proves in real U8G2 pixels what u8g2gl_draw_arc() promises. The
 *          stub suite (test_draw.cpp) pins the drawArc calls made; only U8G2
 *          can say which pixels those calls set, and three promises depend on
 *          it: the angle convention (0 at 3 o'clock, clockwise, so 90 is
 *          straight down), that an empty or sub-step sweep sets nothing
 *          although U8G2 draws equal angles as a full circle, and that a thick
 *          arc built from concentric one-pixel arcs has no holes.
 *
 * Description: A 128x64 SSD1306 full buffer over U8G2's real C sources
 *              (extern/u8g2, 2.36.18), with the runtime compiled against the
 *              real headers (u8g2gl_real_u8g2). A full sweep is checked
 *              against U8G2's own full drawArc ring, not drawCircle's, which
 *              is a different circle. The thickness sweep checks
 *              widths 1–6 at several radii and sweeps: every pixel of the
 *              annulus whose angle is inside the sweep must be lit, and no
 *              pixel outside the annulus may be. A failure prints the frame.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cmath>
#include <cstdint>
#include <sstream>
#include <string>

#include "draw/u8g2gl_draw.h"

namespace {

constexpr int kWidth = 128;
constexpr int kHeight = 64;
constexpr int kCx = 64;  // centre of every arc but the off-panel one
constexpr int kCy = 32;

// Degrees of margin kept from each end of a sweep when demanding a pixel be
// lit. U8G2 places an arc's ends by a fast arctan approximation in steps of
// 360 / 256 degrees, and ours rounds each angle to the nearest step, so the
// ends may be a step or two from the true angle. The interior has no such
// excuse: a hole there is a defect.
constexpr double kEndMargin = 4.0;

// arc_display
// A real U8G2 over memory this test owns.
class arc_display {
public:
    arc_display() {
        u8g2_t* u8g2 = display_.getU8g2();
        u8g2_SetupDisplay(u8g2, u8x8_d_ssd1306_128x64_noname, u8x8_cad_001, u8x8_byte_empty,
                          u8x8_dummy_cb);
        u8g2_SetupBuffer(u8g2, memory_.data(), kHeight / 8, u8g2_ll_hvline_vertical_top_lsb,
                         U8G2_R0);
        u8g2_InitDisplay(u8g2);
        display_.clearBuffer();
    }

    U8G2& display() { return display_; }

    // pixel
    // One pixel of the vertical-top-LSB buffer.
    bool pixel(int x, int y) const {
        return ((memory_[static_cast<size_t>((y / 8) * kWidth + x)] >> (y % 8)) & 1) != 0;
    }

    // lit_count
    // How many pixels are set in the whole frame.
    int lit_count() const {
        int n = 0;
        for (int y = 0; y < kHeight; ++y) {
            for (int x = 0; x < kWidth; ++x) {
                n += pixel(x, y) ? 1 : 0;
            }
        }
        return n;
    }

    // same_pixels
    // Whether two frames set exactly the same pixels.
    bool same_pixels(const arc_display& other) const { return memory_ == other.memory_; }

    // frame
    // The region around the centre as text, '#' lit, '.' unlit, 'o' a hole
    // the caller marked, for a failure message.
    std::string frame(int radius, const bool* holes = nullptr) const {
        std::ostringstream out;
        for (int y = kCy - radius - 1; y <= kCy + radius + 1; ++y) {
            if (y < 0 || y >= kHeight) {
                continue;
            }
            out << '\n';
            for (int x = kCx - radius - 1; x <= kCx + radius + 1; ++x) {
                if (x < 0 || x >= kWidth) {
                    continue;
                }
                const bool hole = holes != nullptr && holes[y * kWidth + x];
                out << (hole ? 'o' : (pixel(x, y) ? '#' : '.'));
            }
        }
        return out.str();
    }

private:
    std::array<uint8_t, kWidth * kHeight / 8> memory_{};
    U8G2 display_;
};

// clockwise_degrees
// The angle of (dx, dy) from the centre, in our convention: 0 at 3 o'clock,
// clockwise on the display (y grows downwards), in [0, 360).
double clockwise_degrees(int dx, int dy) {
    const double a = std::atan2(static_cast<double>(dy), static_cast<double>(dx)) * 180.0 / M_PI;
    return a < 0 ? a + 360.0 : a;
}

// sweep_span
// The clockwise sweep from start to end in degrees, as u8g2gl_draw_arc()
// reads it: 360 for a whole turn or more, else end - start mod 360.
int sweep_span(int start, int end) {
    if (end - start >= 360) {
        return 360;
    }
    return (((end - start) % 360) + 360) % 360;
}

// inside_sweep
// Whether `angle` lies on the clockwise sweep of `span` degrees from `start`,
// at least `margin` degrees from either end. A sweep of 360 has no ends.
bool inside_sweep(double angle, int start, int span, double margin) {
    if (span >= 360) {
        return true;
    }
    const double from_start = std::fmod(angle - start + 720.0, 360.0);
    return from_start >= margin && from_start <= span - margin;
}

// in_annulus
// Whether (dx, dy) is a pixel of an Andres circle of radius inner..outer: the
// Andres circle of radius r is every pixel with r - 1/2 <= distance < r + 1/2,
// so the rings tile the annulus. Compared in integers as 4 d^2.
bool in_annulus(int dx, int dy, int inner, int outer) {
    const int d4 = 4 * (dx * dx + dy * dy);
    return d4 >= (2 * inner - 1) * (2 * inner - 1) && d4 < (2 * outer + 1) * (2 * outer + 1);
}

}  // namespace

// --- The angle convention: 0 at 3 o'clock, clockwise ---
// A 20° arc centred on each compass angle must light only pixels on that side
// of the centre, including the one straight out at the radius.
TEST(ArcPixels, CompassAnglesLandWhereTheConventionSays) {
    struct compass {
        int angle;     // degrees, our convention
        int dx, dy;    // the pixel straight out at radius 20
    };
    const compass points[] = {
        {0, 20, 0},     // 3 o'clock
        {90, 0, 20},    // straight down
        {180, -20, 0},  // 9 o'clock
        {270, 0, -20},  // straight up
    };
    for (const compass& p : points) {
        SCOPED_TRACE(testing::Message() << p.angle << " degrees");
        arc_display real;
        u8g2gl_draw_arc(real.display(), kCx, kCy, 20, static_cast<int16_t>(p.angle - 10),
                        static_cast<int16_t>(p.angle + 10));
        EXPECT_TRUE(real.pixel(kCx + p.dx, kCy + p.dy)) << real.frame(20);
        int wrong_side = 0;
        for (int y = 0; y < kHeight; ++y) {
            for (int x = 0; x < kWidth; ++x) {
                // Lit pixels must lie in the direction of (dx, dy).
                if (real.pixel(x, y) && (x - kCx) * p.dx + (y - kCy) * p.dy <= 0) {
                    ++wrong_side;
                }
            }
        }
        EXPECT_EQ(wrong_side, 0) << real.frame(20);
        EXPECT_GT(real.lit_count(), 5);
    }
}

TEST(ArcPixels, NinetyDegreesIsStraightDown) {
    // The quarter 0 -> 90 is the lower right: (r, 0) and (0, r) both lit, and
    // nothing above the centre row or left of the centre column.
    arc_display real;
    u8g2gl_draw_arc(real.display(), kCx, kCy, 20, 0, 90);
    EXPECT_TRUE(real.pixel(kCx + 20, kCy)) << real.frame(20);
    EXPECT_TRUE(real.pixel(kCx, kCy + 20)) << real.frame(20);
    for (int y = 0; y < kHeight; ++y) {
        for (int x = 0; x < kWidth; ++x) {
            if (real.pixel(x, y)) {
                EXPECT_GE(x, kCx) << real.frame(20);
                EXPECT_GE(y, kCy) << real.frame(20);
            }
        }
    }
}

// --- Empty and full sweeps ---

TEST(ArcPixels, EmptySweepSetsNoPixel) {
    arc_display real;
    u8g2gl_draw_arc(real.display(), kCx, kCy, 20, 45, 45, 3);
    EXPECT_EQ(real.lit_count(), 0) << real.frame(20);
}

TEST(ArcPixels, SubStepSweepSetsNoPixel) {
    // 1 -> 2 converts to two equal U8G2 angles, which U8G2 would draw as a ring.
    arc_display real;
    u8g2gl_draw_arc(real.display(), kCx, kCy, 20, 1, 2, 3);
    EXPECT_EQ(real.lit_count(), 0) << real.frame(20);
}

// A full sweep is U8G2's own full arc, drawArc(..., 0, 0): one algorithm for
// every sweep, so 0 -> 360 and 0 -> 359 agree. It is NOT drawCircle's ring:
// U8G2's arc traces the Andres circle and drawCircle a different one, and the
// two agree only at a few radii (2, 3, 5, 7, 10, 12, 15 and 20 of 1–31).
TEST(ArcPixels, ZeroToThreeSixtyLightsExactlyU8g2sFullArcRing) {
    for (int radius = 1; radius <= 31; ++radius) {
        SCOPED_TRACE(testing::Message() << "radius " << radius);
        arc_display arc;
        u8g2gl_draw_arc(arc.display(), kCx, kCy, static_cast<int16_t>(radius), 0, 360);

        // --- Step 1: The same pixels as U8G2's full arc, called directly ---
        arc_display direct;
        direct.display().drawArc(kCx, kCy, static_cast<u8g2_uint_t>(radius), 0, 0);
        EXPECT_TRUE(arc.same_pixels(direct)) << "arc:" << arc.frame(radius)
                                             << "\ndrawArc:" << direct.frame(radius);

        // --- Step 2: Every pixel of that ring, and nothing outside it ---
        int missing = 0;
        int stray = 0;
        for (int y = 0; y < kHeight; ++y) {
            for (int x = 0; x < kWidth; ++x) {
                const bool ring = in_annulus(x - kCx, y - kCy, radius, radius);
                const bool lit = arc.pixel(x, y);
                missing += (ring && !lit) ? 1 : 0;
                stray += (!ring && lit) ? 1 : 0;
            }
        }
        EXPECT_EQ(missing, 0) << arc.frame(radius);
        EXPECT_EQ(stray, 0) << arc.frame(radius);
    }
}

TEST(ArcPixels, OffPanelCentreDrawsTheVisiblePart) {
    // The centre wraps as the circle's does, so the visible part is U8G2's
    // own full arc about the wrapped centre.
    arc_display arc;
    u8g2gl_draw_arc(arc.display(), -5, kCy, 20, 0, 360);
    arc_display direct;
    direct.display().drawArc(static_cast<u8g2_uint_t>(-5), kCy, 20, 0, 0);
    EXPECT_TRUE(arc.same_pixels(direct));
    EXPECT_GT(arc.lit_count(), 0);
    for (int y = 0; y < kHeight; ++y) {
        EXPECT_FALSE(arc.pixel(kWidth - 1, y)) << "the left edge's arc wrapped to the right edge";
    }
}

// --- Thickness: concentric arcs leave no holes ---
// Widths 1–6 at several radii, over full, quarter, wrapping and odd sweeps.
TEST(ArcPixels, ThickArcHasNoHoles) {
    // 135 -> 45 and 315 -> 45 wrap clockwise through 0.
    const int sweeps[][2] = {{0, 360}, {0, 90}, {135, 45}, {30, 300}, {200, 250}, {315, 45}};
    for (int radius : {6, 10, 15, 20, 25, 31}) {
        for (int width = 1; width <= 6; ++width) {
            for (const auto& sweep : sweeps) {
                const int start = sweep[0];
                const int end = sweep[1];
                const int span = sweep_span(start, end);
                SCOPED_TRACE(testing::Message() << "radius " << radius << " width " << width
                                                << " sweep " << start << " -> " << end);
                arc_display real;
                u8g2gl_draw_arc(real.display(), kCx, kCy, static_cast<int16_t>(radius),
                                static_cast<int16_t>(start), static_cast<int16_t>(end),
                                static_cast<int16_t>(width));

                const int inner = radius - width + 1;
                static bool holes[kWidth * kHeight];
                int hole_count = 0;
                int stray_count = 0;
                for (int y = 0; y < kHeight; ++y) {
                    for (int x = 0; x < kWidth; ++x) {
                        const int dx = x - kCx;
                        const int dy = y - kCy;
                        const bool ring = in_annulus(dx, dy, inner, radius);
                        const bool lit = real.pixel(x, y);
                        holes[y * kWidth + x] = false;
                        if (!ring) {
                            stray_count += lit ? 1 : 0;
                            continue;
                        }
                        if (!lit && inside_sweep(clockwise_degrees(dx, dy), start, span,
                                                 kEndMargin)) {
                            holes[y * kWidth + x] = true;
                            ++hole_count;
                        }
                    }
                }
                EXPECT_EQ(hole_count, 0) << real.frame(radius, holes);
                EXPECT_EQ(stray_count, 0) << real.frame(radius);
                EXPECT_GT(real.lit_count(), 0);
            }
        }
    }
}
