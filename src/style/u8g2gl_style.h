/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/style/u8g2gl_style.h
 * Purpose: The complete visual vocabulary for a 1-bit display. Monochrome
 *          collapses styling to ten properties — there is no colour, no
 *          gradient, no opacity and no shadow to describe — so this is a flat
 *          struct rather than the cascade a colour framework needs. (`truncate`
 *          was once among them; PR-3R WO2 deleted it — [D-19]'s
 *          long_mode="clip" on u8g2gl_label replaces what it did.) `valign`
 *          joined `align` here so a `<style>` can set both; u8g2gl_label and
 *          u8g2gl_glyph read it, as only text-drawing elements read `align`.
 *
 *          A set_mask bitfield records which properties were explicitly set, so
 *          merging a named style over an object's own overrides can tell "set to
 *          the default value" apart from "never set". Without that distinction a
 *          style could not selectively override.
 *
 *          A style is built in one of two ways. The with_*() calls each return
 *          a changed copy and work at compile time, so a `const` style is a
 *          constant in flash. The set_*() calls change a style in place, for
 *          one kept in RAM because the program changes it.
 *
 * Description: The monochrome property set, the per-property set_mask, the
 *              calls that build a style at compile time or change one at run
 *              time, and merge_from(), which composes a style over another
 *
 * Exported Classes:
 * - u8g2gl_style: struct holding the 10 style properties
 *
 *     Setters (each records its property in set_mask):
 *     - set_font(), set_draw_color(), set_invert(), set_padding(), set_border(),
 *       set_radius(), set_align(), set_valign(), set_font_mode(), set_bitmap_mode()
 *
 *     Builders (each returns a copy with one property set; constexpr):
 *     - with_font(), with_draw_color(), with_invert(), with_padding(),
 *       with_border(), with_radius(), with_align(), with_valign(),
 *       with_font_mode(), with_bitmap_mode()
 *
 *     Query:
 *     - has():            Whether a property was explicitly set
 *     - border_or():      The border's width, or an element's own when unset
 *     - get_radius():     The corner radius, which only a radius call can write
 *     - get_rounded_box(): The rounded drawing that came with the radius
 *
 *     Composition:
 *     - merge_from():     Compose another style's set properties over this one,
 *                         optionally leaving some untouched (§10 precedence)
 *     - clear():          Reset every property to unset
 *
 * Exported Types:
 * - u8g2gl_style_prop_t: One bit per property, as set_mask holds them
 * - u8g2gl_rounded_box_fn: A function that draws a box with rounded corners
 *
 * Exported Functions:
 * - u8g2gl_draw_rounded_box(): Declared here for a style to name; draw/u8g2gl_draw.h
 *                              documents it
 */
#ifndef U8G2GL_STYLE_H
#define U8G2GL_STYLE_H

#include "core/u8g2gl_types.h"
#include <cstdint>

class U8G2;
// Declared here as well as in draw/u8g2gl_draw.h, so a style can name it without
// every file that includes a style including the drawing calls.
void u8g2gl_draw_rounded_box(U8G2& display, int16_t x, int16_t y, int16_t width, int16_t height, bool filled,
                             int16_t radius);

// Bitmask for which properties are set in a style
enum u8g2gl_style_prop_t : uint16_t {
    U8G2GL_STYLE_FONT         = (1 << 0),
    U8G2GL_STYLE_DRAW_COLOR   = (1 << 1),
    U8G2GL_STYLE_INVERT       = (1 << 2),
    U8G2GL_STYLE_PADDING      = (1 << 3),
    U8G2GL_STYLE_BORDER       = (1 << 4),
    U8G2GL_STYLE_RADIUS       = (1 << 5),
    U8G2GL_STYLE_ALIGN        = (1 << 6),
    // (1 << 7) was U8G2GL_STYLE_TRUNCATE, deleted by [D-19] — long_mode="clip"
    // on u8g2gl_label replaces it (PR-3R WO2). Bit left unused rather than
    // renumbered so a stale serialized set_mask from before this change reads
    // as harmless noise instead of silently meaning a different property.
    U8G2GL_STYLE_FONT_MODE    = (1 << 8),
    U8G2GL_STYLE_BITMAP_MODE  = (1 << 9),
    U8G2GL_STYLE_VALIGN       = (1 << 10),
};

/** A function that draws a rounded box: u8g2gl_draw_rounded_box()'s signature. */
using u8g2gl_rounded_box_fn = void (*)(U8G2&, int16_t, int16_t, int16_t, int16_t, bool, int16_t);

/**
 * @brief A set of style properties, each either set or left alone.
 *
 * Declare one `const`, built with the with_*() calls, and it is a constant in
 * flash and costs no RAM:
 *
 * @code
 * static constexpr u8g2gl_style alert =
 *     u8g2gl_style().with_font(u8g2_font_7x13B_tf).with_invert(true);
 * ui_main_status.apply_style(alert);
 * @endcode
 *
 * Leave out `const` to keep it in RAM and change it as the program runs. Apply
 * it again after each change, so the element is measured and drawn again:
 *
 * @code
 * static u8g2gl_style level;
 * level.set_invert(volts < 11);
 * ui_main_status.apply_style(level);
 * @endcode
 */
struct u8g2gl_style {
    // Properties — ordered largest-alignment-first (WO6 Finding C) to avoid
    // padding: pointers, then 16-bit fields, then bytes.
    const uint8_t* font = nullptr;        // U8G2 font pointer

private:
    // The drawing a radius needs, kept with the radius rather than in one
    // pointer for the whole program: a style in flash is never run, so it has
    // no moment at which to install anything. Named only by a set radius, so a
    // firmware links U8G2's circle code exactly when a style it keeps has one.
    u8g2gl_rounded_box_fn rounded_box_ = nullptr;

public:
    int16_t padding = 0;

    // Which properties are explicitly set
    uint16_t set_mask = 0;

private:
    // Only set_radius() and merge_from() write it, with rounded_box_: a direct
    // write would quietly draw square corners. A byte holds any radius that
    // changes a drawing: half the shorter side of the box is the most a corner
    // can take, and 255 is half of 510 pixels.
    uint8_t radius_ = 0;

public:
    u8g2gl_color_t draw_color = U8G2GL_COLOR_1;
    u8g2gl_align_t align = U8G2GL_ALIGN_LEFT;
    u8g2gl_valign_t valign = U8G2GL_VALIGN_CENTER;  // Read by u8g2gl_label and u8g2gl_glyph
    u8g2gl_font_mode_t font_mode = U8G2GL_FONT_MODE_SOLID;
    u8g2gl_bitmap_mode_t bitmap_mode = U8G2GL_BITMAP_MODE_SOLID;
    bool invert = false;
    uint8_t border = 0;  // Width in pixels; border_or() for an element with a default of its own

    /** @brief A style that sets nothing. */
    constexpr u8g2gl_style() {}

    // --- Setters: change this style, and mark the property as set ---
    // Each stores the value and records the property's bit in set_mask. The
    // mask is why these are functions: merge_from() must tell "this style sets
    // align to LEFT" from "this style says nothing about align", and LEFT is
    // also the default. Assigning a field directly skips the mask, and the
    // style then says nothing about that property.
    void set_font(const uint8_t* f) {
        font = f;
        mark(U8G2GL_STYLE_FONT);
    }
    void set_draw_color(u8g2gl_color_t c) {
        draw_color = c;
        mark(U8G2GL_STYLE_DRAW_COLOR);
    }
    void set_invert(bool v) {
        invert = v;
        mark(U8G2GL_STYLE_INVERT);
    }
    void set_padding(int16_t p) {
        padding = p;
        mark(U8G2GL_STYLE_PADDING);
    }
    /**
     * @brief Draw a frame on the box, inside its edge.
     *
     * 0 is a value like any other: a style that sets it takes away the frame a
     * button or a progress bar draws by default. A frame of half the box or
     * more fills it.
     *
     * @param width Width in pixels, from 0 to 255; a value outside that is
     *              taken as the nearer end.
     */
    void set_border(int16_t width) {
        border = to_byte(width);
        mark(U8G2GL_STYLE_BORDER);
    }
    /**
     * @brief Round the corners of the box this style draws.
     *
     * A radius above 0 is what links the rounded drawing (U8G2's circle code)
     * into a firmware.
     *
     * @param r Corner radius in pixels, from 0 to 255; a value outside that is
     *          taken as the nearer end. Clamped to the box when it is drawn.
     */
    void set_radius(int16_t r) {
        radius_ = to_byte(r);
        rounded_box_ = rounded_box_for(r);
        mark(U8G2GL_STYLE_RADIUS);
    }
    void set_align(u8g2gl_align_t a) {
        align = a;
        mark(U8G2GL_STYLE_ALIGN);
    }
    void set_valign(u8g2gl_valign_t v) {
        valign = v;
        mark(U8G2GL_STYLE_VALIGN);
    }
    void set_font_mode(u8g2gl_font_mode_t m) {
        font_mode = m;
        mark(U8G2GL_STYLE_FONT_MODE);
    }
    void set_bitmap_mode(u8g2gl_bitmap_mode_t m) {
        bitmap_mode = m;
        mark(U8G2GL_STYLE_BITMAP_MODE);
    }

    // --- Builders: this style with one property set, as a new style ---
    // For a `const` style, whose value must be one expression. C++11 lets a
    // constexpr function be only a return, so each names every field, with its
    // own changed, rather than copying the style and calling the setter.
    constexpr u8g2gl_style with_font(const uint8_t* f) const {
        return u8g2gl_style(
            f, rounded_box_, padding, with_bit(U8G2GL_STYLE_FONT), radius_, draw_color, align, valign,
            font_mode, bitmap_mode, invert, border);
    }
    constexpr u8g2gl_style with_draw_color(u8g2gl_color_t c) const {
        return u8g2gl_style(
            font, rounded_box_, padding, with_bit(U8G2GL_STYLE_DRAW_COLOR), radius_, c, align, valign,
            font_mode, bitmap_mode, invert, border);
    }
    constexpr u8g2gl_style with_invert(bool v) const {
        return u8g2gl_style(
            font, rounded_box_, padding, with_bit(U8G2GL_STYLE_INVERT), radius_, draw_color, align, valign,
            font_mode, bitmap_mode, v, border);
    }
    constexpr u8g2gl_style with_padding(int16_t p) const {
        return u8g2gl_style(
            font, rounded_box_, p, with_bit(U8G2GL_STYLE_PADDING), radius_, draw_color, align, valign,
            font_mode, bitmap_mode, invert, border);
    }
    /** @brief As set_border(): the frame's width in pixels, 0 to 255. */
    constexpr u8g2gl_style with_border(int16_t width) const {
        return u8g2gl_style(
            font, rounded_box_, padding, with_bit(U8G2GL_STYLE_BORDER), radius_, draw_color, align, valign,
            font_mode, bitmap_mode, invert, to_byte(width));
    }
    /** @brief As set_radius(): the corner radius in pixels, 0 to 255. */
    constexpr u8g2gl_style with_radius(int16_t r) const {
        return u8g2gl_style(
            font, rounded_box_for(r), padding, with_bit(U8G2GL_STYLE_RADIUS), to_byte(r), draw_color, align,
            valign, font_mode, bitmap_mode, invert, border);
    }
    constexpr u8g2gl_style with_align(u8g2gl_align_t a) const {
        return u8g2gl_style(
            font, rounded_box_, padding, with_bit(U8G2GL_STYLE_ALIGN), radius_, draw_color, a, valign,
            font_mode, bitmap_mode, invert, border);
    }
    constexpr u8g2gl_style with_valign(u8g2gl_valign_t v) const {
        return u8g2gl_style(
            font, rounded_box_, padding, with_bit(U8G2GL_STYLE_VALIGN), radius_, draw_color, align, v,
            font_mode, bitmap_mode, invert, border);
    }
    constexpr u8g2gl_style with_font_mode(u8g2gl_font_mode_t m) const {
        return u8g2gl_style(
            font, rounded_box_, padding, with_bit(U8G2GL_STYLE_FONT_MODE), radius_, draw_color, align, valign,
            m, bitmap_mode, invert, border);
    }
    constexpr u8g2gl_style with_bitmap_mode(u8g2gl_bitmap_mode_t m) const {
        return u8g2gl_style(
            font, rounded_box_, padding, with_bit(U8G2GL_STYLE_BITMAP_MODE), radius_, draw_color, align, valign,
            font_mode, m, invert, border);
    }

    // --- Query ---
    /** @brief Whether @p prop was explicitly set, even to its default. */
    constexpr bool has(u8g2gl_style_prop_t prop) const {
        return (set_mask & static_cast<uint16_t>(prop)) != 0;
    }

    /**
     * @brief The border's width in pixels, for an element with a frame of its
     *        own: @p unset when the style says nothing about `border`.
     *
     * A style that sets 0 means no frame, which `border` alone cannot tell from
     * one that never mentions it.
     *
     * @param unset The element's own width, 1 for a button and a progress bar.
     */
    constexpr uint8_t border_or(uint8_t unset) const { return has(U8G2GL_STYLE_BORDER) ? border : unset; }

    /** @brief The corner radius in pixels; 0, the default, is square. */
    constexpr int16_t get_radius() const { return radius_; }

    /** @brief The function that draws this style's rounded corners; nullptr
     *         when its radius is 0. */
    constexpr u8g2gl_rounded_box_fn get_rounded_box() const { return rounded_box_; }

    /**
     * @brief Compose @p other's explicitly-set properties over this style.
     *
     * Properties @p other leaves unset do not overwrite. Neither do the
     * properties named in @p keep_mask, whatever @p other says.
     *
     * @param other     Style to merge in.
     * @param keep_mask u8g2gl_style_prop_t bits left untouched; 0 merges all.
     */
    void merge_from(const u8g2gl_style& other, uint16_t keep_mask = 0);

    // --- Reset ---
    /** @brief Forget every property, back to a new style. */
    void clear();

private:
    // Every field, in the order declared: what the with_*() calls return.
    constexpr u8g2gl_style(const uint8_t* new_font, u8g2gl_rounded_box_fn new_rounded_box, int16_t new_padding,
                           uint16_t new_set_mask, uint8_t new_radius, u8g2gl_color_t new_draw_color,
                           u8g2gl_align_t new_align, u8g2gl_valign_t new_valign, u8g2gl_font_mode_t new_font_mode,
                           u8g2gl_bitmap_mode_t new_bitmap_mode, bool new_invert, uint8_t new_border)
        : font(new_font), rounded_box_(new_rounded_box), padding(new_padding),
          set_mask(new_set_mask), radius_(new_radius), draw_color(new_draw_color),
          align(new_align), valign(new_valign), font_mode(new_font_mode),
          bitmap_mode(new_bitmap_mode), invert(new_invert), border(new_border) {}

    // to_byte
    // A width or radius as its byte; a value outside 0 to 255 is taken as the nearer end.
    static constexpr uint8_t to_byte(int16_t v) {
        return static_cast<uint8_t>(v < 0 ? 0 : (v > UINT8_MAX ? UINT8_MAX : v));
    }

    // rounded_box_for
    // The drawing a radius needs; none for a square corner, so nothing links it.
    static constexpr u8g2gl_rounded_box_fn rounded_box_for(int16_t r) {
        return r > 0 ? u8g2gl_draw_rounded_box : nullptr;
    }

    // with_bit
    // set_mask with one more property recorded.
    constexpr uint16_t with_bit(u8g2gl_style_prop_t prop) const {
        return static_cast<uint16_t>(set_mask | static_cast<uint16_t>(prop));
    }

    // mark
    // Records a property as explicitly set.
    void mark(u8g2gl_style_prop_t prop) {
        set_mask = with_bit(prop);
    }
};

// Every named style and every look costs this much flash, or RAM when it is
// not const. Checked on 32-bit targets, where the figure is quoted.
static_assert(sizeof(void*) != 4 || sizeof(u8g2gl_style) == 20, "u8g2gl_style must stay 20 bytes on 32-bit");

#endif // U8G2GL_STYLE_H
