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
 *          nothing, says why under U8G2GL_DEBUG, and is safe during static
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
 *              Built twice, so every run of ctest checks both behaviours: in
 *              test_binding_pool_release a bind with no pool, a full one or a
 *              cap reached returns false, a plain check; in
 *              test_binding_pool_debug, whose runtime is compiled with
 *              U8G2GL_DEBUG, each stops with its own message, a death test.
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

// What U8G2GL_DEBUG prints at each limit, with the setting that raises it.
constexpr const char* kCapReached = "per-object binding cap reached; raise U8G2GL_MAX_BINDINGS_PER_OBJ";
constexpr const char* kPoolFull = "binding pool full; set a pool with more slots, U8G2GL_SET_BINDING_POOL";

// expect_grants
// Binds `obj` to `subject` exactly `granted` times, then once more, which must
// be refused, or stopped with a message under U8G2GL_DEBUG.
//   limit — the message for the limit that refuses: kCapReached or kPoolFull
void expect_grants(u8g2gl_obj& obj, roomy_int& subject, int granted, const char* limit) {
    for (int i = 0; i < granted; ++i) {
        ASSERT_TRUE(obj.bind_flag_if_eq(&subject, 0, U8G2GL_FLAG_HIDDEN)) << "binding " << i;
    }
#ifndef U8G2GL_DEBUG
    (void)limit;
    EXPECT_FALSE(obj.bind_flag_if_eq(&subject, 0, U8G2GL_FLAG_HIDDEN));
#else
    EXPECT_DEATH(obj.bind_flag_if_eq(&subject, 0, U8G2GL_FLAG_HIDDEN), limit);
#endif
}

// leave_no_pool
// Returns the runtime to having no pool, as the next test expects to find it.
// The objects bound in the set pool must already be destroyed.
void leave_no_pool() {
    ASSERT_TRUE(u8g2gl_set_binding_pool(nullptr, 0, 0));
}

// expect_bind_refused_without_a_pool
// One bind with no pool set: refused, or stopped with a message under
// U8G2GL_DEBUG.
//   bind — callable () -> bool performing the bind
template <typename Bind>
void expect_bind_refused_without_a_pool(Bind bind) {
#ifndef U8G2GL_DEBUG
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
#ifndef U8G2GL_DEBUG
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

#ifndef U8G2GL_DEBUG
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
        expect_grants(a, subject, U8G2GL_MAX_BINDINGS_PER_OBJ, kCapReached);
        expect_grants(b, subject, 10 - U8G2GL_MAX_BINDINGS_PER_OBJ, kPoolFull);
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
        expect_grants(a, subject, 3, kCapReached);
        expect_grants(b, subject, 2, kPoolFull);  // the pool's last two slots
        u8g2gl_obj c;
        expect_grants(c, subject, 0, kPoolFull);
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
        expect_grants(obj, subject, 2, kCapReached);
    }
    leave_no_pool();

    // ...and so is one above it.
    static u8g2gl_binding_slot wide_cap[40];
    ASSERT_TRUE(u8g2gl_set_binding_pool(wide_cap, 40, 30));
    {
        roomy_int subject;
        u8g2gl_obj obj;
        expect_grants(obj, subject, 30, kCapReached);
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
        expect_grants(obj, subject, 0, kCapReached);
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
        expect_grants(next, subject, 1, kCapReached);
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
        expect_grants(obj, subject, 4, kCapReached);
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
        expect_grants(early, subject, 7, kCapReached);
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
        expect_grants(obj, subject, 6, kCapReached);  // still `first`, count and cap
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
