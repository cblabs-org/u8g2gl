/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_binding.cpp
 *
 * Purpose: Pins the binding capacity invariant the generator counts against
 *          ([D-21], PR-04 WO2): every object binding method, on a successful
 *          first call, consumes exactly one slot of the shared binding pool and
 *          exactly one observer slot on its subject — and when either is
 *          exhausted it fails having consumed neither. If a method consumed
 *          two of either, generated capacities would be silently too small;
 *          if a failure leaked one, capacity would drain without a trace.
 *
 * Description: One templated check, run once per binding method (base object
 *              text and flag bindings, clock bind_time, progress bar and switch
 *              bind_value). Capacity is measured from outside, by counting how
 *              many further registrations succeed, so the test needs no access
 *              to the pool's internals.
 *
 *              Built twice, against a runtime with U8G2GL_DEBUG and one
 *              without. With it a full subject stops the program (an overflow
 *              means a sizing bug, §13), so each deliberate overflow here is a
 *              death test; without it, a plain return-value check. The same
 *              holds for a binding past the per-object cap. Also, what several
 *              conditions on one flag mean.
 */
#include <gtest/gtest.h>
#include "core/u8g2gl_config.h"
#include "core/u8g2gl_obj.h"
#include "widgets/clock/u8g2gl_clock.h"
#include "widgets/progress_bar/u8g2gl_progress_bar.h"
#include "widgets/checkbox/u8g2gl_checkbox.h"
#include "widgets/list/u8g2gl_list.h"
#include "widgets/radio/u8g2gl_radio.h"
#include "widgets/selector/u8g2gl_selector.h"
#include "widgets/gauge/u8g2gl_gauge.h"
#include "widgets/progress_bar/u8g2gl_range_bar.h"
#include "widgets/slider/u8g2gl_slider.h"
#include "widgets/spinbox/u8g2gl_spinbox.h"
#include "widgets/switch/u8g2gl_switch.h"

// These tests bind by hand, so the program supplies the pool, before any test
// runs; the runtime has none (§16).
[[maybe_unused]] static const bool s_binding_pool_set = U8G2GL_SET_BINDING_POOL(16);

namespace {

// Observer capacity of every subject under test. Two, not one: with a capacity
// of one, "consumed one" and "consumed two" both leave no free slot and cannot
// be told apart.
constexpr uint8_t kSubjectCapacity = 2;

void noop_cb(void* /*user_data*/) {}

// expect_free_observers
// Asserts a subject has exactly `expected` free observer slots: that many
// registrations succeed and the next one overflows. Destructive: the subject is
// full afterwards.
//   subject  — any u8g2gl subject type
//   expected — free slots the subject should have
template <typename Subject>
void expect_free_observers(Subject& subject, int expected) {
    for (int i = 0; i < expected; ++i) {
        ASSERT_TRUE(subject.add_observer(nullptr, noop_cb)) << "free observer " << i;
    }
#ifndef U8G2GL_DEBUG
    EXPECT_FALSE(subject.add_observer(nullptr, noop_cb));
#else
    EXPECT_DEATH(subject.add_observer(nullptr, noop_cb), "observer pool overflow");
#endif
}

// expect_refused_at_cap
// One bind of an object that is at its per-object cap: refused, or stopped with
// a message under U8G2GL_DEBUG.
//   bind — callable () -> bool performing the bind
template <typename Bind>
void expect_refused_at_cap(Bind bind) {
#ifndef U8G2GL_DEBUG
    EXPECT_FALSE(bind());
#else
    EXPECT_DEATH(bind(), "per-object binding cap reached");
#endif
}

// expect_remaining_slots
// Asserts the pool will grant this object exactly `expected` more bindings, by
// filling it with flag bindings. Destructive: the object is at its binding cap
// afterwards.
//   obj      — the object whose pool allowance is measured
//   expected — bindings it should still be granted
void expect_remaining_slots(u8g2gl_obj& obj, int expected) {
    // One more observer than the cap, so the per-object cap — not the filler's
    // observer capacity — is always what refuses the last bind.
    //
    // Static so it outlives the function call: the obj destructor (WO1) now
    // calls remove_observer() on every bound subject, so filler must still be
    // alive when obj is destroyed by the caller. A stack-local filler would be
    // destroyed at function return while obj still holds bindings into it —
    // use-after-free on Linux, silent on macOS by accident.
    static u8g2gl_subject_int_n<U8G2GL_MAX_BINDINGS_PER_OBJ + 1> filler;
    for (int i = 0; i < expected; ++i) {
        ASSERT_TRUE(obj.bind_flag_if_eq(&filler, 0, U8G2GL_FLAG_HIDDEN)) << "free slot " << i;
    }
    expect_refused_at_cap([&] { return obj.bind_flag_if_eq(&filler, 0, U8G2GL_FLAG_HIDDEN); });
}

// expect_one_slot_one_observer
// Runs the three halves of the invariant for one binding method.
//   Obj     — the object type the method lives on
//   Subject — a subject type of capacity kSubjectCapacity the method accepts
//   bind    — callable (Obj&, Subject&) -> bool performing the binding
template <typename Obj, typename Subject, typename Bind>
void expect_one_slot_one_observer(Bind bind) {
    // --- Step 1: Success consumes exactly one slot and one observer ---
    {
        Subject subject;
        Obj obj;
        ASSERT_TRUE(bind(obj, subject));
        expect_free_observers(subject, kSubjectCapacity - 1);
        expect_remaining_slots(obj, U8G2GL_MAX_BINDINGS_PER_OBJ - 1);
    }

    // --- Step 2: A full subject fails without leaking a pool slot ---
    // Under U8G2GL_DEBUG the subject's overflow stops the program first, by
    // design; the rollback this checks is what firmware gets.
    {
        Subject subject;
        Obj obj;
        for (int i = 0; i < kSubjectCapacity; ++i) {
            ASSERT_TRUE(subject.add_observer(nullptr, noop_cb));
        }
#ifndef U8G2GL_DEBUG
        EXPECT_FALSE(bind(obj, subject));
        expect_remaining_slots(obj, U8G2GL_MAX_BINDINGS_PER_OBJ);
#else
        EXPECT_DEATH(bind(obj, subject), "observer pool overflow");
#endif
    }

    // --- Step 3: An exhausted pool allowance fails without taking an observer ---
    {
        Subject subject;
        Obj obj;
        expect_remaining_slots(obj, U8G2GL_MAX_BINDINGS_PER_OBJ);   // fills it
        expect_refused_at_cap([&] { return bind(obj, subject); });
        expect_free_observers(subject, kSubjectCapacity);
    }
}

using int_subject = u8g2gl_subject_int_n<kSubjectCapacity>;
using bool_subject = u8g2gl_subject_bool_n<kSubjectCapacity>;
using time_subject = u8g2gl_subject_time_n<kSubjectCapacity>;
using string_subject = u8g2gl_subject_string_n<8, kSubjectCapacity>;

}  // namespace

// Self-check: every assertion below rests on the two measuring helpers, so
// prove they report real capacity rather than passing vacuously.
TEST(BindingInvariant, HelpersMeasureCapacity) {
    int_subject subject;
    expect_free_observers(subject, kSubjectCapacity);

    u8g2gl_obj obj;
    expect_remaining_slots(obj, U8G2GL_MAX_BINDINGS_PER_OBJ);
    expect_remaining_slots(obj, 0);
}

TEST(BindingInvariant, BindTextInt) {
    expect_one_slot_one_observer<u8g2gl_obj, int_subject>(
        [](u8g2gl_obj& o, int_subject& s) { return o.bind_text(&s, "%d"); });
}

TEST(BindingInvariant, BindTextString) {
    expect_one_slot_one_observer<u8g2gl_obj, string_subject>(
        [](u8g2gl_obj& o, string_subject& s) { return o.bind_text(&s); });
}

TEST(BindingInvariant, BindFlagIfEqInt) {
    expect_one_slot_one_observer<u8g2gl_obj, int_subject>(
        [](u8g2gl_obj& o, int_subject& s) { return o.bind_flag_if_eq(&s, 0, U8G2GL_FLAG_HIDDEN); });
}

TEST(BindingInvariant, BindFlagIfNotEqInt) {
    expect_one_slot_one_observer<u8g2gl_obj, int_subject>(
        [](u8g2gl_obj& o, int_subject& s) { return o.bind_flag_if_not_eq(&s, 0, U8G2GL_FLAG_HIDDEN); });
}

TEST(BindingInvariant, BindFlagIfGt) {
    expect_one_slot_one_observer<u8g2gl_obj, int_subject>(
        [](u8g2gl_obj& o, int_subject& s) { return o.bind_flag_if_gt(&s, 0, U8G2GL_FLAG_HIDDEN); });
}

TEST(BindingInvariant, BindFlagIfLt) {
    expect_one_slot_one_observer<u8g2gl_obj, int_subject>(
        [](u8g2gl_obj& o, int_subject& s) { return o.bind_flag_if_lt(&s, 0, U8G2GL_FLAG_HIDDEN); });
}

TEST(BindingInvariant, BindFlagIfEqBoolBoolRef) {
    expect_one_slot_one_observer<u8g2gl_obj, bool_subject>(
        [](u8g2gl_obj& o, bool_subject& s) { return o.bind_flag_if_eq(&s, false, U8G2GL_FLAG_HIDDEN); });
}

TEST(BindingInvariant, BindFlagIfNotEqBoolBoolRef) {
    expect_one_slot_one_observer<u8g2gl_obj, bool_subject>(
        [](u8g2gl_obj& o, bool_subject& s) { return o.bind_flag_if_not_eq(&s, false, U8G2GL_FLAG_HIDDEN); });
}

// [D-20] geometry bindings (PR-04 WO3).
TEST(BindingInvariant, BindX) {
    expect_one_slot_one_observer<u8g2gl_obj, int_subject>(
        [](u8g2gl_obj& o, int_subject& s) { return o.bind_x(&s, 0); });
}

TEST(BindingInvariant, BindY) {
    expect_one_slot_one_observer<u8g2gl_obj, int_subject>(
        [](u8g2gl_obj& o, int_subject& s) { return o.bind_y(&s, 0); });
}

TEST(BindingInvariant, BindWidth) {
    expect_one_slot_one_observer<u8g2gl_obj, int_subject>(
        [](u8g2gl_obj& o, int_subject& s) { return o.bind_width(&s); });
}

TEST(BindingInvariant, BindHeight) {
    expect_one_slot_one_observer<u8g2gl_obj, int_subject>(
        [](u8g2gl_obj& o, int_subject& s) { return o.bind_height(&s); });
}

TEST(BindingInvariant, ClockBindTime) {
    expect_one_slot_one_observer<u8g2gl_clock, time_subject>(
        [](u8g2gl_clock& o, time_subject& s) { return o.bind_time(&s); });
}

TEST(BindingInvariant, ProgressBarBindValue) {
    expect_one_slot_one_observer<u8g2gl_progress_bar, int_subject>(
        [](u8g2gl_progress_bar& o, int_subject& s) { return o.bind_value(&s); });
}

TEST(BindingInvariant, SwitchBindValue) {
    expect_one_slot_one_observer<u8g2gl_switch, bool_subject>(
        [](u8g2gl_switch& o, bool_subject& s) { return o.bind_value(&s); });
}

TEST(BindingInvariant, CheckboxBindValue) {
    expect_one_slot_one_observer<u8g2gl_checkbox, bool_subject>(
        [](u8g2gl_checkbox& o, bool_subject& s) { return o.bind_value(&s); });
}

TEST(BindingInvariant, RadioSelectorAndListBindValue) {
    expect_one_slot_one_observer<u8g2gl_radio, int_subject>(
        [](u8g2gl_radio& o, int_subject& s) { return o.bind_value(&s); });
    expect_one_slot_one_observer<u8g2gl_selector, int_subject>(
        [](u8g2gl_selector& o, int_subject& s) { return o.bind_value(&s); });
    expect_one_slot_one_observer<u8g2gl_list, int_subject>(
        [](u8g2gl_list& o, int_subject& s) { return o.bind_value(&s); });
}

TEST(BindingInvariant, SliderAndSpinboxBindValue) {
    expect_one_slot_one_observer<u8g2gl_slider, int_subject>(
        [](u8g2gl_slider& o, int_subject& s) { return o.bind_value(&s); });
    expect_one_slot_one_observer<u8g2gl_spinbox, int_subject>(
        [](u8g2gl_spinbox& o, int_subject& s) { return o.bind_value(&s); });
}

TEST(BindingInvariant, GaugeAndRangeBarBindValue) {
    expect_one_slot_one_observer<u8g2gl_gauge, int_subject>(
        [](u8g2gl_gauge& o, int_subject& s) { return o.bind_value(&s); });
    expect_one_slot_one_observer<u8g2gl_range_bar, int_subject>(
        [](u8g2gl_range_bar& o, int_subject& s) { return o.bind_value(&s); });
}

TEST(BindingInvariant, NullSubjectConsumesNothing) {
    u8g2gl_clock clock;
    u8g2gl_progress_bar bar;
    u8g2gl_switch sw;
    EXPECT_FALSE(clock.bind_time(nullptr));
    EXPECT_FALSE(bar.bind_value(nullptr));
    EXPECT_FALSE(sw.bind_value(nullptr));
    u8g2gl_checkbox box;
    EXPECT_FALSE(box.bind_value(nullptr));
    u8g2gl_slider slider;
    EXPECT_FALSE(slider.bind_value(nullptr));
    u8g2gl_radio radio;
    EXPECT_FALSE(radio.bind_value(nullptr));
    u8g2gl_selector selector;
    EXPECT_FALSE(selector.bind_value(nullptr));
    EXPECT_FALSE(clock.bind_text(static_cast<u8g2gl_subject_int_base*>(nullptr)));
    expect_remaining_slots(clock, U8G2GL_MAX_BINDINGS_PER_OBJ);
}

// --- Several conditions on one flag: set while any holds ---

TEST(FlagConditions, TheFlagIsSetWhileAnyHoldsWhicheverChangedLast) {
    bool_subject on(false);
    int_subject n(0);
    u8g2gl_obj obj;
    ASSERT_TRUE(obj.bind_flag_if_eq(&on, true, U8G2GL_FLAG_HIDDEN));
    ASSERT_TRUE(obj.bind_flag_if_eq(&n, 1, U8G2GL_FLAG_HIDDEN));

    // Every move between the four states, each reached by one subject changing,
    // against the guard a drawn shape with the same two conditions compiles to.
    const struct { bool on; int32_t n; } states[] = {
        {false, 1}, {true, 1}, {true, 0}, {true, 1}, {false, 1}, {false, 0}, {true, 0}, {false, 0},
    };
    EXPECT_FALSE(obj.is_hidden());
    for (const auto& state : states) {
        on.set(state.on);
        n.set(state.n);
        const bool shape_is_drawn = on.get() != true && n.get() != 1;
        EXPECT_EQ(obj.is_hidden(), !shape_is_drawn) << "on " << state.on << ", n " << state.n;
    }
}

TEST(FlagConditions, AreEvaluatedTogetherWhenBound) {
    bool_subject on(true);
    int_subject n(0);
    u8g2gl_obj obj;
    ASSERT_TRUE(obj.bind_flag_if_eq(&on, true, U8G2GL_FLAG_HIDDEN));
    ASSERT_TRUE(obj.bind_flag_if_eq(&n, 1, U8G2GL_FLAG_HIDDEN));
    EXPECT_TRUE(obj.is_hidden()) << "the second condition does not hold, and must not undo the first";
}

TEST(FlagConditions, OfOneFlagOrObjectLeaveTheOthersAlone) {
    u8g2gl_subject_int_n<3> n(1);
    u8g2gl_obj obj;
    u8g2gl_obj other;
    ASSERT_TRUE(obj.bind_flag_if_eq(&n, 1, U8G2GL_FLAG_HIDDEN));
    ASSERT_TRUE(obj.bind_flag_if_eq(&n, 2, U8G2GL_FLAG_DISABLED));
    ASSERT_TRUE(other.bind_flag_if_eq(&n, 3, U8G2GL_FLAG_HIDDEN));
    EXPECT_TRUE(obj.is_hidden());
    EXPECT_FALSE(obj.is_disabled());
    EXPECT_FALSE(other.is_hidden());
    n.set(2);
    EXPECT_FALSE(obj.is_hidden());
    EXPECT_TRUE(obj.is_disabled());
    n.set(3);
    EXPECT_FALSE(obj.is_disabled());
    EXPECT_TRUE(other.is_hidden());
}

// A text or value binding shares the pool, and its slot is not a condition.
TEST(FlagConditions, IgnoreTheObjectsOtherBindings) {
    int_subject n(1);
    u8g2gl_progress_bar bar;
    ASSERT_TRUE(bar.bind_value(&n));
    ASSERT_TRUE(bar.bind_flag_if_eq(&n, 1, U8G2GL_FLAG_HIDDEN));
    EXPECT_TRUE(bar.is_hidden());
    n.set(0);
    EXPECT_FALSE(bar.is_hidden());
}

// What the program sets lasts until a condition's subject next changes.
TEST(FlagConditions, DecideOverSetHiddenAtTheNextChange) {
    int_subject n(0);
    u8g2gl_obj obj;
    ASSERT_TRUE(obj.bind_flag_if_eq(&n, 1, U8G2GL_FLAG_HIDDEN));
    obj.set_hidden(true);
    EXPECT_TRUE(obj.is_hidden());
    n.set(0);  // not a change
    EXPECT_TRUE(obj.is_hidden());
    n.set(2);
    EXPECT_FALSE(obj.is_hidden());
}
