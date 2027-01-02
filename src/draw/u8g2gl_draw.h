/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/draw/u8g2gl_draw.h
 *
 * Purpose: [D-18] removed the Tier 1 / Tier 2 widget split — there is one
 *          element vocabulary, and whether an instance becomes a C++ object or
 *          a bare draw call is a generator outcome, never an authoring
 *          category. A primitive that needs no object (a line, a pixel, a
 *          filled box) has no state to own between frames, so it compiles to
 *          one of the free functions declared here instead of a class.
 *
 *          These are FREE FUNCTIONS, DELIBERATELY, NOT STATIC METHODS ON A
 *          CLASS. Wrapping them in a `u8g2gl_draw` class (or similar) would
 *          look tidy and would silently reintroduce the tier split [D-18]
 *          removed: a class implies an object identity these primitives do
 *          not have, and the whole reason they exist as functions is so the
 *          firmware and Wasm editor targets can share one set of draw calls
 *          with nothing to construct, own, or destroy. If you are reading this
 *          because you are about to "tidy" these into a class — don't; read
 *          [D-18] and design_spec.md §6 first.
 *
 *          Each function's parameters are taken directly from the
 *          corresponding primitive's manifest, which sits beside this header
 *          in src/draw/ (u8g2gl_box.xml, u8g2gl_circle.xml, ...),
 *          so a generator emitting a call from a parsed manifest has a 1:1
 *          mapping with no translation table.
 *
 * Description: One free function per primitive manifest — arc, box, circle,
 *              ellipse, hline, line, pixel, triangle, vline — plus the shared
 *              segment enum used by circle and ellipse's `segments` property,
 *              and three functions no manifest names: u8g2gl_draw_frame(), a
 *              one-pixel frame, and the square and rounded halves of a box.
 *              Degenerate geometry (zero width/height/radius) is a no-op, not
 *              a crash: these run inside the render loop, where a bad value
 *              is a reboot rather than an exception.
 *
 * Coordinates: parameters are signed int16_t (§13.2), but U8G2 takes unsigned
 *              u8g2_uint_t, where an implicit conversion compiles silently. Every
 *              conversion goes through u8g2gl_coord.h, by what the value is
 *              (WO4c, PA ruling after the first pass):
 *
 *              | Value                                   | Conversion              |
 *              |-----------------------------------------|-------------------------|
 *              | origin, centre                          | u8g2gl_coord_pos():     |
 *              |                                         | explicit wrap, U8G2     |
 *              |                                         | draws the visible part  |
 *              | width, height, length, circle and arc   | u8g2gl_coord_size():    |
 *              | radius                                  |                         |
 *              |                                         | <= 0 or too large draws |
 *              |                                         | nothing                 |
 *              | filled triangle vertices (drawTriangle) | none — U8G2 takes       |
 *              |                                         | int16_t                 |
 *              | line end points (drawLine, and outline  | clipped to the display  |
 *              | triangle edges)                         | in signed arithmetic,   |
 *              |                                         | then u8g2gl_coord_clamp;|
 *              |                                         | never wrapped           |
 *              | rounded box corner radius               | u8g2gl_coord_corner_    |
 *              | (u8g2gl_draw_box, u8g2gl_draw_frame)    | radius(): clamped to    |
 *              |                                         | 2r <= min(w, h); one    |
 *              |                                         | that clamps to 0 draws  |
 *              |                                         | square; a literal over- |
 *              |                                         | bound radius is refused |
 *              |                                         | at build time (§10)     |
 *
 *              A bound value comes one step earlier: generated code clamps each
 *              bound integer argument through u8g2gl_coord_bound() — origin plus
 *              subject value, clamped into int16_t — before it reaches these
 *              functions, exactly as the object path clamps a bound position
 *              (§13.5). The conversions above then apply to the result.
 *
 *              The same rules apply to the widgets that issue these U8G2 calls
 *              directly. Two exceptions to the wrap: u8g2gl_apply_clip() clamps
 *              both clip-window corners, and u8g2gl_draw_line() clips lines,
 *              because U8G2's drawLine has no intersection check (u8g2_line.c).
 *
 * Exported Types:
 * - u8g2gl_draw_segment_t: Which arc/quadrant a circle or ellipse draws
 * - u8g2gl_point:          One corner of a polygon
 *
 * Exported Classes:
 * - u8g2gl_points:          A polygon's corners: where they are, and how many
 *     - count():            How many corners there are
 *
 * Exported Functions:
 * - u8g2gl_draw_arc():      Arc of a circle, clockwise from start to end angle,
 *                           optionally thick
 * - u8g2gl_draw_box():      Filled or outline rectangle, optionally rounded
 * - u8g2gl_draw_square_box():  What u8g2gl_draw_box() calls at radius 0
 * - u8g2gl_draw_rounded_box(): What it calls above 0; links U8G2's circle code
 * - u8g2gl_draw_frame():    One-pixel frame, optionally rounded
 * - u8g2gl_draw_circle():   Circle outline or filled disc
 * - u8g2gl_draw_ellipse():  Ellipse outline or filled
 * - u8g2gl_draw_hline():    Horizontal line
 * - u8g2gl_draw_line():     Arbitrary line between two points
 * - u8g2gl_draw_pixel():    Single pixel
 * - u8g2gl_draw_polygon():  Polygon of 3 to 64 corners, filled or outline
 * - u8g2gl_draw_triangle(): Filled triangle, or a three-line outline
 * - u8g2gl_draw_vline():    Vertical line
 */
#ifndef U8G2GL_DRAW_H
#define U8G2GL_DRAW_H

#include <cstddef>
#include <cstdint>

// Forward declaration of the U8G2 display class. The real declaration comes
// from U8g2lib.h on firmware/editor builds, or from the single authoritative
// test stub (test/stubs/U8g2lib.h) on host test builds — see cpp.md §7.
class U8G2;

/**
 * @brief Which quadrant(s) of a circle or ellipse to draw.
 *
 * Mirrors U8G2's own `U8G2_DRAW_*` option bits exactly (u8g2.h): a single
 * enumerator here is passed straight through as the `option` byte to
 * `drawCircle()` / `drawDisc()` / `drawEllipse()` / `drawFilledEllipse()`, so
 * the numeric values are load-bearing and must not be renumbered.
 */
enum u8g2gl_draw_segment_t : uint8_t {
    U8G2GL_DRAW_SEGMENT_UPPER_RIGHT = 0x01,
    U8G2GL_DRAW_SEGMENT_UPPER_LEFT = 0x02,
    U8G2GL_DRAW_SEGMENT_LOWER_LEFT = 0x04,
    U8G2GL_DRAW_SEGMENT_LOWER_RIGHT = 0x08,
    U8G2GL_DRAW_SEGMENT_ALL = 0x0F,
};

/**
 * @brief Draw an arc of a circle, clockwise from `start_angle` to `end_angle`,
 * `arc_width` pixels thick.
 *
 * Matches `src/draw/u8g2gl_arc.xml`. Angles follow LVGL, SVG and canvas:
 * degrees, 0 at 3 o'clock, increasing clockwise on the display, so 90 is
 * straight down. U8G2's own `drawArc` takes 0–255 per turn, anticlockwise; the
 * conversion is done here, in integer arithmetic, and is the only place it is.
 *
 * Which sweep is drawn:
 * - `end_angle - start_angle >= 360` draws the full circle.
 * - Otherwise the sweep is `end_angle - start_angle`, taken mod 360. A sweep
 *   of 0 — the two angles equal after normalising — draws **nothing**, as
 *   LVGL's `lv_draw_arc` does: a value-driven arc at 0% is blank, not a ring.
 * - A sweep too small for U8G2's 1.4° step converts to two equal U8G2 angles,
 *   which U8G2 would draw as a full circle. It draws nothing instead.
 * Any angle is accepted: a bound value outside 0–360 is normalised, never
 * refused. Literal angles are held to 0–360 at build time.
 *
 * Thickness is concentric one-pixel arcs at `radius`, `radius - 1`, … inwards.
 * U8G2's arc traces the Andres circle, whose concentric circles tile the plane,
 * so a thick arc has no holes.
 *
 * @param display     U8G2 display context to draw into, in its current colour.
 * @param x           Centre X; may be off the display, which then draws its
 *                    visible part (u8g2gl_coord_pos()).
 * @param y           Centre Y; as `x`.
 * @param radius      Outer radius in pixels. `<= 0` draws nothing.
 * @param start_angle Where the sweep starts, in degrees.
 * @param end_angle   Where the sweep ends, in degrees, reached clockwise.
 * @param arc_width   Thickness in pixels, drawn inwards from `radius`. `<= 0`
 *                    draws nothing; more than `radius` is clamped to `radius`.
 */
void u8g2gl_draw_arc(U8G2& display, int16_t x, int16_t y, int16_t radius,
                      int16_t start_angle, int16_t end_angle, int16_t arc_width = 1);

/**
 * @brief Draw a box with square corners: U8G2's `drawBox` or `drawFrame`.
 *
 * What u8g2gl_draw_box() calls for a radius of 0, with the same coordinate
 * rules. Prefer u8g2gl_draw_box(), which is this when the radius is a literal 0.
 *
 * @param display U8G2 display context to draw into.
 * @param x       Left edge, in device pixels.
 * @param y       Top edge, in device pixels.
 * @param width   Width in pixels. `<= 0` draws nothing.
 * @param height  Height in pixels. `<= 0` draws nothing.
 * @param filled  Whether the box is filled or an outline frame.
 */
void u8g2gl_draw_square_box(U8G2& display, int16_t x, int16_t y, int16_t width,
                            int16_t height, bool filled);

/**
 * @brief Draw a box with rounded corners: U8G2's `drawRBox` or `drawRFrame`.
 *
 * What u8g2gl_draw_box() calls for a radius above 0. Naming it links U8G2's
 * circle code.
 *
 * @param display U8G2 display context to draw into.
 * @param x       Left edge, in device pixels.
 * @param y       Top edge, in device pixels.
 * @param width   Width in pixels. `<= 0` draws nothing.
 * @param height  Height in pixels. `<= 0` draws nothing.
 * @param filled  Whether the box is filled or an outline frame.
 * @param radius  Corner radius, clamped as for u8g2gl_draw_box(); one that
 *                clamps to 0 draws square corners.
 */
void u8g2gl_draw_rounded_box(U8G2& display, int16_t x, int16_t y, int16_t width,
                             int16_t height, bool filled, int16_t radius);

/**
 * @brief Draw a box (filled or outline rectangle), optionally with rounded
 * corners, its radius clamped to the box (a literal over-bound radius is
 * refused at build time, §10).
 *
 * Matches `src/draw/u8g2gl_box.xml`: `filled` selects between
 * U8G2's `drawBox`/`drawFrame`, and a radius still `> 0` after clamping selects
 * the rounded variants `drawRBox`/`drawRFrame` instead.
 *
 * @param display U8G2 display context to draw into.
 * @param x       Left edge, in device pixels.
 * @param y       Top edge, in device pixels.
 * @param width   Width in pixels. `<= 0` draws nothing.
 * @param height  Height in pixels. `<= 0` draws nothing.
 * @param filled  Whether the box is filled or an outline frame.
 * @param radius  Corner radius in pixels. `<= 0` draws square corners. A radius
 *                past `2r <= min(width, height)` is refused at build time when
 *                it and the size are literal (U8G2GL_OUT_OF_BOUNDS, §10); one
 *                that reaches here by another route is clamped down to that
 *                bound, not refused, and one that clamps to 0 (a 1-pixel side)
 *                draws square corners; see u8g2gl_coord_corner_radius().
 */
__attribute__((always_inline)) inline void u8g2gl_draw_box(U8G2& display, int16_t x, int16_t y,
                                                          int16_t width, int16_t height,
                                                          bool filled = true, int16_t radius = 0) {
    // Inlined so that a literal radius of 0 leaves only the square call: the
    // rounded one links U8G2's circle code, which a square design never needs.
    // Forced, because `inline` alone is only a hint: at -Os, ESP32's GCC shares
    // one copy from the third call on, and that copy names both. Checked where
    // it happens, by test/xtensa/check_square_boxes.sh.
    if (radius > 0) {
        u8g2gl_draw_rounded_box(display, x, y, width, height, filled, radius);
    } else {
        u8g2gl_draw_square_box(display, x, y, width, height, filled);
    }
}

/**
 * @brief Draw a one-pixel frame on a box: u8g2gl_draw_box() with
 *        `filled = false`.
 *
 * Its corners are rounded when @p radius is above 0 after clamping, and square
 * otherwise, complete in every draw colour. A C++ widget may call it with any
 * radius; nothing has to be set up first.
 *
 * @param display U8G2 display context to draw into, in its current draw colour.
 * @param x       Left edge, in device pixels. May be negative.
 * @param y       Top edge, in device pixels. May be negative.
 * @param width   Width in pixels. `<= 0` draws nothing.
 * @param height  Height in pixels. `<= 0` draws nothing.
 * @param radius  Corner radius in pixels, clamped to `2r <= min(width, height)`
 *                by u8g2gl_coord_corner_radius(); `<= 0` means square corners.
 */
__attribute__((always_inline)) inline void u8g2gl_draw_frame(U8G2& display, int16_t x, int16_t y,
                                                            int16_t width, int16_t height,
                                                            int16_t radius = 0) {
    // Forced for the reason u8g2gl_draw_box() is; here the second call is enough.
    u8g2gl_draw_box(display, x, y, width, height, false, radius);
}

/**
 * @brief Draw a circle outline or filled disc.
 *
 * Matches `src/draw/u8g2gl_circle.xml`: `filled` selects
 * between U8G2's `drawCircle`/`drawDisc`.
 *
 * @param display  U8G2 display context to draw into.
 * @param x        Center X coordinate.
 * @param y        Center Y coordinate.
 * @param radius   Circle radius in pixels. `<= 0` draws nothing.
 * @param filled   Whether the circle is a filled disc or an outline.
 * @param segments Which quadrant(s) to draw.
 */
void u8g2gl_draw_circle(U8G2& display, int16_t x, int16_t y, int16_t radius,
                         bool filled = false,
                         u8g2gl_draw_segment_t segments = U8G2GL_DRAW_SEGMENT_ALL);

/**
 * @brief Draw an ellipse outline or filled ellipse.
 *
 * Matches `src/draw/u8g2gl_ellipse.xml`: `filled` selects
 * between U8G2's `drawEllipse`/`drawFilledEllipse`.
 *
 * @param display  U8G2 display context to draw into.
 * @param x        Center X coordinate.
 * @param y        Center Y coordinate.
 * @param rx       Horizontal radius in pixels. `<= 0` draws nothing.
 * @param ry       Vertical radius in pixels. `<= 0` draws nothing.
 * @param filled   Whether the ellipse is filled or an outline.
 * @param segments Which quadrant(s) to draw.
 */
void u8g2gl_draw_ellipse(U8G2& display, int16_t x, int16_t y, int16_t rx,
                          int16_t ry, bool filled = false,
                          u8g2gl_draw_segment_t segments = U8G2GL_DRAW_SEGMENT_ALL);

/**
 * @brief Draw a horizontal line.
 *
 * Matches `src/draw/u8g2gl_hline.xml`.
 *
 * @param display U8G2 display context to draw into.
 * @param x       Left edge, in device pixels.
 * @param y       Row to draw on.
 * @param width   Length in pixels. `<= 0` draws nothing.
 */
void u8g2gl_draw_hline(U8G2& display, int16_t x, int16_t y, int16_t width);

/**
 * @brief Draw a line between two arbitrary points.
 *
 * Matches `src/draw/u8g2gl_line.xml`. U8G2's `drawLine`
 * accepts endpoints in either order, so there is no "inverted coordinates"
 * case to guard here.
 *
 * The segment is clipped to the display before it reaches U8G2, keeping its
 * slope; a line wholly off the display draws nothing. U8G2's drawLine does not
 * clip, so a negative end point cannot be passed to it wrapped as other
 * primitives' positions are.
 *
 * @param display U8G2 display context to draw into.
 * @param x1      Start X coordinate.
 * @param y1      Start Y coordinate.
 * @param x2      End X coordinate.
 * @param y2      End Y coordinate.
 */
void u8g2gl_draw_line(U8G2& display, int16_t x1, int16_t y1, int16_t x2,
                       int16_t y2);

/**
 * @brief Draw a single pixel.
 *
 * Matches `src/draw/u8g2gl_pixel.xml`.
 *
 * @param display U8G2 display context to draw into.
 * @param x       Pixel X coordinate.
 * @param y       Pixel Y coordinate.
 */
void u8g2gl_draw_pixel(U8G2& display, int16_t x, int16_t y);

/** @brief One corner of a polygon, in pixels from the polygon's own x and y. */
struct u8g2gl_point {
    int16_t x;
    int16_t y;
};

/**
 * @brief A polygon's corners: where they are kept, and how many there are.
 *
 * Made from an array of 3 to 64 corners, which may be `const` and so stay in
 * flash. The array is not copied, so it must outlive the drawing.
 */
class u8g2gl_points {
public:
    /** @brief The most corners a polygon can have. */
    static constexpr uint8_t MAX = 64;

    /** @brief Every corner of an array. */
    template <size_t N>
    constexpr u8g2gl_points(const u8g2gl_point (&corners)[N]) : corners_(corners), count_(static_cast<uint8_t>(N)) {
        static_assert(N >= 3 && N <= MAX, "a polygon has 3 to 64 corners");
    }

    /**
     * @brief The first @p count corners of a list whose length is known only
     *        when it runs. Fewer than 3 draw nothing; more than 64 draw 64.
     */
    constexpr u8g2gl_points(const u8g2gl_point* corners, uint8_t count)
        : corners_(corners), count_(count > MAX ? MAX : count) {}

    constexpr uint8_t count() const { return count_; }
    constexpr const u8g2gl_point& operator[](uint8_t index) const { return corners_[index]; }

private:
    const u8g2gl_point* corners_;
    uint8_t count_;
};

/**
 * @brief Draw a polygon, filled or as an outline.
 *
 * Matches `src/draw/u8g2gl_polygon.xml`. The last corner joins the first. Any
 * shape can be filled, dented or crossing itself; where it crosses itself, a
 * part enclosed twice is left empty. The fill includes the outline, so both
 * cover the same pixels at the edge.
 *
 * @code
 * static const u8g2gl_point ARROW[] = {{0, 0}, {12, 6}, {0, 12}, {4, 6}};
 * u8g2gl_draw_polygon(display, 20, 10, ARROW);
 * @endcode
 *
 * @note U8G2's own drawPolygon() fills only shapes without dents, of up to six
 *       corners, and ignores the rest, so this does not use it.
 *
 * @param display U8G2 display context to draw into.
 * @param x       X coordinate the corners are measured from.
 * @param y       Y coordinate the corners are measured from.
 * @param points  The corners, in order around the shape.
 * @param filled  Whether the polygon is filled, or only its outline drawn.
 *
 * A filled polygon draws its edge twice, so in colour 2 (xor) draw it inside a
 * u8g2gl_invert_scope. It uses 128 bytes of stack, and no other RAM.
 */
void u8g2gl_draw_polygon(U8G2& display, int16_t x, int16_t y,
                         const u8g2gl_points& points, bool filled = true);

/**
 * @brief Draw a triangle, filled or as a three-line outline.
 *
 * Matches `src/draw/u8g2gl_triangle.xml`.
 *
 * @note U8G2 has no unfilled-triangle primitive — `drawTriangle` is always
 *       filled. `filled=false` is therefore composed from three
 *       `drawLine()` calls, one per edge, rather than dispatched to a U8G2
 *       outline primitive that does not exist.
 *
 * @param display U8G2 display context to draw into.
 * @param x0      Vertex 0 X coordinate.
 * @param y0      Vertex 0 Y coordinate.
 * @param x1      Vertex 1 X coordinate.
 * @param y1      Vertex 1 Y coordinate.
 * @param x2      Vertex 2 X coordinate.
 * @param y2      Vertex 2 Y coordinate.
 * @param filled  Whether the triangle is filled (single `drawTriangle` call)
 *                or an outline (three `drawLine` calls between the vertices).
 */
void u8g2gl_draw_triangle(U8G2& display, int16_t x0, int16_t y0, int16_t x1,
                           int16_t y1, int16_t x2, int16_t y2,
                           bool filled = true);

/**
 * @brief Draw a vertical line.
 *
 * Matches `src/draw/u8g2gl_vline.xml`.
 *
 * @param display U8G2 display context to draw into.
 * @param x       Left edge, in device pixels.
 * @param y       Top edge, in device pixels.
 * @param height  Length in pixels. `<= 0` draws nothing.
 */
void u8g2gl_draw_vline(U8G2& display, int16_t x, int16_t y, int16_t height);

#endif // U8G2GL_DRAW_H
