/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_style.cpp
 * Purpose: Pins u8g2gl_style's set-flag semantics, which is the whole reason
 *          styles can be layered at all. A style records which properties were
 *          *set*, not merely their values, so merging one over another
 *          overwrites only the set ones and an inline attribute can still beat
 *          a named style. Get that wrong and every screen using more than one
 *          style silently renders with the wrong property.
 *
 * Description: The style value type — defaults, the set-flag a setter raises,
 *              setting every property, clear(), the four merge cases (set
 *              over set, set over unset, onto empty, repeated), and valign
 *              through merge_from() and clear_except(). Then applying
 *              styles through u8g2gl_obj: a named style, an inline override
 *              beating it (valign through a focus style too), several styles
 *              stacking in order, and a reported
 *              sizeof for u8g2gl_style and u8g2gl_obj so a footprint change
 *              shows up in the test log ([D-1]'s static-footprint promise).
 */
#include <gtest/gtest.h>
#include <iostream>
#include <string>

#include "core/u8g2gl_types.h"
#include "style/u8g2gl_style.h"
#include "core/u8g2gl_obj.h"

static const uint8_t dummy_font_a[] = { 0x01, 0x02 };
static const uint8_t dummy_font_b[] = { 0x03, 0x04 };

// WO6 Finding C: enums given explicit uint8_t base types and members reordered
// largest-alignment-first should pack u8g2gl_style from 40 B down to ~24 B on
// a 64-bit host (pointer 8 + two int16_t 4 + uint16_t set_mask 2 + four
// uint8_t enums 4 + three bool 3 = 21, padded to 24). Guard against silent
// regrowth.
//
// PR-3R WO2 dropped `truncate` ([D-19]: long_mode="clip" on u8g2gl_label
// replaces it), removing one of the three bools — the packed size does not
// shrink below 24 because the struct was already padded to its 8-byte pointer
// alignment, so one fewer bool still rounds up to the same total.
//
// `valign` joining as a style property (a fifth uint8_t enum) takes one of the
// padding bytes that left: 8 + 4 + 2 + five enums 5 + two bools 2 = 21, still
// padded to 24.
static_assert(sizeof(u8g2gl_style) <= 24,
              "sizeof(u8g2gl_style) grew past the WO6 Finding C packed size; "
              "check member ordering and enum base types");

TEST(Style, DefaultState) {
    u8g2gl_style s;
    EXPECT_EQ(s.set_mask, 0);
    EXPECT_FALSE(s.has(U8G2GL_STYLE_FONT));
    EXPECT_FALSE(s.has(U8G2GL_STYLE_DRAW_COLOR));
    EXPECT_FALSE(s.has(U8G2GL_STYLE_INVERT));
    EXPECT_FALSE(s.has(U8G2GL_STYLE_PADDING));
    EXPECT_FALSE(s.has(U8G2GL_STYLE_BORDER));
    EXPECT_FALSE(s.has(U8G2GL_STYLE_RADIUS));
    EXPECT_FALSE(s.has(U8G2GL_STYLE_ALIGN));
    EXPECT_FALSE(s.has(U8G2GL_STYLE_FONT_MODE));
    EXPECT_FALSE(s.has(U8G2GL_STYLE_BITMAP_MODE));
    EXPECT_FALSE(s.has(U8G2GL_STYLE_VALIGN));
    EXPECT_EQ(s.valign, U8G2GL_VALIGN_CENTER);
}

TEST(Style, SetMarksFlag) {
    u8g2gl_style s;
    s.set_font(dummy_font_a);
    EXPECT_TRUE(s.has(U8G2GL_STYLE_FONT));
    EXPECT_EQ(s.font, dummy_font_a);
    EXPECT_EQ(s.set_mask, U8G2GL_STYLE_FONT);

    // Other properties still unset
    EXPECT_FALSE(s.has(U8G2GL_STYLE_DRAW_COLOR));
    EXPECT_FALSE(s.has(U8G2GL_STYLE_INVERT));
    EXPECT_FALSE(s.has(U8G2GL_STYLE_PADDING));
    EXPECT_FALSE(s.has(U8G2GL_STYLE_BORDER));
    EXPECT_FALSE(s.has(U8G2GL_STYLE_RADIUS));
    EXPECT_FALSE(s.has(U8G2GL_STYLE_ALIGN));
    EXPECT_FALSE(s.has(U8G2GL_STYLE_FONT_MODE));
    EXPECT_FALSE(s.has(U8G2GL_STYLE_BITMAP_MODE));
}

TEST(Style, SetAllProperties) {
    u8g2gl_style s;
    s.set_font(dummy_font_a);
    s.set_draw_color(U8G2GL_COLOR_0);
    s.set_invert(true);
    s.set_padding(4);
    s.set_border(true);
    s.set_radius(3);
    s.set_align(U8G2GL_ALIGN_RIGHT);
    s.set_font_mode(U8G2GL_FONT_MODE_TRANSPARENT);
    s.set_bitmap_mode(U8G2GL_BITMAP_MODE_TRANSPARENT);
    s.set_valign(U8G2GL_VALIGN_BOTTOM);

    uint16_t expected_mask = U8G2GL_STYLE_FONT |
                             U8G2GL_STYLE_DRAW_COLOR |
                             U8G2GL_STYLE_INVERT |
                             U8G2GL_STYLE_PADDING |
                             U8G2GL_STYLE_BORDER |
                             U8G2GL_STYLE_RADIUS |
                             U8G2GL_STYLE_ALIGN |
                             U8G2GL_STYLE_FONT_MODE |
                             U8G2GL_STYLE_BITMAP_MODE |
                             U8G2GL_STYLE_VALIGN;

    EXPECT_EQ(s.set_mask, expected_mask);
    EXPECT_TRUE(s.has(U8G2GL_STYLE_FONT));
    EXPECT_TRUE(s.has(U8G2GL_STYLE_DRAW_COLOR));
    EXPECT_TRUE(s.has(U8G2GL_STYLE_INVERT));
    EXPECT_TRUE(s.has(U8G2GL_STYLE_PADDING));
    EXPECT_TRUE(s.has(U8G2GL_STYLE_BORDER));
    EXPECT_TRUE(s.has(U8G2GL_STYLE_RADIUS));
    EXPECT_TRUE(s.has(U8G2GL_STYLE_ALIGN));
    EXPECT_TRUE(s.has(U8G2GL_STYLE_FONT_MODE));
    EXPECT_TRUE(s.has(U8G2GL_STYLE_BITMAP_MODE));
    EXPECT_TRUE(s.has(U8G2GL_STYLE_VALIGN));

    EXPECT_EQ(s.font, dummy_font_a);
    EXPECT_EQ(s.draw_color, U8G2GL_COLOR_0);
    EXPECT_TRUE(s.invert);
    EXPECT_EQ(s.padding, 4);
    EXPECT_TRUE(s.border);
    EXPECT_EQ(s.get_radius(), 3);
    EXPECT_EQ(s.align, U8G2GL_ALIGN_RIGHT);
    EXPECT_EQ(s.font_mode, U8G2GL_FONT_MODE_TRANSPARENT);
    EXPECT_EQ(s.bitmap_mode, U8G2GL_BITMAP_MODE_TRANSPARENT);
    EXPECT_EQ(s.valign, U8G2GL_VALIGN_BOTTOM);
}

TEST(Style, Clear) {
    u8g2gl_style s;
    s.set_font(dummy_font_a);
    s.set_draw_color(U8G2GL_COLOR_XOR);
    s.set_invert(true);
    s.set_padding(8);
    s.set_valign(U8G2GL_VALIGN_TOP);
    EXPECT_NE(s.set_mask, 0);

    s.clear();
    EXPECT_EQ(s.set_mask, 0);
    EXPECT_EQ(s.font, nullptr);
    EXPECT_EQ(s.draw_color, U8G2GL_COLOR_1);
    EXPECT_FALSE(s.invert);
    EXPECT_EQ(s.padding, 0);
    EXPECT_FALSE(s.border);
    EXPECT_EQ(s.get_radius(), 0);
    EXPECT_EQ(s.align, U8G2GL_ALIGN_LEFT);
    EXPECT_EQ(s.font_mode, U8G2GL_FONT_MODE_SOLID);
    EXPECT_EQ(s.bitmap_mode, U8G2GL_BITMAP_MODE_SOLID);
    EXPECT_EQ(s.valign, U8G2GL_VALIGN_CENTER);
    EXPECT_FALSE(s.has(U8G2GL_STYLE_FONT));
    EXPECT_FALSE(s.has(U8G2GL_STYLE_VALIGN));
}

// valign merges as align does: a style that sets it overwrites, one that does
// not leaves it, and keep_mask protects it.
TEST(Style, MergeHandlesValign) {
    u8g2gl_style base;
    base.set_valign(U8G2GL_VALIGN_TOP);

    u8g2gl_style silent;
    silent.set_align(U8G2GL_ALIGN_RIGHT);
    base.merge_from(silent);
    EXPECT_EQ(base.valign, U8G2GL_VALIGN_TOP);

    u8g2gl_style overlay;
    overlay.set_valign(U8G2GL_VALIGN_BOTTOM);
    base.merge_from(overlay, U8G2GL_STYLE_VALIGN);
    EXPECT_EQ(base.valign, U8G2GL_VALIGN_TOP) << "keep_mask names valign";

    base.merge_from(overlay);
    EXPECT_EQ(base.valign, U8G2GL_VALIGN_BOTTOM);
    EXPECT_TRUE(base.has(U8G2GL_STYLE_VALIGN));

    u8g2gl_style empty;
    empty.merge_from(overlay);
    EXPECT_EQ(empty.set_mask, U8G2GL_STYLE_VALIGN);
    EXPECT_EQ(empty.valign, U8G2GL_VALIGN_BOTTOM);
}

// clear_except() resets valign to its default and drops its bit, unless kept.
TEST(Style, ClearExceptHandlesValign) {
    u8g2gl_style dropped;
    dropped.set_valign(U8G2GL_VALIGN_BOTTOM);
    dropped.set_align(U8G2GL_ALIGN_RIGHT);
    dropped.clear_except(U8G2GL_STYLE_ALIGN);
    EXPECT_EQ(dropped.valign, U8G2GL_VALIGN_CENTER);
    EXPECT_FALSE(dropped.has(U8G2GL_STYLE_VALIGN));
    EXPECT_EQ(dropped.align, U8G2GL_ALIGN_RIGHT);

    u8g2gl_style kept;
    kept.set_valign(U8G2GL_VALIGN_BOTTOM);
    kept.set_align(U8G2GL_ALIGN_RIGHT);
    kept.clear_except(U8G2GL_STYLE_VALIGN);
    EXPECT_EQ(kept.valign, U8G2GL_VALIGN_BOTTOM);
    EXPECT_TRUE(kept.has(U8G2GL_STYLE_VALIGN));
    EXPECT_EQ(kept.align, U8G2GL_ALIGN_LEFT);
    EXPECT_EQ(kept.set_mask, U8G2GL_STYLE_VALIGN);
}

TEST(Style, MergeOverwritesSetProps) {
    u8g2gl_style base;
    base.set_font(dummy_font_a);
    base.set_align(U8G2GL_ALIGN_LEFT);

    u8g2gl_style overlay;
    overlay.set_align(U8G2GL_ALIGN_CENTER);

    base.merge_from(overlay);

    EXPECT_EQ(base.font, dummy_font_a);
    EXPECT_EQ(base.align, U8G2GL_ALIGN_CENTER);
    EXPECT_TRUE(base.has(U8G2GL_STYLE_FONT));
    EXPECT_TRUE(base.has(U8G2GL_STYLE_ALIGN));
}

TEST(Style, MergeDoesNotOverwriteUnsetProps) {
    u8g2gl_style base;
    base.set_font(dummy_font_a);
    base.set_draw_color(U8G2GL_COLOR_1);

    u8g2gl_style overlay;
    overlay.set_font(dummy_font_b); // draw_color NOT set in overlay

    base.merge_from(overlay);

    EXPECT_EQ(base.font, dummy_font_b);
    EXPECT_EQ(base.draw_color, U8G2GL_COLOR_1);
    EXPECT_TRUE(base.has(U8G2GL_STYLE_FONT));
    EXPECT_TRUE(base.has(U8G2GL_STYLE_DRAW_COLOR));
}

TEST(Style, MergeOntoEmpty) {
    u8g2gl_style base; // empty base (set_mask=0)
    u8g2gl_style overlay;
    overlay.set_font(dummy_font_a);

    base.merge_from(overlay);

    EXPECT_EQ(base.font, dummy_font_a);
    EXPECT_EQ(base.set_mask, U8G2GL_STYLE_FONT);
    EXPECT_TRUE(base.has(U8G2GL_STYLE_FONT));
    EXPECT_FALSE(base.has(U8G2GL_STYLE_ALIGN));
}

TEST(Style, MultipleMerges) {
    u8g2gl_style base;
    base.set_font(dummy_font_a);
    base.set_align(U8G2GL_ALIGN_LEFT);

    u8g2gl_style style1;
    style1.set_align(U8G2GL_ALIGN_CENTER);
    style1.set_padding(5);

    u8g2gl_style style2;
    style2.set_align(U8G2GL_ALIGN_RIGHT);
    style2.set_border(true);

    base.merge_from(style1);
    base.merge_from(style2);

    // Last merge wins for overlapping properties (align)
    EXPECT_EQ(base.align, U8G2GL_ALIGN_RIGHT);
    // Non-overlapping properties accumulate
    EXPECT_EQ(base.font, dummy_font_a);
    EXPECT_EQ(base.padding, 5);
    EXPECT_TRUE(base.border);

    EXPECT_TRUE(base.has(U8G2GL_STYLE_FONT));
    EXPECT_TRUE(base.has(U8G2GL_STYLE_ALIGN));
    EXPECT_TRUE(base.has(U8G2GL_STYLE_PADDING));
    EXPECT_TRUE(base.has(U8G2GL_STYLE_BORDER));
    EXPECT_FALSE(base.has(U8G2GL_STYLE_RADIUS));
}

TEST(ObjStyle, ApplyStyle) {
    u8g2gl_obj obj;
    u8g2gl_style s;
    s.set_font(dummy_font_a);
    s.set_align(U8G2GL_ALIGN_CENTER);

    obj.apply_style(s);

    const u8g2gl_style& resolved = obj.get_resolved_style();
    EXPECT_TRUE(resolved.has(U8G2GL_STYLE_FONT));
    EXPECT_TRUE(resolved.has(U8G2GL_STYLE_ALIGN));
    EXPECT_EQ(resolved.font, dummy_font_a);
    EXPECT_EQ(resolved.align, U8G2GL_ALIGN_CENTER);
}

TEST(ObjStyle, InlineOverrideWins) {
    u8g2gl_obj obj;
    u8g2gl_style s;
    s.set_align(U8G2GL_ALIGN_LEFT);

    obj.apply_style(s);
    obj.set_align(U8G2GL_ALIGN_CENTER);

    EXPECT_EQ(obj.get_resolved_style().align, U8G2GL_ALIGN_CENTER);
    EXPECT_TRUE(obj.get_resolved_style().has(U8G2GL_STYLE_ALIGN));
}

// An object's own valign wins over a style's, whichever comes first, and
// survives a focus style that sets valign being applied and taken away.
TEST(ObjStyle, OwnValignWinsOverStyles) {
    u8g2gl_style named;
    named.set_valign(U8G2GL_VALIGN_BOTTOM);

    u8g2gl_obj styled_first;
    styled_first.apply_style(named);
    EXPECT_EQ(styled_first.get_resolved_style().valign, U8G2GL_VALIGN_BOTTOM);
    styled_first.set_valign(U8G2GL_VALIGN_TOP);
    EXPECT_EQ(styled_first.get_resolved_style().valign, U8G2GL_VALIGN_TOP);

    u8g2gl_obj own_first;
    own_first.set_valign(U8G2GL_VALIGN_TOP);
    own_first.apply_style(named);
    EXPECT_EQ(own_first.get_resolved_style().valign, U8G2GL_VALIGN_TOP);

    // A focus style's valign applies to an object without its own, and losing
    // focus restores the base style's.
    u8g2gl_style focus;
    focus.set_valign(U8G2GL_VALIGN_TOP);
    u8g2gl_obj focusable;
    focusable.apply_style(named);
    focusable.set_focused(true, &focus);
    EXPECT_EQ(focusable.get_resolved_style().valign, U8G2GL_VALIGN_TOP);
    focusable.set_focused(false, &focus);
    EXPECT_EQ(focusable.get_resolved_style().valign, U8G2GL_VALIGN_BOTTOM);
}

TEST(ObjStyle, MultipleStylesStack) {
    u8g2gl_obj obj;
    u8g2gl_style base_style;
    base_style.set_font(dummy_font_a);
    base_style.set_align(U8G2GL_ALIGN_LEFT);
    base_style.set_padding(2);

    u8g2gl_style override_style;
    override_style.set_align(U8G2GL_ALIGN_RIGHT);
    override_style.set_border(true);

    obj.apply_style(base_style);
    obj.apply_style(override_style);

    const u8g2gl_style& resolved = obj.get_resolved_style();
    EXPECT_EQ(resolved.font, dummy_font_a);
    EXPECT_EQ(resolved.align, U8G2GL_ALIGN_RIGHT);
    EXPECT_EQ(resolved.padding, 2);
    EXPECT_TRUE(resolved.border);
}

TEST(ObjStyle, SizeUnchanged) {
    std::cout << "[          ] sizeof(u8g2gl_style) = " << sizeof(u8g2gl_style) << " bytes" << std::endl;
    std::cout << "[          ] sizeof(u8g2gl_obj)   = " << sizeof(u8g2gl_obj) << " bytes" << std::endl;
    RecordProperty("sizeof_u8g2gl_style", std::to_string(sizeof(u8g2gl_style)));
    RecordProperty("sizeof_u8g2gl_obj", std::to_string(sizeof(u8g2gl_obj)));
    EXPECT_GT(sizeof(u8g2gl_obj), 24u);
}
