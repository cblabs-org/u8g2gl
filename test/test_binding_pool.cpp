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
 * Purpose: Pins who owns the binding pool (§16). The runtime has none: code
 *          that knows the size, generated ui_init() above all, hands it one
 *          with u8g2gl_set_binding_pool(), and code that binds by hand does it
 *          in a line with U8G2GL_SET_BINDING_POOL(). These tests hold the
 *          runtime to that contract: a bind with no pool is refused and changes
 *          nothing, says why in a debug build, and is safe during static
 *          initialisation; a set pool grants its count and per-object cap; and
 *          every refusal the header documents holds, each of which would
 *          otherwise let a binding land in a pool that can be swapped out from
 *          under it.
 *
 * Description: Linked against the default runtime, which nothing else in this
 *              program configures. Tests run in one process and share the
 *              runtime's one active pool, so each test that sets a pool
 *              destroys its objects and returns to having none before it ends
 *              (leave_no_pool()).
 *
 *              The message for a bind with no pool is an assert, as a subject's
 *              observer overflow is, so a bind with no pool is a death test in a
 *              debug build and a plain return-value check under NDEBUG. ctest
 *              runs whichever the build is; test_binding_pool_release compiles
 *              the runtime with NDEBUG, so the refusal is checked in every run.
 */
#include <gtest/gtest.h>

#include "core/u8g2gl_config.h"
#include "core/u8g2gl_obj.h"
#include "binding/u8g2gl_subject.h"
#include "widgets/label/u8g2gl_label.h"

#include <cstring>

static_assert(U8G2GL_MAX_BINDINGS_PER_OBJ == 8, "the macro's per-object cap is the default 8");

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

// leave_no_pool
// Returns the runtime to having no pool, as the next test expects to find it.
// The objects bound in the set pool must already be destroyed.
void leave_no_pool() {
    ASSERT_TRUE(u8g2gl_set_binding_pool(nullptr, 0, 0));
}

// expect_bind_refused_without_a_pool
// One bind with no pool set: refused, by a message in a debug build.
//   bind — callable () -> bool performing the bind
template <typename Bind>
void expect_bind_refused_without_a_pool(Bind bind) {
#ifdef NDEBUG
    EXPECT_FALSE(bind());
#else
    EXPECT_DEATH(bind(), "no binding pool; call U8G2GL_SET_BINDING_POOL");
#endif
}

// static_object
// An object used during static initialisation, before main() and before any
// pool can have been set: one built by hand at file scope.
struct static_object {
    static_object() {
        // Every scan of the pool runs over none, and so does the destructor's.
        u8g2gl_obj temporary;
        unbound = temporary.get_bound_text_subject() == nullptr;
#ifdef NDEBUG
        refused = !obj.bind_flag_if_eq(&subject, 0, U8G2GL_FLAG_HIDDEN);
#endif
        returned_to_none = u8g2gl_set_binding_pool(nullptr, 0, 0);
    }
    u8g2gl_subject_int subject;
    u8g2gl_obj obj;
    bool unbound = false;
    bool refused = true;
    bool returned_to_none = false;
};
static_object s_during_static_init;

}  // namespace

// --- No pool: what every program starts with ---

TEST(BindingPool, StaticInitialisationWithNoPoolIsSafe) {
    EXPECT_TRUE(s_during_static_init.unbound);
    EXPECT_TRUE(s_during_static_init.refused);
    EXPECT_TRUE(s_during_static_init.returned_to_none);
}

TEST(BindingPool, EveryBindIsRefusedWithNoPool) {
    u8g2gl_subject_int number;
    u8g2gl_subject_bool flag;
    u8g2gl_subject_string_n<8> text;
    u8g2gl_label obj;
    expect_bind_refused_without_a_pool([&] { return obj.bind_text(&number, "%d"); });
    expect_bind_refused_without_a_pool([&] { return obj.bind_text(&text); });
    expect_bind_refused_without_a_pool([&] { return obj.bind_x(&number, 0); });
    expect_bind_refused_without_a_pool([&] { return obj.bind_width(&number); });
    expect_bind_refused_without_a_pool([&] { return obj.bind_flag_if_eq(&number, 0, U8G2GL_FLAG_HIDDEN); });
    expect_bind_refused_without_a_pool([&] { return obj.bind_flag_if_eq(&flag, false, U8G2GL_FLAG_HIDDEN); });
}

#ifdef NDEBUG
TEST(BindingPool, ABindWithNoPoolChangesNeitherObjectNorSubject) {
    // One observer slot: had a refused bind taken it, the add below would fail.
    u8g2gl_subject_int_n<1> subject(7);
    u8g2gl_obj obj;
    obj.set_coords(3, 4, 5, 6);
    obj.clear_dirty();

    EXPECT_FALSE(obj.bind_x(&subject, 0));
    EXPECT_FALSE(obj.bind_text(&subject, "%d"));
    EXPECT_FALSE(obj.bind_flag_if_eq(&subject, 7, U8G2GL_FLAG_HIDDEN));
    subject.set(8);

    EXPECT_EQ(obj.get_x(), 3);
    EXPECT_FALSE(obj.is_hidden());
    EXPECT_FALSE(obj.is_dirty());
    EXPECT_EQ(obj.get_bound_text_subject(), nullptr);
    EXPECT_TRUE(subject.add_observer(nullptr, [](void*) {}));
}
#endif

// --- The one-line helper ---

TEST(BindingPool, TheMacroSetsAPoolOfItsSlotsWithTheDefaultCap) {
    EXPECT_TRUE(U8G2GL_SET_BINDING_POOL(10));
    {
        roomy_int subject;
        u8g2gl_obj a;
        u8g2gl_obj b;
        EXPECT_EQ(bind_up_to(a, subject, 100), U8G2GL_MAX_BINDINGS_PER_OBJ);
        EXPECT_EQ(bind_up_to(b, subject, 100), 10 - U8G2GL_MAX_BINDINGS_PER_OBJ);
    }
    // A second use is a second pool, and the first one set is kept.
    EXPECT_FALSE(U8G2GL_SET_BINDING_POOL(20));
    leave_no_pool();
}

TEST(BindingPool, TheMacroRunAgainFindsItsOwnPool) {
    // As a setup() called twice would: the same line names the same storage.
    for (int run = 0; run < 2; ++run) {
        EXPECT_TRUE(U8G2GL_SET_BINDING_POOL(2));
    }
    leave_no_pool();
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
    leave_no_pool();
}

TEST(BindingPool, TheCapIsThePoolsNotTheDefault) {
    // A cap below the default of 8 is enforced...
    static u8g2gl_binding_slot small_cap[20];
    ASSERT_TRUE(u8g2gl_set_binding_pool(small_cap, 20, 2));
    {
        roomy_int subject;
        u8g2gl_obj obj;
        EXPECT_EQ(bind_up_to(obj, subject, 100), 2);
    }
    leave_no_pool();

    // ...and so is one above it.
    static u8g2gl_binding_slot wide_cap[40];
    ASSERT_TRUE(u8g2gl_set_binding_pool(wide_cap, 40, 30));
    {
        roomy_int subject;
        u8g2gl_obj obj;
        EXPECT_EQ(bind_up_to(obj, subject, 100), 30);
    }
    leave_no_pool();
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
    leave_no_pool();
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
    leave_no_pool();
}

TEST(BindingPool, TakingAPoolResetsEverySlot) {
    // Storage that is not zero: a pool reused, or one declared without static
    // storage. Every slot must start free, or a stale object pointer would be
    // counted against an object, or its slot never handed out.
    static u8g2gl_binding_slot pool[4];
    std::memset(pool, 0xFF, sizeof(pool));
    ASSERT_TRUE(u8g2gl_set_binding_pool(pool, 4, 4));
    {
        roomy_int subject;
        u8g2gl_obj obj;
        EXPECT_EQ(bind_up_to(obj, subject, 100), 4);
    }
    leave_no_pool();
}

// --- Refusals: a pool is never swapped under a live binding ---

TEST(BindingPool, SettingAnotherPoolWhileABindingIsLiveIsRefused) {
    static u8g2gl_binding_slot first[8];
    static u8g2gl_binding_slot second[8];
    ASSERT_TRUE(u8g2gl_set_binding_pool(first, 8, 8));
    {
        roomy_int subject;
        u8g2gl_obj early;
        ASSERT_TRUE(early.bind_flag_if_eq(&subject, 0, U8G2GL_FLAG_HIDDEN));
        EXPECT_FALSE(u8g2gl_set_binding_pool(second, 8, 8));
        // The refusal changed nothing: the binding still works where it is.
        EXPECT_EQ(bind_up_to(early, subject, 100), 7);
    }
    leave_no_pool();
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
    leave_no_pool();

    // With no pool again, another may be set.
    EXPECT_TRUE(u8g2gl_set_binding_pool(second, 50, 8));
    leave_no_pool();
}

TEST(BindingPool, ReturningToNoPoolIsRefusedWhileABindingIsLive) {
    static u8g2gl_binding_slot pool[2];
    ASSERT_TRUE(u8g2gl_set_binding_pool(pool, 2, 2));
    {
        roomy_int subject;
        u8g2gl_obj obj;
        ASSERT_TRUE(obj.bind_flag_if_eq(&subject, 0, U8G2GL_FLAG_HIDDEN));
        EXPECT_FALSE(u8g2gl_set_binding_pool(nullptr, 0, 0));
    }
    leave_no_pool();
    // Already without a pool: returning to that again changes nothing.
    EXPECT_TRUE(u8g2gl_set_binding_pool(nullptr, 0, 0));
}

TEST(BindingPool, AnEmptyPoolIsRefused) {
    static u8g2gl_binding_slot pool[1];
    EXPECT_FALSE(u8g2gl_set_binding_pool(pool, 0, 1));
    // Still no pool: a further set succeeds.
    EXPECT_TRUE(u8g2gl_set_binding_pool(pool, 1, 1));
    leave_no_pool();
}
