/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_binding_pool.cpp
 *
 * Purpose: Pins who owns the binding pool (§16). The runtime no longer sizes it
 *          from a build flag: code that knows the size, generated ui_init()
 *          above all, hands it one with u8g2gl_set_binding_pool(), and until
 *          then a 16-slot built-in pool serves hand-written code. These tests
 *          hold the runtime to that contract: the built-in pool's size and
 *          cap, a set pool's count and per-object cap, and every refusal the
 *          header documents, each of which would otherwise let a binding land
 *          in a pool that can be swapped out from under it.
 *
 * Description: Linked against the default runtime, which nothing else in this
 *              program configures. Tests run in one process and share the
 *              runtime's one active pool, so each test that sets a pool
 *              destroys its objects and returns to the built-in pool before it
 *              ends (restore_builtin()), and the built-in pool's test runs on
 *              the pool as the program found it.
 */
#include <gtest/gtest.h>

#include "u8g2gl/u8g2gl_config.h"
#include "u8g2gl/u8g2gl_obj.h"
#include "u8g2gl/u8g2gl_subject.h"

#include <cstring>

static_assert(U8G2GL_BUILTIN_BINDING_SLOTS == 16, "the built-in pool is 16 slots (§16)");
static_assert(U8G2GL_MAX_BINDINGS_PER_OBJ == 8, "the built-in pool's per-object cap is the default 8");

namespace {

// A subject with room for every binding these tests make, so the pool or the
// per-object cap, never the subject's observer capacity, is what refuses.
using roomy_int = u8g2gl_subject_int_n<64>;

// bind_up_to
// Binds `obj` to `subject` until the runtime refuses or `limit` is reached;
// returns how many bindings it was granted.
int bind_up_to(u8g2gl_obj& obj, roomy_int& subject, int limit) {
    int granted = 0;
    while (granted < limit && obj.bind_flag_if_eq(&subject, 0, U8G2GL_FLAG_HIDDEN)) {
        ++granted;
    }
    return granted;
}

// restore_builtin
// Returns the runtime to the built-in pool, as the next test expects to find
// it. The objects bound in the set pool must already be destroyed.
void restore_builtin() {
    ASSERT_TRUE(u8g2gl_set_binding_pool(nullptr, 0, 0));
}

}  // namespace

// --- The built-in pool, before any pool is set ---

TEST(BindingPool, TheBuiltInPoolServesSixteenBindingsBeforeAnyPoolIsSet) {
    // Runs on the pool the program started with: no test leaves another set.
    roomy_int subject;
    u8g2gl_obj a;
    u8g2gl_obj b;
    u8g2gl_obj c;
    // Two objects at the default cap of 8 fill the 16 slots exactly...
    EXPECT_EQ(bind_up_to(a, subject, 100), 8);
    EXPECT_EQ(bind_up_to(b, subject, 100), 8);
    // ...and a third object, under its own cap, finds no slot.
    EXPECT_EQ(bind_up_to(c, subject, 100), 0);
}

// --- A pool the caller sets ---

TEST(BindingPool, ASetPoolGrantsExactlyItsCountAndNoMore) {
    static u8g2gl_binding_slot pool[5];
    ASSERT_TRUE(u8g2gl_set_binding_pool(pool, 5, 3));
    {
        roomy_int subject;
        u8g2gl_obj a;
        u8g2gl_obj b;
        EXPECT_EQ(bind_up_to(a, subject, 100), 3);  // the per-object cap
        EXPECT_EQ(bind_up_to(b, subject, 100), 2);  // the pool's last two slots
        u8g2gl_obj c;
        EXPECT_EQ(bind_up_to(c, subject, 100), 0);  // the pool is full
    }
    restore_builtin();
}

TEST(BindingPool, TheCapIsThePoolsNotTheBuiltInDefault) {
    // A cap below the built-in default of 8 is enforced...
    static u8g2gl_binding_slot small_cap[20];
    ASSERT_TRUE(u8g2gl_set_binding_pool(small_cap, 20, 2));
    {
        roomy_int subject;
        u8g2gl_obj obj;
        EXPECT_EQ(bind_up_to(obj, subject, 100), 2);
    }
    restore_builtin();

    // ...and so is one above it.
    static u8g2gl_binding_slot wide_cap[40];
    ASSERT_TRUE(u8g2gl_set_binding_pool(wide_cap, 40, 30));
    {
        roomy_int subject;
        u8g2gl_obj obj;
        EXPECT_EQ(bind_up_to(obj, subject, 100), 30);
    }
    restore_builtin();
}

TEST(BindingPool, ACapOfZeroRefusesEveryBinding) {
    // What a project with no bindings would hand over, if it handed one over.
    static u8g2gl_binding_slot pool[1];
    ASSERT_TRUE(u8g2gl_set_binding_pool(pool, 1, 0));
    {
        roomy_int subject;
        u8g2gl_obj obj;
        EXPECT_EQ(bind_up_to(obj, subject, 100), 0);
    }
    restore_builtin();
}

TEST(BindingPool, BindingsInASetPoolNotifyAndReleaseTheirSlots) {
    static u8g2gl_binding_slot pool[1];
    ASSERT_TRUE(u8g2gl_set_binding_pool(pool, 1, 1));
    {
        u8g2gl_subject_string_n<16> text;
        text.set("first");
        u8g2gl_obj obj;
        ASSERT_TRUE(obj.bind_text(&text));
        obj.clear_dirty();
        text.set("second");
        // The slot in the caller's storage is a working binding: the change
        // reached the object.
        EXPECT_TRUE(obj.is_dirty());
    }
    {
        // The object above was destroyed, so its one slot is free again.
        roomy_int subject;
        u8g2gl_obj next;
        EXPECT_EQ(bind_up_to(next, subject, 100), 1);
    }
    restore_builtin();
}

TEST(BindingPool, TakingAPoolResetsEverySlot) {
    // Storage that is not zero: a pool reused, or one declared without static
    // storage. Every slot must start inactive, or a stale "active" byte would
    // be counted against an object or never handed out.
    static u8g2gl_binding_slot pool[4];
    std::memset(pool, 0xFF, sizeof(pool));
    ASSERT_TRUE(u8g2gl_set_binding_pool(pool, 4, 4));
    {
        roomy_int subject;
        u8g2gl_obj obj;
        EXPECT_EQ(bind_up_to(obj, subject, 100), 4);
    }
    restore_builtin();
}

// --- Refusals: a pool is never swapped under a live binding ---

TEST(BindingPool, SettingAPoolAfterABindingIsRefused) {
    static u8g2gl_binding_slot pool[8];
    roomy_int subject;
    {
        u8g2gl_obj early;
        ASSERT_TRUE(early.bind_flag_if_eq(&subject, 0, U8G2GL_FLAG_HIDDEN));  // in the built-in pool
        // The built-in pool holds a binding, so it cannot be left.
        EXPECT_FALSE(u8g2gl_set_binding_pool(pool, 8, 8));
        // The refusal changed nothing: the binding still works where it is.
        EXPECT_EQ(bind_up_to(early, subject, 100), 7);
    }
    // Once nothing is bound, the same call succeeds.
    EXPECT_TRUE(u8g2gl_set_binding_pool(pool, 8, 8));
    restore_builtin();
}

TEST(BindingPool, TheFirstPoolSetIsKept) {
    static u8g2gl_binding_slot first[6];
    static u8g2gl_binding_slot second[50];
    ASSERT_TRUE(u8g2gl_set_binding_pool(first, 6, 6));

    // The same pool again is not a conflict: ui_init() may run twice.
    EXPECT_TRUE(u8g2gl_set_binding_pool(first, 6, 6));
    // Another pool, or the same storage with other counts, is refused, so a
    // pool an application set before ui_init() serves the generated bindings.
    EXPECT_FALSE(u8g2gl_set_binding_pool(second, 50, 8));
    EXPECT_FALSE(u8g2gl_set_binding_pool(first, 5, 6));
    EXPECT_FALSE(u8g2gl_set_binding_pool(first, 6, 2));
    {
        roomy_int subject;
        u8g2gl_obj obj;
        EXPECT_EQ(bind_up_to(obj, subject, 100), 6);  // still `first`, count and cap
    }
    restore_builtin();

    // Back on the built-in pool, another pool may be set.
    EXPECT_TRUE(u8g2gl_set_binding_pool(second, 50, 8));
    restore_builtin();
}

TEST(BindingPool, ReturningToTheBuiltInPoolIsRefusedWhileABindingIsLive) {
    static u8g2gl_binding_slot pool[2];
    ASSERT_TRUE(u8g2gl_set_binding_pool(pool, 2, 2));
    {
        roomy_int subject;
        u8g2gl_obj obj;
        ASSERT_TRUE(obj.bind_flag_if_eq(&subject, 0, U8G2GL_FLAG_HIDDEN));
        EXPECT_FALSE(u8g2gl_set_binding_pool(nullptr, 0, 0));
    }
    restore_builtin();
    // Already on the built-in pool: returning to it again changes nothing.
    EXPECT_TRUE(u8g2gl_set_binding_pool(nullptr, 0, 0));
}

TEST(BindingPool, AnEmptyPoolIsRefused) {
    static u8g2gl_binding_slot pool[1];
    EXPECT_FALSE(u8g2gl_set_binding_pool(pool, 0, 1));
    // Still the built-in pool: a further set succeeds.
    EXPECT_TRUE(u8g2gl_set_binding_pool(pool, 1, 1));
    restore_builtin();
}
