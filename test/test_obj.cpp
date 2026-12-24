/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_obj.cpp
 * Purpose: Holds u8g2gl_obj — the base every widget inherits — to the two
 *          contracts the rest of the library assumes without checking. First,
 *          that every mutator which changes what is drawn calls mark_dirty(),
 *          and that one which changes nothing does not: §11.2 gates
 *          sendBuffer() on the frame dirty flag, so a missed mark_dirty()
 *          leaves the display stale on a static screen and works on an animated
 *          one — a defect that has already shipped once (set_hidden(),
 *          set_disabled()). Second, that the flat parent-index hierarchy answers
 *          "am I visible?" and "where may I draw?" correctly, since no widget
 *          walks it itself.
 *
 * Description: Geometry and the per-axis setters, including the [D-20] bound
 *              geometry rules (a bound position adds its container's origin, a
 *              bound size does not, and the sum is clamped rather than each
 *              term); flags, dirty tracking and object size; a mark_dirty()
 *              pair — changed and unchanged — for every setter on the object
 *              and its style; style application; parent index; the default
 *              tick/render lifecycle. Then the hierarchy helpers in
 *              u8g2gl_tree.h (effective visibility, effective clip, rectangle
 *              intersection), the u8g2gl_state_saver RAII guard, and the
 *              partial-refresh tile arithmetic, whose off-display and
 *              non-tile-aligned cases are the ones that produce stale columns.
 */
#include <gtest/gtest.h>
#include <iostream>
#include <string>

#include "core/u8g2gl_types.h"
#include "core/u8g2gl_config.h"
#include "core/u8g2gl_obj.h"
#include "core/u8g2gl_core.h"
#include "core/u8g2gl_tree.h"
#include "core/u8g2gl_state_saver.h"
#include "core/u8g2gl_helpers.h"
#include "U8g2lib.h"

// These tests bind by hand, so the program supplies the pool, before any test
// runs; the runtime has none (§16).
[[maybe_unused]] static const bool s_binding_pool_set = U8G2GL_SET_BINDING_POOL(16);

TEST(Obj, DefaultConstruction) {
    u8g2gl_obj obj;
    EXPECT_EQ(obj.get_x(), 0);
    EXPECT_EQ(obj.get_y(), 0);
    EXPECT_EQ(obj.get_w(), 0);
    EXPECT_EQ(obj.get_h(), 0);
    EXPECT_FALSE(obj.is_hidden());
    EXPECT_FALSE(obj.is_dirty());
    EXPECT_FALSE(obj.is_disabled());
    EXPECT_EQ(obj.get_parent_index(), U8G2GL_NO_PARENT);
}

TEST(Obj, SetCoords) {
    u8g2gl_obj obj;
    obj.set_coords(10, 20, 100, 50);
    EXPECT_EQ(obj.get_x(), 10);
    EXPECT_EQ(obj.get_y(), 20);
    EXPECT_EQ(obj.get_w(), 100);
    EXPECT_EQ(obj.get_h(), 50);
}

TEST(Obj, Flags) {
    u8g2gl_obj obj;
    EXPECT_FALSE(obj.has_flag(U8G2GL_FLAG_HIDDEN));

    obj.set_flag(U8G2GL_FLAG_HIDDEN);
    EXPECT_TRUE(obj.has_flag(U8G2GL_FLAG_HIDDEN));

    obj.clear_flag(U8G2GL_FLAG_HIDDEN);
    EXPECT_FALSE(obj.has_flag(U8G2GL_FLAG_HIDDEN));

    // set_hidden(true) / is_hidden() equivalence
    obj.set_hidden(true);
    EXPECT_TRUE(obj.is_hidden());
    EXPECT_TRUE(obj.has_flag(U8G2GL_FLAG_HIDDEN));
    obj.set_hidden(false);
    EXPECT_FALSE(obj.is_hidden());
    EXPECT_FALSE(obj.has_flag(U8G2GL_FLAG_HIDDEN));

    // set_disabled(true) / is_disabled() equivalence
    obj.set_disabled(true);
    EXPECT_TRUE(obj.is_disabled());
    EXPECT_TRUE(obj.has_flag(U8G2GL_FLAG_DISABLED));
    obj.set_disabled(false);
    EXPECT_FALSE(obj.is_disabled());
    EXPECT_FALSE(obj.has_flag(U8G2GL_FLAG_DISABLED));

    // PR-3R WO1: set_hidden()/set_disabled() above now mark the frame dirty on
    // every actual change (see Obj.SetHiddenMarksDirty / SetDisabledMarksDirty),
    // so DIRTY is left set from those calls. Clear it here — this block is
    // testing that the raw set_flag()/clear_flag() primitives below leave
    // unrelated flags alone, which is a separate question from dirty tracking.
    obj.clear_dirty();

    // Multiple flags independent
    obj.set_flag(U8G2GL_FLAG_HIDDEN);
    obj.set_flag(U8G2GL_FLAG_DISABLED);
    EXPECT_TRUE(obj.has_flag(U8G2GL_FLAG_HIDDEN));
    EXPECT_TRUE(obj.has_flag(U8G2GL_FLAG_DISABLED));
    EXPECT_FALSE(obj.has_flag(U8G2GL_FLAG_DIRTY));

    obj.clear_flag(U8G2GL_FLAG_HIDDEN);
    EXPECT_FALSE(obj.has_flag(U8G2GL_FLAG_HIDDEN));
    EXPECT_TRUE(obj.has_flag(U8G2GL_FLAG_DISABLED));
}

TEST(Obj, DirtyTracking) {
    u8g2gl_obj obj;
    EXPECT_FALSE(obj.is_dirty());

    obj.mark_dirty();
    EXPECT_TRUE(obj.is_dirty());
    EXPECT_TRUE(obj.has_flag(U8G2GL_FLAG_DIRTY));

    obj.clear_dirty();
    EXPECT_FALSE(obj.is_dirty());
    EXPECT_FALSE(obj.has_flag(U8G2GL_FLAG_DIRTY));
}

// --- PR-3R WO1: every mutator that changes what is drawn marks the frame
// dirty. These are the tests whose absence let set_hidden()/set_disabled()
// ship without the call (see docs/decisions and WORKORDER.md for wo1).

TEST(Obj, SetCoordsMarksDirty) {
    u8g2gl_obj obj;
    obj.clear_dirty();
    obj.set_coords(10, 20, 100, 50);
    EXPECT_TRUE(obj.is_dirty());
}

TEST(Obj, SetCoordsUnchangedDoesNotMarkDirty) {
    u8g2gl_obj obj;
    obj.set_coords(10, 20, 100, 50);
    obj.clear_dirty();
    obj.set_coords(10, 20, 100, 50);  // same values — no visible change
    EXPECT_FALSE(obj.is_dirty());
}

TEST(Obj, SetHiddenMarksDirty) {
    u8g2gl_obj obj;
    obj.clear_dirty();
    obj.set_hidden(true);
    EXPECT_TRUE(obj.is_dirty());

    obj.clear_dirty();
    obj.set_hidden(false);
    EXPECT_TRUE(obj.is_dirty());
}

TEST(Obj, SetHiddenUnchangedDoesNotMarkDirty) {
    u8g2gl_obj obj;
    EXPECT_FALSE(obj.is_hidden());
    obj.clear_dirty();
    obj.set_hidden(false);  // already not hidden — no visible change
    EXPECT_FALSE(obj.is_dirty());
}

TEST(Obj, SetDisabledMarksDirty) {
    u8g2gl_obj obj;
    obj.clear_dirty();
    obj.set_disabled(true);
    EXPECT_TRUE(obj.is_dirty());

    obj.clear_dirty();
    obj.set_disabled(false);
    EXPECT_TRUE(obj.is_dirty());
}

TEST(Obj, SetDisabledUnchangedDoesNotMarkDirty) {
    u8g2gl_obj obj;
    EXPECT_FALSE(obj.is_disabled());
    obj.clear_dirty();
    obj.set_disabled(false);  // already not disabled — no visible change
    EXPECT_FALSE(obj.is_dirty());
}

TEST(Obj, PerAxisSettersMarkDirty) {
    u8g2gl_obj obj;

    obj.clear_dirty();
    obj.set_x(5);
    EXPECT_EQ(obj.get_x(), 5);
    EXPECT_TRUE(obj.is_dirty());

    obj.clear_dirty();
    obj.set_y(6);
    EXPECT_EQ(obj.get_y(), 6);
    EXPECT_TRUE(obj.is_dirty());

    obj.clear_dirty();
    obj.set_w(7);
    EXPECT_EQ(obj.get_w(), 7);
    EXPECT_TRUE(obj.is_dirty());

    obj.clear_dirty();
    obj.set_h(8);
    EXPECT_EQ(obj.get_h(), 8);
    EXPECT_TRUE(obj.is_dirty());
}

// --- PR-04 WO3: geometry bindings ([D-20]) ---
// A bound axis must reach the display on a static screen: nothing animates to
// force a frame, so the binding itself has to gate it via the frame dirty flag
// (§11.2). This is the failure mode set_coords() had before PR-3R WO1.
TEST(Obj, BindWidthUpdatesGeometryAndGatesStaticFrame) {
    u8g2gl_screen_desc screen_desc{};
    u8g2gl_screen screen{screen_desc};
    u8g2gl_set_active_screen(&screen);

    u8g2gl_subject_int level;
    level.set(10);
    u8g2gl_obj obj;
    ASSERT_TRUE(obj.bind_width(&level));
    EXPECT_EQ(obj.get_w(), 10);   // current value applied immediately

    screen.dirty = false;
    obj.clear_dirty();
    level.set(42);
    EXPECT_EQ(obj.get_w(), 42);
    EXPECT_TRUE(obj.is_dirty());
    EXPECT_TRUE(screen.dirty);

    // Same value again: no change, no frame.
    screen.dirty = false;
    obj.clear_dirty();
    level.set(42);
    EXPECT_FALSE(screen.dirty);

    u8g2gl_set_active_screen(nullptr);
}

TEST(Obj, BindEachAxisDrivesItsSetter) {
    u8g2gl_subject_int sx, sy, sh;
    u8g2gl_obj obj;
    ASSERT_TRUE(obj.bind_x(&sx, 0));
    ASSERT_TRUE(obj.bind_y(&sy, 0));
    ASSERT_TRUE(obj.bind_height(&sh));
    sx.set(3);
    sy.set(-4);
    sh.set(70000);   // outside int16_t: clamped, not wrapped
    EXPECT_EQ(obj.get_x(), 3);
    EXPECT_EQ(obj.get_y(), -4);
    EXPECT_EQ(obj.get_h(), INT16_MAX);
    EXPECT_FALSE(obj.bind_x(nullptr, 0));
}

// --- Bound positions are container-relative (§7.2, [D-20] amendment, WO10b) ---

TEST(Obj, BoundPositionAddsTheContainerOrigin) {
    // A child of a container at (40, 30) bound to 5 is at 45; the generator
    // emits the container's absolute origin as bind_x's literal.
    u8g2gl_subject_int offset(5);
    u8g2gl_subject_int drop(2);
    u8g2gl_obj child;
    ASSERT_TRUE(child.bind_x(&offset, 40));
    ASSERT_TRUE(child.bind_y(&drop, 30));
    EXPECT_EQ(child.get_x(), 45);
    EXPECT_EQ(child.get_y(), 32);

    // The origin stays with the binding: every later value is relative too.
    offset.set(-7);
    EXPECT_EQ(child.get_x(), 33);
    drop.set(0);
    EXPECT_EQ(child.get_y(), 30);
}

TEST(Obj, ScreenLevelBoundPositionIsItsValue) {
    u8g2gl_subject_int x(5);
    u8g2gl_obj obj;
    ASSERT_TRUE(obj.bind_x(&x, 0));
    EXPECT_EQ(obj.get_x(), 5);
}

TEST(Obj, BoundPositionClampsTheSumNotEachTerm) {
    u8g2gl_subject_int v(0);
    u8g2gl_obj obj;

    // A value outside int16_t that the origin brings back inside: clamping the
    // value first would give 32767 - 10000 = 22767; the sum is 30000.
    v.set(40000);
    ASSERT_TRUE(obj.bind_x(&v, -10000));
    EXPECT_EQ(obj.get_x(), 30000);
    v.set(-40000);
    u8g2gl_obj low;
    ASSERT_TRUE(low.bind_x(&v, 10000));
    EXPECT_EQ(low.get_x(), -30000);

    // Sums past each edge pin at it, never wrap.
    u8g2gl_subject_int w(1);
    u8g2gl_obj high;
    ASSERT_TRUE(high.bind_x(&w, INT16_MAX));
    EXPECT_EQ(high.get_x(), INT16_MAX);
    w.set(-1);
    u8g2gl_obj under;
    ASSERT_TRUE(under.bind_y(&w, INT16_MIN));
    EXPECT_EQ(under.get_y(), INT16_MIN);

    // And at the int32_t extremes, where a naive 32-bit sum would overflow.
    u8g2gl_subject_int extreme(INT32_MAX);
    u8g2gl_obj top;
    ASSERT_TRUE(top.bind_x(&extreme, INT16_MIN));
    EXPECT_EQ(top.get_x(), INT16_MAX);
    extreme.set(INT32_MIN);
    EXPECT_EQ(top.get_x(), INT16_MIN);
    u8g2gl_subject_int bottom_value(INT32_MIN);
    u8g2gl_obj bottom;
    ASSERT_TRUE(bottom.bind_y(&bottom_value, INT16_MAX));
    EXPECT_EQ(bottom.get_y(), INT16_MIN);
}

TEST(Obj, BoundSizeTakesNoOrigin) {
    // A width is a length: it is not moved by any container.
    u8g2gl_subject_int width(12);
    u8g2gl_obj obj;
    obj.set_coords(40, 0, 1, 1);
    ASSERT_TRUE(obj.bind_width(&width));
    EXPECT_EQ(obj.get_w(), 12);
}

TEST(Obj, PerAxisSettersUnchangedDoNotMarkDirty) {
    u8g2gl_obj obj;
    obj.set_coords(1, 2, 3, 4);
    obj.clear_dirty();

    obj.set_x(1);
    obj.set_y(2);
    obj.set_w(3);
    obj.set_h(4);
    EXPECT_FALSE(obj.is_dirty());
}

// --- PR-3R WO2: the style delegations, apply_style() and set_parent_index()
// had the identical mark_dirty() omission WO1 fixed for geometry and flags —
// surfaced by the Chief Architect after WO1 (see PROJECT.md) and folded into
// WO2 because it already edits this delegation block to delete set_truncate().
// Same change-guard pattern as above: mark dirty only on an actual change.

static const uint8_t s_font_a[] = { 0x01, 0x02 };
static const uint8_t s_font_b[] = { 0x03, 0x04 };

TEST(Obj, SetFontMarksDirty) {
    u8g2gl_obj obj;
    obj.clear_dirty();
    obj.set_font(s_font_a);
    EXPECT_TRUE(obj.is_dirty());
}

TEST(Obj, SetFontUnchangedDoesNotMarkDirty) {
    u8g2gl_obj obj;
    obj.set_font(s_font_a);
    obj.clear_dirty();
    obj.set_font(s_font_a);  // same pointer — no visible change
    EXPECT_FALSE(obj.is_dirty());
}

TEST(Obj, SetDrawColorMarksDirty) {
    u8g2gl_obj obj;
    obj.clear_dirty();
    obj.set_draw_color(U8G2GL_COLOR_0);
    EXPECT_TRUE(obj.is_dirty());
}

TEST(Obj, SetDrawColorUnchangedDoesNotMarkDirty) {
    u8g2gl_obj obj;
    // A fresh object's draw_color equals the default (U8G2GL_COLOR_1) without
    // ever being explicitly set, so the first call is a real change to the
    // mask even though the value matches — establish it, then repeat.
    obj.set_draw_color(U8G2GL_COLOR_1);
    obj.clear_dirty();
    obj.set_draw_color(U8G2GL_COLOR_1);  // already explicitly set — no change
    EXPECT_FALSE(obj.is_dirty());
}

TEST(Obj, SetInvertMarksDirty) {
    u8g2gl_obj obj;
    obj.clear_dirty();
    obj.set_invert(true);
    EXPECT_TRUE(obj.is_dirty());
}

TEST(Obj, SetInvertUnchangedDoesNotMarkDirty) {
    u8g2gl_obj obj;
    obj.set_invert(false);  // establish explicit state before guarding
    obj.clear_dirty();
    obj.set_invert(false);  // already explicitly set — no change
    EXPECT_FALSE(obj.is_dirty());
}

TEST(Obj, SetPaddingMarksDirty) {
    u8g2gl_obj obj;
    obj.clear_dirty();
    obj.set_padding(4);
    EXPECT_TRUE(obj.is_dirty());
}

TEST(Obj, SetPaddingUnchangedDoesNotMarkDirty) {
    u8g2gl_obj obj;
    obj.set_padding(0);  // establish explicit state before guarding
    obj.clear_dirty();
    obj.set_padding(0);  // already explicitly set — no change
    EXPECT_FALSE(obj.is_dirty());
}

TEST(Obj, SetBorderMarksDirty) {
    u8g2gl_obj obj;
    obj.clear_dirty();
    obj.set_border(true);
    EXPECT_TRUE(obj.is_dirty());
}

TEST(Obj, SetBorderUnchangedDoesNotMarkDirty) {
    u8g2gl_obj obj;
    obj.set_border(false);  // establish explicit state before guarding
    obj.clear_dirty();
    obj.set_border(false);  // already explicitly set — no change
    EXPECT_FALSE(obj.is_dirty());
}

TEST(Obj, SetRadiusMarksDirty) {
    u8g2gl_obj obj;
    obj.clear_dirty();
    obj.set_radius(3);
    EXPECT_TRUE(obj.is_dirty());
}

TEST(Obj, SetRadiusUnchangedDoesNotMarkDirty) {
    u8g2gl_obj obj;
    obj.set_radius(0);  // establish explicit state before guarding
    obj.clear_dirty();
    obj.set_radius(0);  // already explicitly set — no change
    EXPECT_FALSE(obj.is_dirty());
}

TEST(Obj, SetAlignMarksDirty) {
    u8g2gl_obj obj;
    obj.clear_dirty();
    obj.set_align(U8G2GL_ALIGN_CENTER);
    EXPECT_TRUE(obj.is_dirty());
}

TEST(Obj, SetAlignUnchangedDoesNotMarkDirty) {
    u8g2gl_obj obj;
    obj.set_align(U8G2GL_ALIGN_LEFT);  // establish explicit state before guarding
    obj.clear_dirty();
    obj.set_align(U8G2GL_ALIGN_LEFT);  // already explicitly set — no change
    EXPECT_FALSE(obj.is_dirty());
}

// The value alone equalling the default is NOT enough to skip the guard: a
// fresh object's align equals U8G2GL_ALIGN_LEFT without ever being set, and
// u8g2gl_button's render() (and the label's moved scroll-render path) branch
// on style_.has(U8G2GL_STYLE_ALIGN) to tell "explicitly LEFT" apart from
// "unset" — see u8g2gl_obj.cpp's set_align() for the defect this test guards
// against (Button.RenderAlignmentOverride caught it during WO2).
TEST(Obj, SetAlignFirstCallMarksDirtyEvenAtDefaultValue) {
    u8g2gl_obj obj;
    EXPECT_FALSE(obj.get_resolved_style().has(U8G2GL_STYLE_ALIGN));
    obj.clear_dirty();
    obj.set_align(U8G2GL_ALIGN_LEFT);  // matches the default value, but is new
    EXPECT_TRUE(obj.is_dirty());
    EXPECT_TRUE(obj.get_resolved_style().has(U8G2GL_STYLE_ALIGN));
}

TEST(Obj, SetFontModeMarksDirty) {
    u8g2gl_obj obj;
    obj.clear_dirty();
    obj.set_font_mode(U8G2GL_FONT_MODE_TRANSPARENT);
    EXPECT_TRUE(obj.is_dirty());
}

TEST(Obj, SetFontModeUnchangedDoesNotMarkDirty) {
    u8g2gl_obj obj;
    obj.set_font_mode(U8G2GL_FONT_MODE_SOLID);  // establish explicit state first
    obj.clear_dirty();
    obj.set_font_mode(U8G2GL_FONT_MODE_SOLID);  // already explicitly set — no change
    EXPECT_FALSE(obj.is_dirty());
}

TEST(Obj, SetBitmapModeMarksDirty) {
    u8g2gl_obj obj;
    obj.clear_dirty();
    obj.set_bitmap_mode(U8G2GL_BITMAP_MODE_TRANSPARENT);
    EXPECT_TRUE(obj.is_dirty());
}

TEST(Obj, SetBitmapModeUnchangedDoesNotMarkDirty) {
    u8g2gl_obj obj;
    obj.set_bitmap_mode(U8G2GL_BITMAP_MODE_SOLID);  // establish explicit state first
    obj.clear_dirty();
    obj.set_bitmap_mode(U8G2GL_BITMAP_MODE_SOLID);  // already explicitly set — no change
    EXPECT_FALSE(obj.is_dirty());
}

TEST(Obj, ApplyStyleMarksDirty) {
    u8g2gl_obj obj;
    u8g2gl_style s;
    s.set_font(s_font_a);
    s.set_align(U8G2GL_ALIGN_CENTER);

    obj.clear_dirty();
    obj.apply_style(s);
    EXPECT_TRUE(obj.is_dirty());
}

TEST(Obj, ApplyStyleUnchangedDoesNotMarkDirty) {
    u8g2gl_obj obj;
    u8g2gl_style s;
    s.set_font(s_font_a);
    obj.apply_style(s);
    obj.clear_dirty();

    // Applying the identical style again changes nothing the resolved style
    // reports — merge_from() re-copies the same values, so no repaint is due.
    obj.apply_style(s);
    EXPECT_FALSE(obj.is_dirty());
}

TEST(Obj, ApplyStyleSecondDifferentStyleMarksDirty) {
    u8g2gl_obj obj;
    u8g2gl_style base;
    base.set_font(s_font_a);
    obj.apply_style(base);
    obj.clear_dirty();

    u8g2gl_style overlay;
    overlay.set_font(s_font_b);
    obj.apply_style(overlay);
    EXPECT_TRUE(obj.is_dirty());
}

TEST(Obj, SetParentIndexMarksDirty) {
    u8g2gl_obj obj;
    obj.clear_dirty();
    obj.set_parent_index(3);
    EXPECT_TRUE(obj.is_dirty());
}

TEST(Obj, SetParentIndexUnchangedDoesNotMarkDirty) {
    u8g2gl_obj obj;
    obj.set_parent_index(3);
    obj.clear_dirty();
    obj.set_parent_index(3);  // same index — no visible change
    EXPECT_FALSE(obj.is_dirty());
}

TEST(Obj, TickReturnsIdle) {
    u8g2gl_obj obj;
    EXPECT_EQ(obj.tick(0), U8G2GL_IDLE);
    EXPECT_EQ(obj.tick(12345), U8G2GL_IDLE);
}

TEST(Obj, SizeOf) {
    std::cout << "[          ] sizeof(u8g2gl_obj) = " << sizeof(u8g2gl_obj) << " bytes" << std::endl;
    RecordProperty("sizeof_u8g2gl_obj", std::to_string(sizeof(u8g2gl_obj)));
    // Size increased from 24B base due to embedded u8g2gl_style member (WO4)
    EXPECT_LE(sizeof(u8g2gl_obj), 64u);
}

TEST(Obj, ParentIndex) {
    u8g2gl_obj obj;
    EXPECT_EQ(obj.get_parent_index(), U8G2GL_NO_PARENT);
    obj.set_parent_index(3);
    EXPECT_EQ(obj.get_parent_index(), 3);
}

TEST(Obj, DefaultRenderAndAnimationUpdate) {
    u8g2gl_obj obj;
    U8G2 display;
    // Default render and animation update should execute cleanly without error
    obj.render(display);
    obj.render_animation_update(display, 100);
}

TEST(Tree, EffectiveVisibility) {
    u8g2gl_obj a;
    u8g2gl_obj b;
    u8g2gl_obj c;
    a.set_parent_index(U8G2GL_NO_PARENT);
    b.set_parent_index(0);
    c.set_parent_index(1);

    const u8g2gl_obj* const objs[] = { &a, &b, &c };
    const uint8_t parents[] = { U8G2GL_NO_PARENT, 0, 1 };

    // All visible -> C is effectively visible
    EXPECT_TRUE(u8g2gl_is_effectively_visible(objs, parents, 2));
    EXPECT_TRUE(u8g2gl_is_effectively_visible(objs, parents, 1));
    EXPECT_TRUE(u8g2gl_is_effectively_visible(objs, parents, 0));

    // Hide A -> C becomes effectively invisible
    a.set_hidden(true);
    EXPECT_FALSE(u8g2gl_is_effectively_visible(objs, parents, 2));
    EXPECT_FALSE(u8g2gl_is_effectively_visible(objs, parents, 1));
    EXPECT_FALSE(u8g2gl_is_effectively_visible(objs, parents, 0));

    // Hide B -> C invisible, A still visible
    a.set_hidden(false);
    b.set_hidden(true);
    EXPECT_FALSE(u8g2gl_is_effectively_visible(objs, parents, 2));
    EXPECT_FALSE(u8g2gl_is_effectively_visible(objs, parents, 1));
    EXPECT_TRUE(u8g2gl_is_effectively_visible(objs, parents, 0));

    // Hide C only -> C invisible, B and A visible
    b.set_hidden(false);
    c.set_hidden(true);
    EXPECT_FALSE(u8g2gl_is_effectively_visible(objs, parents, 2));
    EXPECT_TRUE(u8g2gl_is_effectively_visible(objs, parents, 1));
    EXPECT_TRUE(u8g2gl_is_effectively_visible(objs, parents, 0));

    // Parents nullptr fallback uses obj's internal parent_index
    c.set_hidden(false);
    EXPECT_TRUE(u8g2gl_is_effectively_visible(objs, nullptr, 2));
    a.set_hidden(true);
    EXPECT_FALSE(u8g2gl_is_effectively_visible(objs, nullptr, 2));
}

TEST(Tree, EffectiveClip) {
    u8g2gl_obj parent;
    u8g2gl_obj child;
    parent.set_coords(10, 10, 100, 50);
    parent.set_parent_index(U8G2GL_NO_PARENT);
    child.set_coords(20, 20, 80, 30);
    child.set_parent_index(0);

    const u8g2gl_obj* const objs[] = { &parent, &child };
    const uint8_t parents[] = { U8G2GL_NO_PARENT, 0 };

    // Parent at (10,10,100,50), child at (20,20,80,30)
    // Effective clip of child = intersection = (20,20,80,30)
    u8g2gl_rect clip1 = u8g2gl_effective_clip(objs, parents, 1);
    EXPECT_EQ(clip1.x, 20);
    EXPECT_EQ(clip1.y, 20);
    EXPECT_EQ(clip1.w, 80);
    EXPECT_EQ(clip1.h, 30);

    // Parent at (10,10,50,30), child at (40,20,80,30)
    // Effective clip width shrinks to fit parent's right edge
    parent.set_coords(10, 10, 50, 30);
    child.set_coords(40, 20, 80, 30);
    u8g2gl_rect clip2 = u8g2gl_effective_clip(objs, parents, 1);
    EXPECT_EQ(clip2.x, 40);
    EXPECT_EQ(clip2.y, 20);
    EXPECT_EQ(clip2.w, 20);
    EXPECT_EQ(clip2.h, 20);
}

TEST(Tree, RectIntersect) {
    // Two overlapping rects -> correct intersection
    u8g2gl_rect r1{10, 10, 30, 40};
    u8g2gl_rect r2{20, 15, 40, 20};
    u8g2gl_rect res = u8g2gl_rect_intersect(r1, r2);
    EXPECT_EQ(res.x, 20);
    EXPECT_EQ(res.y, 15);
    EXPECT_EQ(res.w, 20);
    EXPECT_EQ(res.h, 20);

    // Non-overlapping rects -> w or h <= 0
    u8g2gl_rect r3{0, 0, 10, 10};
    u8g2gl_rect r4{20, 20, 10, 10};
    u8g2gl_rect non_overlap = u8g2gl_rect_intersect(r3, r4);
    EXPECT_TRUE(non_overlap.w <= 0 || non_overlap.h <= 0);

    // Completely zero/negative initial rectangle
    u8g2gl_rect r_empty{0, 0, 0, 0};
    u8g2gl_rect res_empty = u8g2gl_rect_intersect(r1, r_empty);
    EXPECT_TRUE(res_empty.w <= 0 || res_empty.h <= 0);
}

TEST(StateSaver, SavesAndRestores) {
    U8G2 display;
    const uint8_t font1 = 1;
    const uint8_t font2 = 2;
    display.setDrawColor(1);
    display.setFont(&font1);
    display.setFontMode(1);
    display.setBitmapMode(1);
    display.setFontPosBaseline();
    display.setFontDirection(2);
    display.setFontRefHeightExtendedText();

    {
        u8g2gl_state_saver saver(display);

        // Established on construction: box-top positioning, reference height over
        // every glyph, direction 0.
        EXPECT_TRUE(display.getU8g2()->font_calc_vref == u8g2gl_font_calc_vref_box_top);
        EXPECT_EQ(display.getU8g2()->font_height_mode, U8G2_FONT_HEIGHT_MODE_ALL);
        EXPECT_EQ(display.getU8g2()->font_decode.dir, 0);
        // Captured but not established: the widget's style sets these.
        EXPECT_EQ(display.getDrawColor(), 1);
        EXPECT_EQ(display.getU8g2()->font, &font1);

        display.setDrawColor(2);
        display.setFont(&font2);
        display.setFontMode(0);
        display.setBitmapMode(0);
        display.setFontPosCenter();
        display.setFontDirection(1);
        display.setFontRefHeightText();
        EXPECT_EQ(display.getDrawColor(), 2);
        EXPECT_EQ(display.getU8g2()->font, &font2);
    }

    EXPECT_EQ(display.getDrawColor(), 1);
    EXPECT_EQ(display.getU8g2()->font, &font1);
    EXPECT_EQ(display.getU8g2()->font_decode.is_transparent, 1);
    EXPECT_EQ(display.getU8g2()->bitmap_transparency, 1);
    EXPECT_TRUE(display.getU8g2()->font_calc_vref == u8g2_font_calc_vref_font);
    EXPECT_EQ(display.getU8g2()->font_decode.dir, 2);
    EXPECT_EQ(display.getU8g2()->font_height_mode, U8G2_FONT_HEIGHT_MODE_XTEXT);
}

// Each height-mode setter recomputes U8G2's reference heights from the font
// current at the call (u8g2_UpdateRefHeight(), u8g2_font.c), so the caller's
// mode must go back after the caller's font, not before.
TEST(StateSaver, HeightModeIsRestoredAfterTheFont) {
    U8G2 display;
    const uint8_t caller_font = 1;
    const uint8_t widget_font = 2;
    display.setFont(&caller_font);
    const int before = display.call_log_count;

    {
        u8g2gl_state_saver saver(display);
        display.setFont(&widget_font);
    }

    int set_font_at = -1;
    int set_mode_at = -1;
    for (int i = before; i < display.call_log_count; ++i) {
        const std::string op = display.call_log[i].op;
        if (op == "setFont" && display.call_log[i].pointer == &caller_font) set_font_at = i;
        if (op == "setFontRefHeightText") set_mode_at = i;
    }
    ASSERT_GE(set_font_at, 0) << "the caller's font was not restored";
    ASSERT_GE(set_mode_at, 0) << "the caller's height mode was not restored";
    EXPECT_GT(set_mode_at, set_font_at);
    EXPECT_EQ(display.getU8g2()->font_height_mode, U8G2_FONT_HEIGHT_MODE_TEXT);
}

// Compare first: a caller already in the framework's mode costs no setter call
// on either side of the render, and an unknown mode value comes back verbatim.
TEST(StateSaver, HeightModeIsSetOnlyWhenItDiffers) {
    U8G2 display;
    display.setFontRefHeightAll();
    const int before = display.call_log_count;
    {
        u8g2gl_state_saver saver(display);
    }
    for (int i = before; i < display.call_log_count; ++i) {
        EXPECT_NE(std::string(display.call_log[i].op).rfind("setFontRefHeight", 0), 0u)
            << display.call_log[i].op << " at call " << i;
    }

    display.getU8g2()->font_height_mode = 7;
    {
        u8g2gl_state_saver saver(display);
        EXPECT_EQ(display.getU8g2()->font_height_mode, U8G2_FONT_HEIGHT_MODE_ALL);
    }
    EXPECT_EQ(display.getU8g2()->font_height_mode, 7);
}

// A null font must come back without setFont(nullptr): real u8g2_SetFont()
// reads the font header of any pointer it has not seen, and 0 is no header.
// The stub cannot crash, so the check is that the call is never made.
TEST(StateSaver, NullFontIsWrittenBackWithoutSetFont) {
    U8G2 display;
    const uint8_t font = 1;
    ASSERT_EQ(display.getU8g2()->font, nullptr);

    {
        u8g2gl_state_saver saver(display);
        display.setFont(&font);
    }

    EXPECT_EQ(display.getU8g2()->font, nullptr);
    for (int i = 0; i < display.call_log_count; ++i) {
        const u8g2_stub_call& call = display.call_log[i];
        EXPECT_FALSE(std::string(call.op) == "setFont" && call.pointer == nullptr)
            << "setFont(nullptr) at call " << i;
    }
}

TEST(PartialRefresh, TileAligned) {
    U8G2 display;
    u8g2gl_partial_refresh(display, 0, 0, 16, 16);
    EXPECT_EQ(display.update_display_area_count, 1);
    EXPECT_EQ(display.last_tx, 0);
    EXPECT_EQ(display.last_ty, 0);
    EXPECT_EQ(display.last_tw, 2);
    EXPECT_EQ(display.last_th, 2);
}

TEST(PartialRefresh, NegativeOriginRefreshesOnlyVisiblePart) {
    U8G2 display;
    // Pixels -12..7 by -10..5: only 0..7 by 0..5 is on the display, one tile.
    // Tile arithmetic on the raw origin would give tx = -1, which U8G2's
    // uint8_t tile argument receives as 255 (WO4c).
    u8g2gl_partial_refresh(display, -12, -10, 20, 16);
    EXPECT_EQ(display.update_display_area_count, 1);
    EXPECT_EQ(display.last_tx, 0);
    EXPECT_EQ(display.last_ty, 0);
    EXPECT_EQ(display.last_tw, 1);
    EXPECT_EQ(display.last_th, 1);
}

TEST(PartialRefresh, WhollyOffDisplayRefreshesNothing) {
    U8G2 display;
    u8g2gl_partial_refresh(display, -16, 0, 16, 8);
    EXPECT_EQ(display.update_display_area_count, 0);
}

TEST(PartialRefresh, NonAligned) {
    U8G2 display;
    // x=6, y=0, w=12, h=8 -> tx=0, tw=((6%8)+12+7)/8 = 3 (covers tiles 0,1,2)
    // This is the case the naive formula gets wrong (spec §11.4)
    u8g2gl_partial_refresh(display, 6, 0, 12, 8);
    EXPECT_EQ(display.update_display_area_count, 1);
    EXPECT_EQ(display.last_tx, 0);
    EXPECT_EQ(display.last_ty, 0);
    EXPECT_EQ(display.last_tw, 3);
    EXPECT_EQ(display.last_th, 1);
}
