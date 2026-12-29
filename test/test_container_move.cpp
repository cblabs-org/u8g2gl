/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_container_move.cpp
 *
 * Purpose: Proves the coordinate contract of u8g2gl_obj::set_coords(): a
 *          child's position is relative to its container and stays so when the
 *          container moves (§7.2). Positions are stored absolute, so a move has
 *          to carry the container's descendants, and the container origin of
 *          each descendant's position binding, with it. These tests pin every
 *          place a move can happen in hand-written C++, and where the
 *          descendants are found in each: the open scope's tree, the active
 *          screen's, or none.
 *
 * Description: Host tests against the U8G2 stub, on hand-built trees and
 *              screen descriptors laid out as generated code lays them out:
 *              - set_x, set_y and set_coords carry children and nested
 *                containers' contents once each; a resize carries nothing;
 *              - a move from tick() inside ui_handler(), from a setter between
 *                frames (the active screen), and of an object on no tree;
 *              - a bound child keeps its place relative to a moved container,
 *                before and after its subject next changes;
 *              - a container whose own position is bound carries its children
 *                when the subject changes (hand-written only: generated code
 *                refuses children there, §7.2 and Q-16);
 *              - sums clamp into int16_t, and a malformed parent table cannot
 *                loop.
 *              The objects' sizes are pinned by test_sizeof_report.cpp, which
 *              this change leaves unchanged.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstdint>

#include "core/u8g2gl_core.h"
#include "core/u8g2gl_obj.h"
#include "binding/u8g2gl_subject.h"

// These tests bind by hand, so the program supplies the pool, before any test
// runs; the runtime has none (§16).
[[maybe_unused]] static const bool s_binding_pool_set = U8G2GL_SET_BINDING_POOL(16);

namespace {

// A screen of five objects, as generated code declares one: a container at
// (40, 10) holding a child at (45, 12) and a nested container at (42, 20),
// which holds a grandchild at (44, 22); and a sibling at the top level.
struct nested_screen {
    u8g2gl_obj container;
    u8g2gl_obj child;
    u8g2gl_obj inner;
    u8g2gl_obj grandchild;
    u8g2gl_obj sibling;
    std::array<u8g2gl_obj*, 5> objs{{&container, &child, &inner, &grandchild, &sibling}};
    std::array<uint8_t, 5> parents{{U8G2GL_NO_PARENT, 0, 0, 2, U8G2GL_NO_PARENT}};
    u8g2gl_screen_desc screen_desc{};
    u8g2gl_screen screen{screen_desc};

    nested_screen() {
        screen_desc.objs = objs.data();
        screen_desc.parents = parents.data();
        screen_desc.obj_count = static_cast<uint8_t>(objs.size());
        container.set_coords(40, 10, 50, 40);
        child.set_coords(45, 12, 10, 5);
        inner.set_coords(42, 20, 30, 20);
        grandchild.set_coords(44, 22, 8, 4);
        sibling.set_coords(0, 0, 20, 8);
    }
    ~nested_screen() {
        if (u8g2gl_get_active_screen() == &screen) {
            u8g2gl_set_active_screen(nullptr);
        }
    }
};

// Leaves no screen active before and after each test, so a move finds only
// the tree the test gives it.
class ContainerMove : public ::testing::Test {
protected:
    void SetUp() override { u8g2gl_set_active_screen(nullptr); }
    void TearDown() override { u8g2gl_set_active_screen(nullptr); }
};

// --- The three setters, inside a scope ---

TEST_F(ContainerMove, SetXCarriesEveryDescendantOnceAndNoSibling) {
    nested_screen s;
    const u8g2gl_event_scope scope(&s.screen);

    s.container.set_x(50);

    EXPECT_EQ(s.container.get_x(), 50);
    EXPECT_EQ(s.child.get_x(), 55);
    EXPECT_EQ(s.inner.get_x(), 52);
    EXPECT_EQ(s.grandchild.get_x(), 54);  // carried once, not again by `inner`
    EXPECT_EQ(s.sibling.get_x(), 0);
    EXPECT_EQ(s.child.get_y(), 12);       // the other axis is untouched
}

TEST_F(ContainerMove, SetYAndSetCoordsCarryBothAxes) {
    nested_screen s;
    const u8g2gl_event_scope scope(&s.screen);

    s.container.set_y(13);
    EXPECT_EQ(s.child.get_y(), 15);
    EXPECT_EQ(s.grandchild.get_y(), 25);

    s.container.set_coords(30, 3, 50, 40);  // back 20 and up 10, same size
    EXPECT_EQ(s.child.get_x(), 35);
    EXPECT_EQ(s.child.get_y(), 5);
    EXPECT_EQ(s.grandchild.get_x(), 34);
    EXPECT_EQ(s.grandchild.get_y(), 15);
}

TEST_F(ContainerMove, MovingANestedContainerCarriesOnlyItsOwnContents) {
    nested_screen s;
    const u8g2gl_event_scope scope(&s.screen);

    s.inner.set_coords(47, 25, 30, 20);

    EXPECT_EQ(s.grandchild.get_x(), 49);
    EXPECT_EQ(s.grandchild.get_y(), 27);
    EXPECT_EQ(s.child.get_x(), 45);       // a sibling of `inner` stays
    EXPECT_EQ(s.container.get_x(), 40);
}

TEST_F(ContainerMove, AResizeCarriesNothing) {
    nested_screen s;
    const u8g2gl_event_scope scope(&s.screen);

    s.container.set_width(80);
    s.container.set_height(60);
    s.container.set_coords(40, 10, 70, 30);  // same corner, new size

    EXPECT_EQ(s.child.get_x(), 45);
    EXPECT_EQ(s.child.get_y(), 12);
    EXPECT_EQ(s.grandchild.get_x(), 44);
    EXPECT_EQ(s.grandchild.get_y(), 22);
}

TEST_F(ContainerMove, CarriedDescendantsAreMarkedDirty) {
    nested_screen s;
    s.grandchild.clear_dirty();
    const u8g2gl_event_scope scope(&s.screen);

    s.container.set_x(41);

    EXPECT_TRUE(s.grandchild.is_dirty());
}

TEST_F(ContainerMove, NoChildSizeChanges) {
    nested_screen s;
    const u8g2gl_event_scope scope(&s.screen);

    s.container.set_coords(0, 0, 50, 40);

    EXPECT_EQ(s.child.get_width(), 10);
    EXPECT_EQ(s.child.get_height(), 5);
    EXPECT_EQ(s.inner.get_width(), 30);
    EXPECT_EQ(s.inner.get_height(), 20);
}

// --- Where the tree comes from ---

TEST_F(ContainerMove, ASetterBetweenFramesUsesTheActiveScreen) {
    nested_screen s;
    u8g2gl_set_active_screen(&s.screen);

    s.container.set_x(60);  // no scope open: the application's own call

    EXPECT_EQ(s.child.get_x(), 65);
    EXPECT_EQ(s.grandchild.get_x(), 64);
}

TEST_F(ContainerMove, AnOpenScopeWinsOverTheActiveScreen) {
    nested_screen active;
    nested_screen scoped;
    u8g2gl_set_active_screen(&active.screen);
    const u8g2gl_event_scope scope(&scoped.screen);

    scoped.container.set_x(50);  // found in the scope's tree
    active.container.set_x(50);  // not in the scope's tree: moves alone

    EXPECT_EQ(scoped.child.get_x(), 55);
    EXPECT_EQ(active.child.get_x(), 45);
    EXPECT_EQ(active.container.get_x(), 50);
}

TEST_F(ContainerMove, AnObjectOnNoTreeMovesAlone) {
    nested_screen s;  // not active, no scope open

    s.container.set_x(50);

    EXPECT_EQ(s.container.get_x(), 50);
    EXPECT_EQ(s.child.get_x(), 45);
}

TEST_F(ContainerMove, ATreeWithoutAParentTableReadsEachObjectsOwnIndex) {
    u8g2gl_obj container;
    u8g2gl_obj child;
    container.set_coords(10, 10, 20, 20);
    child.set_coords(12, 12, 4, 4);
    child.set_parent_index(0);
    std::array<u8g2gl_obj*, 2> objs{{&container, &child}};
    const u8g2gl_event_scope scope(objs.data(), nullptr, 2);

    container.set_x(20);

    EXPECT_EQ(child.get_x(), 22);
}

// A container whose tick() slides it right one pixel per call, as a layout +
// C++ class's tick() moves a view container.
class sliding_container : public u8g2gl_obj {
public:
    uint32_t tick(uint32_t /*now_ms*/) override {
        set_x(static_cast<int16_t>(get_x() + 1));
        return U8G2GL_IDLE;
    }
};

std::array<u8g2gl_obj*, 2>* g_tick_objs = nullptr;

// A screen tick_fn for the two-object tree in g_tick_objs.
uint32_t tick_two(uint32_t now_ms) {
    for (u8g2gl_obj* obj : *g_tick_objs) {
        obj->tick(now_ms);
    }
    return U8G2GL_IDLE;
}

TEST_F(ContainerMove, AMoveFromTickInsideUiHandlerCarriesTheContents) {
    sliding_container container;
    u8g2gl_obj child;
    container.set_coords(10, 0, 30, 10);
    child.set_coords(12, 2, 5, 5);
    std::array<u8g2gl_obj*, 2> objs{{&container, &child}};
    std::array<uint8_t, 2> parents{{U8G2GL_NO_PARENT, 0}};
    g_tick_objs = &objs;
    u8g2gl_screen_desc screen_desc{};
    u8g2gl_screen screen{screen_desc};
    screen_desc.objs = objs.data();
    screen_desc.parents = parents.data();
    screen_desc.obj_count = 2;
    screen_desc.tick_fn = tick_two;
    u8g2gl_set_active_screen(&screen);
    U8G2 display;

    ui_handler(display);
    ui_handler(display);

    EXPECT_EQ(container.get_x(), 12);
    EXPECT_EQ(child.get_x(), 14);
    u8g2gl_set_active_screen(nullptr);
    g_tick_objs = nullptr;
}

// --- Position bindings ---

TEST_F(ContainerMove, ABoundChildStaysRelativeToAMovedContainer) {
    nested_screen s;
    u8g2gl_subject_int offset;
    offset.set(5);
    ASSERT_TRUE(s.child.bind_x(&offset, 40));  // the container's designed corner
    ASSERT_TRUE(s.child.bind_y(&offset, 10));
    ASSERT_EQ(s.child.get_x(), 45);
    u8g2gl_set_active_screen(&s.screen);

    s.container.set_coords(60, 30, 50, 40);
    EXPECT_EQ(s.child.get_x(), 65);  // carried
    EXPECT_EQ(s.child.get_y(), 35);

    offset.set(7);
    EXPECT_EQ(s.child.get_x(), 67);  // the new value, from the container's new corner
    EXPECT_EQ(s.child.get_y(), 37);
}

TEST_F(ContainerMove, ABoundGrandchildFollowsAnOuterMoveToo) {
    nested_screen s;
    u8g2gl_subject_int offset;
    offset.set(2);
    ASSERT_TRUE(s.grandchild.bind_x(&offset, 42));  // `inner`'s corner
    u8g2gl_set_active_screen(&s.screen);

    s.container.set_x(50);  // inner 42 -> 52
    offset.set(3);

    EXPECT_EQ(s.grandchild.get_x(), 55);
}

TEST_F(ContainerMove, AMovedContainersOwnBindingKeepsItsOrigin) {
    nested_screen s;
    u8g2gl_subject_int offset;
    offset.set(1);
    ASSERT_TRUE(s.inner.bind_x(&offset, 40));  // applied before any tree: inner alone, to 41
    u8g2gl_set_active_screen(&s.screen);
    ASSERT_EQ(s.inner.get_x(), 41);
    ASSERT_EQ(s.grandchild.get_x(), 44);

    offset.set(6);  // inner moves itself: its origin is its container's, unchanged

    EXPECT_EQ(s.inner.get_x(), 46);
    EXPECT_EQ(s.grandchild.get_x(), 49);  // carried by inner's +5
}

TEST_F(ContainerMove, ABoundContainerCarriesItsChildrenWhenItsSubjectChanges) {
    // Hand-written only: generated code refuses children in a container whose
    // position is bound (§7.2, Q-16), but the runtime carries them all the same.
    nested_screen s;
    u8g2gl_subject_int slide;
    slide.set(40);
    ASSERT_TRUE(s.container.bind_x(&slide, 0));
    u8g2gl_set_active_screen(&s.screen);

    slide.set(70);

    EXPECT_EQ(s.container.get_x(), 70);
    EXPECT_EQ(s.child.get_x(), 75);
    EXPECT_EQ(s.grandchild.get_x(), 74);
}

// --- Edges ---

TEST_F(ContainerMove, CarriedPositionsClampIntoInt16) {
    nested_screen s;
    s.child.set_coords(INT16_MAX - 2, 12, 1, 1);
    const u8g2gl_event_scope scope(&s.screen);

    s.container.set_x(140);  // +100

    EXPECT_EQ(s.child.get_x(), INT16_MAX);
}

TEST_F(ContainerMove, AMalformedParentTableCannotLoop) {
    u8g2gl_obj a;
    u8g2gl_obj b;
    std::array<u8g2gl_obj*, 2> objs{{&a, &b}};
    std::array<uint8_t, 2> parents{{1, 1}};  // b is its own parent; a's parent is b
    const u8g2gl_event_scope scope(objs.data(), parents.data(), 2);

    b.set_x(5);  // a descends from b: carried; the cycle at b ends the walk

    EXPECT_EQ(b.get_x(), 5);
    EXPECT_EQ(a.get_x(), 5);
}

}  // namespace
