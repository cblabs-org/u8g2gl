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
 * Description: The style value type: defaults, the set-flag a setter raises,
 *              setting every property, a style the compiler builds, clear(),
 *              the four merge cases (set over set, set over unset, onto empty,
 *              repeated) and valign through merge_from(). Then an element's
 *              three styles: the look, the applied style over it, replaced
 *              and cleared; a variable one changed in place and applied again;
 *              the focus style over both, and through leaving a screen and
 *              coming back; two resolved styles held at once; that a
 *              temporary is refused; and a reported sizeof for u8g2gl_style
 *              and u8g2gl_obj so a footprint change shows in the test log.
 */
#include <gtest/gtest.h>
#include <iostream>
#include <string>
#include <type_traits>
#include <utility>

#include "core/u8g2gl_types.h"
#include "style/u8g2gl_style.h"
#include "core/u8g2gl_obj.h"
#include "styled.h"

static const uint8_t dummy_font_a[] = { 0x01, 0x02 };
static const uint8_t dummy_font_b[] = { 0x03, 0x04 };

// The members run largest alignment first, so nothing is lost to padding: two
// pointers, two int16_t, a uint16_t, a uint8_t, five byte enums, two bools. That is
// 20 bytes on a 32-bit target (u8g2gl_style.h asserts it) and 32 here.
static_assert(sizeof(u8g2gl_style) <= 32, "sizeof(u8g2gl_style) grew: check member order and enum base types");

// Usable by the compiler, so a const style is flash and nothing runs at boot.
constexpr u8g2gl_style kBuilt = u8g2gl_style()
                                    .with_font(dummy_font_a)
                                    .with_draw_color(U8G2GL_COLOR_0)
                                    .with_invert(true)
                                    .with_padding(4)
                                    .with_border(true)
                                    .with_radius(3)
                                    .with_align(U8G2GL_ALIGN_RIGHT)
                                    .with_valign(U8G2GL_VALIGN_BOTTOM)
                                    .with_font_mode(U8G2GL_FONT_MODE_TRANSPARENT)
                                    .with_bitmap_mode(U8G2GL_BITMAP_MODE_TRANSPARENT);
static_assert(kBuilt.font == dummy_font_a && kBuilt.draw_color == U8G2GL_COLOR_0 && kBuilt.invert &&
              kBuilt.padding == 4 && kBuilt.border && kBuilt.get_radius() == 3 && kBuilt.align == U8G2GL_ALIGN_RIGHT &&
              kBuilt.valign == U8G2GL_VALIGN_BOTTOM && kBuilt.font_mode == U8G2GL_FONT_MODE_TRANSPARENT &&
              kBuilt.bitmap_mode == U8G2GL_BITMAP_MODE_TRANSPARENT);
// A radius carries the function that draws it; no radius, or 0, carries none.
static_assert(kBuilt.get_rounded_box() != nullptr);
static_assert(u8g2gl_style().with_border(true).get_rounded_box() == nullptr);
static_assert(u8g2gl_style().with_radius(0).get_rounded_box() == nullptr);
static_assert(u8g2gl_style().with_radius(0).has(U8G2GL_STYLE_RADIUS));

// A temporary would be gone before the element is drawn, so neither call takes
// one; a style with a name of its own does. Asked of the compiler here.
template <typename Obj, typename Style, typename = void>
struct applies : std::false_type {};
template <typename Obj, typename Style>
struct applies<Obj, Style, std::void_t<decltype(std::declval<Obj&>().apply_style(std::declval<Style>()))>> : std::true_type {};
template <typename Obj, typename Style, typename = void>
struct looks : std::false_type {};
template <typename Obj, typename Style>
struct looks<Obj, Style, std::void_t<decltype(std::declval<Obj&>().set_look(std::declval<Style>()))>> : std::true_type {};
static_assert(applies<u8g2gl_obj, const u8g2gl_style&>::value && applies<u8g2gl_obj, u8g2gl_style&>::value);
static_assert(!applies<u8g2gl_obj, u8g2gl_style>::value && !applies<u8g2gl_obj, const u8g2gl_style>::value);
static_assert(looks<u8g2gl_obj, const u8g2gl_style&>::value && !looks<u8g2gl_obj, u8g2gl_style>::value);

TEST(Style, BuiltByTheCompilerEqualsSetOneByOne) {
    u8g2gl_style s;
    s.set_font(dummy_font_a);
    s.set_draw_color(U8G2GL_COLOR_0);
    s.set_invert(true);
    s.set_padding(4);
    s.set_border(true);
    s.set_radius(3);
    s.set_align(U8G2GL_ALIGN_RIGHT);
    s.set_valign(U8G2GL_VALIGN_BOTTOM);
    s.set_font_mode(U8G2GL_FONT_MODE_TRANSPARENT);
    s.set_bitmap_mode(U8G2GL_BITMAP_MODE_TRANSPARENT);
    EXPECT_EQ(s.set_mask, kBuilt.set_mask);
    EXPECT_EQ(s.get_rounded_box(), kBuilt.get_rounded_box());
    EXPECT_EQ(s.get_radius(), kBuilt.get_radius());
    EXPECT_EQ(s.valign, kBuilt.valign);
}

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

    const u8g2gl_style resolved = obj.get_resolved_style();
    EXPECT_TRUE(resolved.has(U8G2GL_STYLE_FONT));
    EXPECT_TRUE(resolved.has(U8G2GL_STYLE_ALIGN));
    EXPECT_EQ(resolved.font, dummy_font_a);
    EXPECT_EQ(resolved.align, U8G2GL_ALIGN_CENTER);
}

// The applied style goes over the look, property by property, and comes off.
TEST(ObjStyle, AppliedStyleGoesOverTheLookAndComesOff) {
    static constexpr u8g2gl_style look =
        u8g2gl_style().with_font(dummy_font_a).with_align(U8G2GL_ALIGN_LEFT).with_padding(2);
    static constexpr u8g2gl_style alert = u8g2gl_style().with_align(U8G2GL_ALIGN_RIGHT).with_border(true);
    u8g2gl_obj obj;
    obj.set_look(look);
    obj.apply_style(alert);
    EXPECT_EQ(obj.get_resolved_style().font, dummy_font_a);
    EXPECT_EQ(obj.get_resolved_style().align, U8G2GL_ALIGN_RIGHT);
    EXPECT_EQ(obj.get_resolved_style().padding, 2);
    EXPECT_TRUE(obj.get_resolved_style().border);

    obj.clear_dirty();
    obj.clear_style();
    EXPECT_TRUE(obj.is_dirty());
    EXPECT_EQ(obj.get_resolved_style().align, U8G2GL_ALIGN_LEFT);
    EXPECT_FALSE(obj.get_resolved_style().border);

    obj.clear_dirty();
    obj.clear_style();  // nothing applied: nothing to redraw
    EXPECT_FALSE(obj.is_dirty());
}

// One applied style at a time: the second replaces the first, wholly.
TEST(ObjStyle, ASecondAppliedStyleReplacesTheFirst) {
    static constexpr u8g2gl_style first = u8g2gl_style().with_font(dummy_font_a).with_padding(2);
    static constexpr u8g2gl_style second = u8g2gl_style().with_border(true);
    u8g2gl_obj obj;
    obj.apply_style(first);
    obj.apply_style(second);
    EXPECT_EQ(obj.get_resolved_style().set_mask, U8G2GL_STYLE_BORDER);
}

// The same pointer with new values: a variable style applied again redraws.
TEST(ObjStyle, AChangedVariableStyleAppliedAgainRedraws) {
    u8g2gl_style mine;
    mine.set_padding(1);
    u8g2gl_obj obj;
    obj.apply_style(mine);
    obj.clear_dirty();
    mine.set_padding(3);
    obj.apply_style(mine);
    EXPECT_TRUE(obj.is_dirty());
    EXPECT_EQ(obj.get_resolved_style().padding, 3);

    // Also when the second call sees it through a const reference.
    const u8g2gl_style& view = mine;
    obj.clear_dirty();
    mine.set_padding(5);
    obj.apply_style(view);
    EXPECT_TRUE(obj.is_dirty());
}

// Two answers held at once are two answers: neither is a shared scratch copy.
TEST(ObjStyle, TwoResolvedStylesHeldAtOnceAreIndependent) {
    static constexpr u8g2gl_style look = u8g2gl_style().with_padding(1);
    static constexpr u8g2gl_style left = u8g2gl_style().with_align(U8G2GL_ALIGN_CENTER);
    static constexpr u8g2gl_style right = u8g2gl_style().with_align(U8G2GL_ALIGN_RIGHT);
    u8g2gl_obj a;
    u8g2gl_obj b;
    a.set_look(look);
    b.set_look(look);
    a.apply_style(left);
    b.apply_style(right);
    const u8g2gl_style& of_a = a.get_resolved_style();
    const u8g2gl_style& of_b = b.get_resolved_style();
    EXPECT_EQ(of_a.align, U8G2GL_ALIGN_CENTER);
    EXPECT_EQ(of_b.align, U8G2GL_ALIGN_RIGHT);
    a.clear_style();
    EXPECT_EQ(of_a.align, U8G2GL_ALIGN_CENTER);
    EXPECT_EQ(of_b.padding, 1);
}

// The focus style goes over both, only while focused, and nothing is left behind.
TEST(ObjStyle, FocusStyleGoesOverTheAppliedStyleOnlyWhileFocused) {
    static constexpr u8g2gl_style look = u8g2gl_style().with_valign(U8G2GL_VALIGN_BOTTOM).with_padding(1);
    static constexpr u8g2gl_style applied = u8g2gl_style().with_valign(U8G2GL_VALIGN_CENTER).with_border(true);
    static constexpr u8g2gl_style focus = u8g2gl_style().with_valign(U8G2GL_VALIGN_TOP);
    u8g2gl_obj obj;
    obj.set_look(look);
    obj.apply_style(applied);
    {
        const alone_in_focus focused(obj, &focus);
        EXPECT_EQ(obj.get_resolved_style().valign, U8G2GL_VALIGN_TOP);
        EXPECT_TRUE(obj.get_resolved_style().border);
        obj.clear_style();
        EXPECT_EQ(obj.get_resolved_style().valign, U8G2GL_VALIGN_TOP);
    }
    EXPECT_EQ(obj.get_resolved_style().valign, U8G2GL_VALIGN_BOTTOM);
}

// A screen left while an element has focus, then returned to: no element of it
// shows focus while it is away, whichever screen is read meanwhile, and the
// style is back with the focus.
TEST(ObjStyle, FocusStyleFollowsLeavingAScreenAndComingBack) {
    static constexpr u8g2gl_style first_focus = u8g2gl_style().with_padding(3);
    static constexpr u8g2gl_style second_focus = u8g2gl_style().with_padding(7);
    u8g2gl_obj here, there;
    u8g2gl_obj* const here_objs[] = {&here};
    u8g2gl_obj* const there_objs[] = {&there};
    const uint8_t parents[] = {U8G2GL_NO_PARENT};
    const u8g2gl_focus_stop here_ring[] = {{&first_focus, 0}};
    const u8g2gl_focus_stop there_ring[] = {{&second_focus, 0}};
    const u8g2gl_screen_input here_input(here_ring, 1, false);
    const u8g2gl_screen_input there_input(there_ring, 1, false);
    const u8g2gl_screen_desc here_desc{here_objs, parents, 1, nullptr, nullptr, nullptr, nullptr, nullptr, &here_input};
    const u8g2gl_screen_desc there_desc{there_objs, parents, 1, nullptr, nullptr, nullptr, nullptr, nullptr, &there_input};
    u8g2gl_screen here_screen(here_desc);
    u8g2gl_screen there_screen(there_desc);

    u8g2gl_set_active_screen(&here_screen);
    EXPECT_EQ(here.get_resolved_style().padding, 3);
    EXPECT_EQ(there.get_resolved_style().padding, 0);
    u8g2gl_screen_load(&there_screen);
    EXPECT_EQ(here.get_resolved_style().padding, 0);
    EXPECT_EQ(there.get_resolved_style().padding, 7);
    ASSERT_TRUE(u8g2gl_screen_back());
    EXPECT_EQ(here.get_resolved_style().padding, 3);
    EXPECT_EQ(there.get_resolved_style().padding, 0);
    u8g2gl_set_active_screen(nullptr);
    EXPECT_EQ(here.get_resolved_style().padding, 0);
}

TEST(ObjStyle, SizeUnchanged) {
    std::cout << "[          ] sizeof(u8g2gl_style) = " << sizeof(u8g2gl_style) << " bytes" << std::endl;
    std::cout << "[          ] sizeof(u8g2gl_obj)   = " << sizeof(u8g2gl_obj) << " bytes" << std::endl;
    RecordProperty("sizeof_u8g2gl_style", std::to_string(sizeof(u8g2gl_style)));
    RecordProperty("sizeof_u8g2gl_obj", std::to_string(sizeof(u8g2gl_obj)));
    EXPECT_GT(sizeof(u8g2gl_obj), 24u);
}
