/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/draw/u8g2gl_draw.cpp
 *
 * Purpose: Implements the [D-18] primitive free functions declared in
 *          u8g2gl_draw.h. Each one is a thin, guarded dispatch onto the
 *          matching U8G2 draw call — the guard exists because these run
 *          inside the render loop, where a degenerate value (zero or negative
 *          width/height/radius) must be a silent no-op rather than undefined
 *          behaviour. U8G2's own coordinate type is unsigned, so a negative
 *          size passed through unguarded would wrap to a very large unsigned
 *          value rather than draw nothing.
 *
 * Description: One function body per primitive, a box having two (square and
 *              rounded) that u8g2gl_draw_box() picks between, plus the box the
 *              framework draws with a style's radius. Positions reach U8G2
 *              through u8g2gl_coord_pos() (an explicit wrap U8G2 clips) and
 *              sizes through u8g2gl_coord_size() (refused when <= 0); see
 *              u8g2gl_coord.h for why each rule is what it is. Lines are the
 *              exception: u8g2gl_clip_line_to_display() clips them to the
 *              display first, because U8G2's drawLine does not clip. Arcs
 *              convert their angles to U8G2's, which run the other way.
 *
 * Implements:
 * File scope:
 * - arc_normalise_degrees():           Any angle into [0, 360)
 * - arc_degrees_to_u8g2():             Clockwise degrees to U8G2's anticlockwise 0–255
 * - line_clip_outcode():               Which display edges a point lies beyond
 * - line_clip_div_round():             Integer division rounded half away from zero
 * - u8g2gl_clip_line_to_display():     Clip a segment to the display's pixel grid
 * - polygon_crossing():                Where an edge crosses a row, exactly
 * - polygon_offset():                  A corner's coordinate on the display
 *
 * Primitives (each a guarded U8G2 dispatch):
 * - u8g2gl_draw_arc():                 Angles converted for drawArc; empty sweeps
 *                                      refused, thickness as concentric arcs
 * - u8g2gl_draw_square_box():          Filled or outline, square corners
 * - u8g2gl_draw_rounded_box():         Filled or outline, rounded corners
 * - u8g2gl_draw_circle(), u8g2gl_draw_ellipse()
 * - u8g2gl_draw_hline(), u8g2gl_draw_vline()
 * - u8g2gl_draw_line():                Clipped first: U8G2's drawLine does not clip
 * - u8g2gl_draw_pixel()
 * - u8g2gl_draw_polygon():             Any shape, filled row by row, or its edges
 * - u8g2gl_draw_triangle():            Filled, or an outline of three lines
 *
 * The framework's own boxes, whose radius is a style's:
 * - u8g2gl_draw_styled_box():          Rounded through the style's pointer, or square
 * - u8g2gl_draw_styled_border():       A frame of any width, one layer at a time
 */
#include "draw/u8g2gl_draw.h"
#include "core/u8g2gl_coord.h"
#include "core/u8g2gl_private.h"
#include "style/u8g2gl_style.h"

// U8G2's header is `U8g2lib.h` in every distribution — the Arduino library, the
// pinned submodule (extern/u8g2/cppsrc/, checked by the root CMakeLists.txt) and
// the host test stub (test/stubs/) all spell it that way. The quoted fallback
// covers a build that puts U8G2 only on the quoted search path.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

// arc_normalise_degrees
// Any angle, positive or negative, into [0, 360). A bound angle reaches here
// unchecked, so this is what makes -90 and 270 the same angle.
static int32_t arc_normalise_degrees(int32_t degrees) {
    return ((degrees % 360) + 360) % 360;
}

// arc_degrees_to_u8g2
// Converts a normalised angle in clockwise degrees to U8G2's arc angle: 256
// steps per turn, 0 at 3 o'clock like ours, but anticlockwise. So the step
// count is negated mod 256 after rounding:
//   u(d) = (256 - round(d * 256 / 360)) mod 256
// in integers, rounding half up, which for d >= 0 is round-half-away-from-zero.
//   degrees — in [0, 360), from arc_normalise_degrees()
static uint8_t arc_degrees_to_u8g2(int32_t degrees) {
    const int32_t steps = (degrees * 256 + 180) / 360;  // 0..255 for d < 360
    return static_cast<uint8_t>((256 - steps) & 0xFF);
}

// u8g2gl_draw_arc
// Converts the clockwise sweep to U8G2's anticlockwise one and draws it once
// per pixel of thickness, after refusing every sweep U8G2 would misread.
//   radius      — outer radius; each further pass is one pixel further in
//   start_angle — clockwise degrees; any value, normalised here
//   end_angle   — clockwise degrees; any value, normalised here
//   arc_width   — passes to draw, clamped to radius so the innermost is r = 1
void u8g2gl_draw_arc(U8G2& display, int16_t x, int16_t y, int16_t radius,
                      int16_t start_angle, int16_t end_angle, int16_t arc_width) {
    // --- Step 1: Refuse a radius or thickness that draws nothing ---
    u8g2_uint_t ur = 0;
    if (!u8g2gl_coord_size(radius, ur) || arc_width <= 0) {
        return;
    }
    const int32_t passes = (arc_width < radius) ? arc_width : radius;

    // --- Step 2: Convert the sweep to U8G2's two angles, or draw nothing ---
    // WHY THE EMPTY CASES ARE REFUSED HERE: u8g2_draw_arc() (u8g2_arc.c) draws
    // a FULL circle when its two angles are equal. Passing an empty sweep
    // through would draw a ring where the author asked for nothing — a
    // value-driven arc at 0% would show 100%.
    uint8_t u_start = 0;
    uint8_t u_end = 0;
    const int32_t sweep = static_cast<int32_t>(end_angle) - start_angle;
    if (sweep < 360) {
        // Our clockwise sweep start -> end is U8G2's anticlockwise sweep from
        // u(end) to u(start): reversing the direction swaps the two ends.
        u_start = arc_degrees_to_u8g2(arc_normalise_degrees(end_angle));
        u_end = arc_degrees_to_u8g2(arc_normalise_degrees(start_angle));
        // Equal U8G2 angles mean either equal angles in degrees (a sweep of 0
        // after normalising) or a non-zero sweep smaller than U8G2's 1.4°
        // step. Both draw nothing, not U8G2's full circle.
        if (u_start == u_end) {
            return;
        }
    }
    // A sweep of 360 or more keeps u_start == u_end == 0: U8G2's full circle.

    // --- Step 3: Draw one arc per pixel of thickness, outermost first ---
    const u8g2_uint_t ux = u8g2gl_coord_pos(x);
    const u8g2_uint_t uy = u8g2gl_coord_pos(y);
    for (int32_t pass = 0; pass < passes; ++pass) {
        display.drawArc(ux, uy, static_cast<u8g2_uint_t>(ur - pass), u_start, u_end);
    }
}

// u8g2gl_draw_square_box
// Dispatches to drawBox or drawFrame, after refusing a size that is
// non-positive or unrepresentable.
//   display — U8G2 display driver instance, in the caller's draw colour
//   x, y    — origin; may be negative, wrapped for U8G2 to clip
//   filled  — drawBox vs drawFrame
void u8g2gl_draw_square_box(U8G2& display, int16_t x, int16_t y, int16_t width,
                            int16_t height, bool filled) {
    u8g2_uint_t uw = 0;
    u8g2_uint_t uh = 0;
    if (!u8g2gl_coord_size(width, uw) || !u8g2gl_coord_size(height, uh)) {
        return;
    }
    // A frame one pixel wide or tall covers the same pixels as a box, and U8G2
    // draws its two sides on top of each other, which cancels them in xor.
    if (filled || uw == 1 || uh == 1) {
        display.drawBox(u8g2gl_coord_pos(x), u8g2gl_coord_pos(y), uw, uh);
    } else {
        display.drawFrame(u8g2gl_coord_pos(x), u8g2gl_coord_pos(y), uw, uh);
    }
}

// u8g2gl_draw_rounded_box
// Dispatches to drawRBox or drawRFrame, after refusing a size that is
// non-positive or unrepresentable. Clamping here, per call, is what keeps each
// inner layer of a thick border, which is smaller than the element,
// inside its own box.
//   display — U8G2 display driver instance, in the caller's draw colour
//   x, y    — origin; may be negative, wrapped for U8G2 to clip
//   filled  — drawRBox vs drawRFrame
//   radius  — clamped to 2r <= min(width, height)
void u8g2gl_draw_rounded_box(U8G2& display, int16_t x, int16_t y, int16_t width,
                             int16_t height, bool filled, int16_t radius) {
    // --- Step 1: A radius that clamps to 0 (a 1-pixel side) is a square box ---
    // Exactly as a literal 0 is, and U8G2's rounded calls are not: under xor
    // they plot each radius-0 corner twice, which cancels it. A size that is
    // bound, or a radius from a style, reaches here unchecked by the
    // validator; see u8g2gl_coord_corner_radius() for the bound.
    const u8g2_uint_t ur = u8g2gl_coord_corner_radius(radius, width, height);
    if (ur == 0) {
        u8g2gl_draw_square_box(display, x, y, width, height, filled);
        return;
    }

    // --- Step 2: Convert the size, or draw nothing ---
    u8g2_uint_t uw = 0;
    u8g2_uint_t uh = 0;
    if (!u8g2gl_coord_size(width, uw) || !u8g2gl_coord_size(height, uh)) {
        return;
    }

    // --- Step 3: Dispatch to the matching U8G2 primitive ---
    if (filled) {
        display.drawRBox(u8g2gl_coord_pos(x), u8g2gl_coord_pos(y), uw, uh, ur);
    } else {
        display.drawRFrame(u8g2gl_coord_pos(x), u8g2gl_coord_pos(y), uw, uh, ur);
    }
}

// u8g2gl_draw_styled_box
// A box whose radius comes from a style. The rounded drawing is reached through
// the style and never named here, so setting a radius is what links it.
//   filled — fill it, or draw its one-pixel outline
//   style  — the style the radius came from
//   radius — the style's radius, or one derived from it
void u8g2gl_draw_styled_box(U8G2& display, int16_t x, int16_t y, int16_t width,
                            int16_t height, bool filled, const u8g2gl_style& style, int16_t radius) {
    const u8g2gl_rounded_box_fn rounded_box = radius > 0 ? style.get_rounded_box() : nullptr;
    if (rounded_box != nullptr) {
        rounded_box(display, x, y, width, height, filled, radius);
    } else {
        u8g2gl_draw_square_box(display, x, y, width, height, filled);
    }
}

// u8g2gl_draw_styled_border
// One frame per pixel of width, each a pixel further in than the last and with
// a radius one smaller, so the layers share their corners' centres.
//   border — width in pixels; half the shorter side or more fills the box
//   style  — the style the radius came from
//   radius — the outer corners' radius, or 0 for square ones
void u8g2gl_draw_styled_border(U8G2& display, int16_t x, int16_t y, int16_t width,
                               int16_t height, uint8_t border, const u8g2gl_style& style, int16_t radius) {
    // --- Step 1: No border, or one that leaves nothing inside it ---
    const int16_t shorter = width < height ? width : height;
    if (border == 0 || 2 * border >= shorter) {
        if (border > 0) {
            u8g2gl_draw_styled_box(display, x, y, width, height, true, style, radius);
        }
        return;
    }

    // --- Step 2: Clamp the radius to the box, not to each layer ---
    // Left to each layer's own clamp, an oversized radius would shrink more
    // slowly than the layers do and the corners would not share a centre.
    if (radius > shorter / 2) {
        radius = static_cast<int16_t>(shorter / 2);
    }

    // --- Step 3: The layers, outermost first ---
    for (int16_t i = 0; i < border; ++i) {
        const int16_t left = static_cast<int16_t>(x + i);
        const int16_t top = static_cast<int16_t>(y + i);
        const int16_t w = static_cast<int16_t>(width - 2 * i);
        const int16_t h = static_cast<int16_t>(height - 2 * i);
        const int16_t r = radius > i ? static_cast<int16_t>(radius - i) : 0;
        u8g2gl_draw_styled_box(display, left, top, w, h, false, style, r);

        // Two U8G2 circles whose radii differ by one leave pixels unlit between
        // them. The same layer stretched a pixel upwards and downwards, and
        // then sideways, covers them and nothing else. Not under xor, where a
        // pixel drawn twice is erased and the straight sides would be too.
        if (i > 0 && radius > 0 && style.draw_color != U8G2GL_COLOR_XOR) {
            u8g2gl_draw_styled_box(display, left, static_cast<int16_t>(top - 1), w, static_cast<int16_t>(h + 2),
                                   false, style, r);
            u8g2gl_draw_styled_box(display, static_cast<int16_t>(left - 1), top, static_cast<int16_t>(w + 2), h,
                                   false, style, r);
        }
    }
}

// u8g2gl_draw_circle
// Dispatches to drawCircle (outline) or drawDisc (filled), after refusing a
// non-positive radius. `segments` is forwarded as U8G2's raw option byte.
void u8g2gl_draw_circle(U8G2& display, int16_t x, int16_t y, int16_t radius,
                         bool filled, u8g2gl_draw_segment_t segments) {
    u8g2_uint_t ur = 0;
    if (!u8g2gl_coord_size(radius, ur)) {
        return;
    }
    if (filled) {
        display.drawDisc(u8g2gl_coord_pos(x), u8g2gl_coord_pos(y), ur,
                         static_cast<uint8_t>(segments));
    } else {
        display.drawCircle(u8g2gl_coord_pos(x), u8g2gl_coord_pos(y), ur,
                           static_cast<uint8_t>(segments));
    }
}

// u8g2gl_draw_ellipse
// Dispatches to drawEllipse (outline) or drawFilledEllipse (filled), after
// refusing a non-positive radius on either axis. `segments` is forwarded as
// U8G2's raw option byte, exactly as u8g2gl_draw_circle does.
void u8g2gl_draw_ellipse(U8G2& display, int16_t x, int16_t y, int16_t rx,
                          int16_t ry, bool filled,
                          u8g2gl_draw_segment_t segments) {
    u8g2_uint_t urx = 0;
    u8g2_uint_t ury = 0;
    if (!u8g2gl_coord_size(rx, urx) || !u8g2gl_coord_size(ry, ury)) {
        return;
    }
    if (filled) {
        display.drawFilledEllipse(u8g2gl_coord_pos(x), u8g2gl_coord_pos(y), urx, ury,
                                  static_cast<uint8_t>(segments));
    } else {
        display.drawEllipse(u8g2gl_coord_pos(x), u8g2gl_coord_pos(y), urx, ury,
                            static_cast<uint8_t>(segments));
    }
}

// u8g2gl_draw_hline
// Refuses a non-positive length, then forwards directly — U8G2 has no
// filled/outline distinction for a line of pixels.
void u8g2gl_draw_hline(U8G2& display, int16_t x, int16_t y, int16_t width) {
    u8g2_uint_t uw = 0;
    if (!u8g2gl_coord_size(width, uw)) {
        return;
    }
    display.drawHLine(u8g2gl_coord_pos(x), u8g2gl_coord_pos(y), uw);
}

// Cohen–Sutherland outcode bits for u8g2gl_clip_line_to_display().
enum : uint8_t {
    LINE_CLIP_INSIDE = 0x00,
    LINE_CLIP_LEFT = 0x01,
    LINE_CLIP_RIGHT = 0x02,
    LINE_CLIP_TOP = 0x04,
    LINE_CLIP_BOTTOM = 0x08,
};

// line_clip_outcode
// Which edges of [0, xmax] x [0, ymax] a point lies beyond.
static uint8_t line_clip_outcode(int32_t x, int32_t y, int32_t xmax, int32_t ymax) {
    uint8_t code = LINE_CLIP_INSIDE;
    if (x < 0) {
        code |= LINE_CLIP_LEFT;
    } else if (x > xmax) {
        code |= LINE_CLIP_RIGHT;
    }
    if (y < 0) {
        code |= LINE_CLIP_TOP;
    } else if (y > ymax) {
        code |= LINE_CLIP_BOTTOM;
    }
    return code;
}

// line_clip_div_round
// num / den rounded to the nearest integer, halves away from zero. The
// product in num is computed by the caller in int64_t: two deltas of int16_t
// geometry can each approach 65535, and their product does not fit int32_t.
// The quotient is an offset along a segment the caller has proven crosses the
// boundary, so it is no larger than that segment's own delta and fits int32_t.
//   den — non-zero; the caller clips only against a boundary the segment spans
static int32_t line_clip_div_round(int64_t num, int64_t den) {
    if (den < 0) {
        num = -num;
        den = -den;
    }
    const int64_t half = den / 2;
    const int64_t q = (num >= 0) ? (num + half) / den : -((-num + half) / den);
    return static_cast<int32_t>(q);
}

// u8g2gl_clip_line_to_display
// Clips the segment (x1, y1)-(x2, y2) to the display's pixel grid
// [0, width-1] x [0, height-1], in signed arithmetic, before anything is
// converted to U8G2's unsigned coordinate type. Returns false when no part of
// the segment is on the display; the caller then draws nothing.
//   width, height — the display's size (getDisplayWidth/Height())
//   x1, y1, x2, y2 — end points; an end point outside is moved onto the edge
//
// WHY LINES ARE CLIPPED, when every other primitive takes a wrapped position
// (u8g2gl_coord_pos()): U8G2 2.36.18's u8g2_DrawLine() (extern/u8g2/csrc/
// u8g2_line.c) says "no intersection check at the moment, should be added..."
// (line 49), computes dx and dy from UNSIGNED end points (lines 51–52), and
// then plots pixel by pixel from x1 to x2 (line 78). It never reaches
// u8g2_clip_intersection2(), so a wrapped end point is not clipped: -2 arrives
// as 65534, and (-2, 0)-(10, 10) becomes a 65,524-pixel loop whose visible part
// is drawn almost flat. Clipping to the display is sufficient, because
// u8g2_DrawPixel() still applies the clip window to every plotted pixel.
//
// SLOPE IS PRESERVED. A segment with both end points on the display is returned
// unchanged, so U8G2 draws exactly the pixels it always drew. An end point
// outside is moved along the true line (x1, y1)-(x2, y2) to where it meets the
// display edge, and only that intersection is rounded to the nearest pixel, so
// the direction of the line is kept; U8G2 then draws the on-screen segment.
//
// Algorithm: Cohen–Sutherland. Each pass moves one outside end point onto an
// edge it lies beyond, which clears that outcode bit; rounding can leave the
// moved point just beyond an adjacent edge, which the next pass clips. Four
// edges per end point bound it at eight passes. A segment still outside after
// that only grazes a corner, and is not drawn.
static bool u8g2gl_clip_line_to_display(int32_t width, int32_t height,
                                        int32_t& x1, int32_t& y1,
                                        int32_t& x2, int32_t& y2) {
    // --- Step 1: A display with no pixels shows no line ---
    if (width <= 0 || height <= 0) {
        return false;
    }
    const int32_t xmax = width - 1;
    const int32_t ymax = height - 1;

    // --- Step 2: Move outside end points onto the edges they lie beyond ---
    uint8_t code1 = line_clip_outcode(x1, y1, xmax, ymax);
    uint8_t code2 = line_clip_outcode(x2, y2, xmax, ymax);
    for (int pass = 0; pass < 8; ++pass) {
        if ((code1 | code2) == LINE_CLIP_INSIDE) {
            return true;    // both on the display: nothing (more) to clip
        }
        if ((code1 & code2) != LINE_CLIP_INSIDE) {
            return false;   // both beyond the same edge: wholly off the display
        }

        // The other end point is not beyond the edge being clipped, so the
        // segment spans it and the delta divided by below is non-zero.
        const bool clip_first = (code1 != LINE_CLIP_INSIDE);
        const uint8_t code = clip_first ? code1 : code2;
        const int64_t dx = static_cast<int64_t>(x2) - x1;
        const int64_t dy = static_cast<int64_t>(y2) - y1;
        int32_t nx = 0;
        int32_t ny = 0;
        if ((code & LINE_CLIP_TOP) != 0) {
            ny = 0;
            nx = x1 + line_clip_div_round(dx * (0 - y1), dy);
        } else if ((code & LINE_CLIP_BOTTOM) != 0) {
            ny = ymax;
            nx = x1 + line_clip_div_round(dx * (static_cast<int64_t>(ymax) - y1), dy);
        } else if ((code & LINE_CLIP_RIGHT) != 0) {
            nx = xmax;
            ny = y1 + line_clip_div_round(dy * (static_cast<int64_t>(xmax) - x1), dx);
        } else {
            nx = 0;
            ny = y1 + line_clip_div_round(dy * (0 - x1), dx);
        }

        if (clip_first) {
            x1 = nx;
            y1 = ny;
            code1 = line_clip_outcode(x1, y1, xmax, ymax);
        } else {
            x2 = nx;
            y2 = ny;
            code2 = line_clip_outcode(x2, y2, xmax, ymax);
        }
    }
    return (code1 | code2) == LINE_CLIP_INSIDE;
}

// u8g2gl_draw_line
// U8G2's drawLine accepts endpoints in either order, so there is no "inverted
// coordinates" case to reject. Unlike every other primitive, a line is clipped
// to the display before converting — see u8g2gl_clip_line_to_display().
void u8g2gl_draw_line(U8G2& display, int16_t x1, int16_t y1, int16_t x2,
                       int16_t y2) {
    // --- Step 1: Clip the segment to the display, in signed arithmetic ---
    int32_t cx1 = x1;
    int32_t cy1 = y1;
    int32_t cx2 = x2;
    int32_t cy2 = y2;
    if (!u8g2gl_clip_line_to_display(static_cast<int32_t>(display.getDisplayWidth()),
                                     static_cast<int32_t>(display.getDisplayHeight()),
                                     cx1, cy1, cx2, cy2)) {
        return;
    }

    // --- Step 2: Convert the in-range end points without wrapping ---
    // Clipped end points lie in [0, width-1] x [0, height-1], so the clamp only
    // makes the conversion explicit. u8g2gl_coord_size() cannot be used: 0 is a
    // valid end point. u8g2gl_coord_pos()'s wrap must never reach drawLine().
    display.drawLine(u8g2gl_coord_clamp(cx1), u8g2gl_coord_clamp(cy1),
                     u8g2gl_coord_clamp(cx2), u8g2gl_coord_clamp(cy2));
}

// u8g2gl_draw_pixel
// A single point has no degenerate case beyond what U8G2 itself clips.
void u8g2gl_draw_pixel(U8G2& display, int16_t x, int16_t y) {
    display.drawPixel(u8g2gl_coord_pos(x), u8g2gl_coord_pos(y));
}

// polygon_crossing
// The column, rounded down, where an edge meets a row it crosses.
//   a, b — the edge's ends, in either order, on different rows
//   y    — the row, from one end's to the other's
//
// The two products are of differences that can each reach 65535, and their
// product, 4,294,836,225, fits uint32_t and not int32_t. So the sizes are
// multiplied unsigned and the direction is put back afterwards, which keeps
// this exact without 64-bit arithmetic.
static int16_t polygon_crossing(const u8g2gl_point& a, const u8g2gl_point& b, int32_t y) {
    const u8g2gl_point& top = a.y < b.y ? a : b;
    const u8g2gl_point& bottom = a.y < b.y ? b : a;
    const int32_t across = static_cast<int32_t>(bottom.x) - top.x;
    const uint32_t width = static_cast<uint32_t>(across < 0 ? -across : across);
    const uint32_t height = static_cast<uint32_t>(static_cast<int32_t>(bottom.y) - top.y);
    const uint32_t product = static_cast<uint32_t>(y - top.y) * width;
    const int32_t whole = static_cast<int32_t>(product / height);
    if (across >= 0) {
        return static_cast<int16_t>(top.x + whole);
    }
    return static_cast<int16_t>(top.x - whole - (product % height != 0 ? 1 : 0));
}

// polygon_offset
// A corner's place on the display: its distance from the polygon's own origin,
// held to int16_t rather than wrapped.
static int16_t polygon_offset(int16_t origin, int16_t distance) {
    return u8g2gl_coord_bound(origin, distance);
}

// u8g2gl_draw_polygon
// Even-odd: along a row, the shape is inside between its first and second
// crossings, its third and fourth, and so on. The columns between two crossings
// are strictly inside; the pixels on the edge are the outline's, drawn after,
// which is also what makes a filled shape and its outline the same size.
//
// Crossings are kept rounded down. Two in one column may sort either way round,
// and both ways fill the same columns.
void u8g2gl_draw_polygon(U8G2& display, int16_t x, int16_t y, const u8g2gl_points& points, bool filled) {
    const uint8_t count = points.count();
    if (count < 3) {
        return;
    }

    if (filled) {
        // --- Step 1: The rows it covers, less those off the display ---
        int32_t first = points[0].y;
        int32_t last = first;
        for (uint8_t i = 1; i < count; ++i) {
            if (points[i].y < first) { first = points[i].y; }
            if (points[i].y > last) { last = points[i].y; }
        }
        const int32_t top = -static_cast<int32_t>(y);
        const int32_t bottom = top + static_cast<int32_t>(display.getDisplayHeight()) - 1;
        if (first < top) { first = top; }
        if (last > bottom) { last = bottom; }

        for (int32_t row = first; row <= last; ++row) {
            // --- Step 2: Where the edges cross this row, from left to right ---
            int16_t crossings[u8g2gl_points::MAX];
            uint8_t found = 0;
            for (uint8_t i = 0, before = static_cast<uint8_t>(count - 1); i < count; before = i++) {
                const u8g2gl_point& a = points[before];
                const u8g2gl_point& b = points[i];
                if ((a.y <= row) == (b.y <= row)) {
                    continue;
                }
                const int16_t column = polygon_crossing(a, b, row);
                uint8_t place = found++;
                for (; place > 0 && crossings[place - 1] > column; --place) {
                    crossings[place] = crossings[place - 1];
                }
                crossings[place] = column;
            }

            // --- Step 3: Fill between each pair, on the display only ---
            const int32_t right = static_cast<int32_t>(display.getDisplayWidth()) - 1;
            for (uint8_t i = 0; i + 1 < found; i = static_cast<uint8_t>(i + 2)) {
                int32_t from = static_cast<int32_t>(x) + crossings[i] + 1;
                int32_t to = static_cast<int32_t>(x) + crossings[i + 1];
                if (from < 0) { from = 0; }
                if (to > right) { to = right; }
                if (from <= to) {
                    u8g2gl_draw_hline(display, static_cast<int16_t>(from), static_cast<int16_t>(y + row),
                                      static_cast<int16_t>(to - from + 1));
                }
            }
        }
    }

    // --- Step 4: The outline, each edge from one corner to the next ---
    for (uint8_t i = 0, before = static_cast<uint8_t>(count - 1); i < count; before = i++) {
        u8g2gl_draw_line(display, polygon_offset(x, points[before].x), polygon_offset(y, points[before].y),
                         polygon_offset(x, points[i].x), polygon_offset(y, points[i].y));
    }
}

// u8g2gl_draw_triangle
// `filled` selects U8G2's single drawTriangle call, or a composed outline.
// U8G2 has no unfilled-triangle primitive, so the outline is not a U8G2 call
// at all — it is three line draws, one per edge, in vertex order.
void u8g2gl_draw_triangle(U8G2& display, int16_t x0, int16_t y0, int16_t x1,
                           int16_t y1, int16_t x2, int16_t y2, bool filled) {
    if (filled) {
        // No conversion: U8G2 declares drawTriangle with int16_t vertices
        // (U8g2lib.h), the only draw call that takes signed coordinates.
        display.drawTriangle(x0, y0, x1, y1, x2, y2);
    } else {
        u8g2gl_draw_line(display, x0, y0, x1, y1);
        u8g2gl_draw_line(display, x1, y1, x2, y2);
        u8g2gl_draw_line(display, x2, y2, x0, y0);
    }
}

// u8g2gl_draw_vline
// Refuses a non-positive length, then forwards directly.
void u8g2gl_draw_vline(U8G2& display, int16_t x, int16_t y, int16_t height) {
    u8g2_uint_t uh = 0;
    if (!u8g2gl_coord_size(height, uh)) {
        return;
    }
    display.drawVLine(u8g2gl_coord_pos(x), u8g2gl_coord_pos(y), uh);
}
