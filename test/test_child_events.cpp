/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_child_events.cpp
 *
 * Purpose: Proves the child-event contract a C++ extension relies on
 *          (design_spec "Child events for C++ extensions"): an event that
 *          happens to an element is offered to its ancestors' on_child_event()
 *          hooks, nearest first, until one handles it; the element itself is
 *          never offered its own; and each listed event fires when it should
 *          and not when it should not. The delivery has no per-object link to
 *          walk, only the tree in scope, so the tests also prove where a scope
 *          is open (ui_handler(), dispatch, focus changes, the escape hatch)
 *          and that nothing is delivered outside one.
 *
 * Description: Host tests against the U8G2 stub, on hand-built trees and
 *              screen descriptors, as generated code builds them:
 *              - delivery: bubbling past a container, stopping at the first
 *                handler, passing on when a hook declines, the source never
 *                offered its own event, nothing without a scope;
 *              - input: PRESS, LONG_PRESS, VALUE_CHANGED after the element's
 *                own response and its `event_cb` callbacks, none after an
 *                event loaded another screen;
 *              - focus: FOCUS_GAINED and FOCUS_LOST on ring transitions only;
 *              - the label: SCROLL_CYCLE for each mode's cycle, OVERFLOW_CHANGED
 *                from the measurement in every long_mode, and from a buffer
 *                rewritten in place once refresh_text() says so, a handler
 *                changing state during the render;
 *              - the progress bar: ANIMATION_DONE, never for an instant change;
 *              - the clock: MINUTE_CHANGED and TIME_UNKNOWN, detected in tick();
 *              - ui_handler() and the escape hatch opening the scope.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstring>
#include <vector>

#include "widgets/button/u8g2gl_button.h"
#include "widgets/clock/u8g2gl_clock.h"
#include "core/u8g2gl_core.h"
#include "input/u8g2gl_input.h"
#include "widgets/label/u8g2gl_label.h"
#include "widgets/label/u8g2gl_scroll_label.h"
#include "label_modes.h"
#include "widgets/progress_bar/u8g2gl_progress_bar.h"
#include "widgets/switch/u8g2gl_switch.h"

namespace {

// One event a listener heard: who it came from and what it was.
struct heard_event {
    u8g2gl_obj* source;
    u8g2gl_trigger_t event;
};

// Every hook call and every event_cb call, in order, so a test can assert the
// order input delivers them in. Cleared by each test's fixture.
std::vector<const char*> g_order;

// A container with a C++ extension: records what it hears, and handles it
// (stopping it there) when `handles` is set.
class listener : public u8g2gl_obj {
public:
    bool on_child_event(u8g2gl_obj* source, u8g2gl_trigger_t event) override {
        heard.push_back({source, event});
        g_order.push_back("hook");
        if (on_heard != nullptr) {
            on_heard(source, event);
        }
        return handles;
    }

    std::vector<heard_event> heard;
    bool handles = false;
    void (*on_heard)(u8g2gl_obj* source, u8g2gl_trigger_t event) = nullptr;
};

// An element that raises an event on demand: offer_child_event() is
// protected, as every firing site in the runtime calls it from inside the
// element's own class.
class raiser : public listener {
public:
    bool raise(u8g2gl_trigger_t event) { return offer_child_event(event); }
};

// An `event_cb` callback that only records that it ran.
void record_callback(u8g2gl_obj& /*target*/, u8g2gl_trigger_t /*trigger*/) {
    g_order.push_back("event_cb");
}

// The events a listener heard from one source, in order.
std::vector<u8g2gl_trigger_t> events_from(const listener& l, const u8g2gl_obj* source) {
    std::vector<u8g2gl_trigger_t> out;
    for (const heard_event& e : l.heard) {
        if (e.source == source) {
            out.push_back(e.event);
        }
    }
    return out;
}

// Leaves no screen active and no stack behind, before and after each test.
class ChildEvents : public ::testing::Test {
protected:
    void SetUp() override { reset(); }
    void TearDown() override { reset(); }

    static void reset() {
        u8g2gl_set_active_screen(nullptr);
        u8g2gl_screen_stack_clear();
        g_order.clear();
    }
};

// --- Delivery ---

TEST_F(ChildEvents, BubblesPastAContainerWithNoHookToAnAncestor) {
    listener outer;
    u8g2gl_obj container;       // no extension: passes everything on
    raiser leaf;
    u8g2gl_obj* objs[] = {&outer, &container, &leaf};
    const uint8_t parents[] = {U8G2GL_NO_PARENT, 0, 1};
    const u8g2gl_event_scope scope(objs, parents, 3);

    EXPECT_TRUE(leaf.raise(U8G2GL_TRIGGER_SCROLL_CYCLE));
    ASSERT_EQ(outer.heard.size(), 1u);
    EXPECT_EQ(outer.heard[0].source, &leaf);
    EXPECT_EQ(outer.heard[0].event, U8G2GL_TRIGGER_SCROLL_CYCLE);
}

TEST_F(ChildEvents, StopsAtTheFirstHookThatHandlesIt) {
    listener outer;
    listener inner;
    inner.handles = true;
    raiser leaf;
    u8g2gl_obj* objs[] = {&outer, &inner, &leaf};
    const uint8_t parents[] = {U8G2GL_NO_PARENT, 0, 1};
    const u8g2gl_event_scope scope(objs, parents, 3);

    leaf.raise(U8G2GL_TRIGGER_OVERFLOW_CHANGED);
    EXPECT_EQ(inner.heard.size(), 1u);
    EXPECT_TRUE(outer.heard.empty());
}

TEST_F(ChildEvents, PassesOnWhenAHookDeclines) {
    listener outer;
    listener inner;             // hears it, returns false
    raiser leaf;
    u8g2gl_obj* objs[] = {&outer, &inner, &leaf};
    const uint8_t parents[] = {U8G2GL_NO_PARENT, 0, 1};
    const u8g2gl_event_scope scope(objs, parents, 3);

    leaf.raise(U8G2GL_TRIGGER_ANIMATION_DONE);
    EXPECT_EQ(inner.heard.size(), 1u);
    EXPECT_EQ(outer.heard.size(), 1u);
    EXPECT_EQ(outer.heard[0].source, &leaf);
}

TEST_F(ChildEvents, TheSourceIsNeverOfferedItsOwnEvent) {
    listener outer;
    raiser leaf;                // a listener too, but must not hear itself
    u8g2gl_obj* objs[] = {&outer, &leaf};
    const uint8_t parents[] = {U8G2GL_NO_PARENT, 0};
    const u8g2gl_event_scope scope(objs, parents, 2);

    leaf.raise(U8G2GL_TRIGGER_SCROLL_CYCLE);
    EXPECT_TRUE(leaf.heard.empty());
    EXPECT_EQ(outer.heard.size(), 1u);
}

TEST_F(ChildEvents, SiblingsAndDescendantsAreNotOffered) {
    listener root;
    listener sibling;
    raiser leaf;
    listener child_of_leaf;
    u8g2gl_obj* objs[] = {&root, &sibling, &leaf, &child_of_leaf};
    const uint8_t parents[] = {U8G2GL_NO_PARENT, 0, 0, 2};
    const u8g2gl_event_scope scope(objs, parents, 4);

    leaf.raise(U8G2GL_TRIGGER_SCROLL_CYCLE);
    EXPECT_EQ(root.heard.size(), 1u);
    EXPECT_TRUE(sibling.heard.empty());
    EXPECT_TRUE(child_of_leaf.heard.empty());
}

TEST_F(ChildEvents, NothingIsDeliveredWithoutAScopeOrOutsideIt) {
    listener outer;
    raiser leaf;
    raiser stranger;
    u8g2gl_obj* objs[] = {&outer, &leaf};
    const uint8_t parents[] = {U8G2GL_NO_PARENT, 0};

    EXPECT_FALSE(leaf.raise(U8G2GL_TRIGGER_SCROLL_CYCLE));  // no scope open
    {
        const u8g2gl_event_scope scope(objs, parents, 2);
        EXPECT_FALSE(stranger.raise(U8G2GL_TRIGGER_SCROLL_CYCLE));  // not in the tree
        EXPECT_TRUE(leaf.raise(U8G2GL_TRIGGER_SCROLL_CYCLE));
    }
    EXPECT_FALSE(leaf.raise(U8G2GL_TRIGGER_SCROLL_CYCLE));  // closed again
    EXPECT_EQ(outer.heard.size(), 1u);
}

TEST_F(ChildEvents, ARootElementIsOfferedButNobodyHearsIt) {
    raiser root;
    u8g2gl_obj* objs[] = {&root};
    const uint8_t parents[] = {U8G2GL_NO_PARENT};
    const u8g2gl_event_scope scope(objs, parents, 1);
    EXPECT_TRUE(root.raise(U8G2GL_TRIGGER_SCROLL_CYCLE));
    EXPECT_TRUE(root.heard.empty());
}

TEST_F(ChildEvents, AMalformedParentTableCannotLoop) {
    listener a;
    raiser b;
    u8g2gl_obj* objs[] = {&a, &b};
    const uint8_t parents[] = {1, 0};   // a cycle no generator emits
    const u8g2gl_event_scope scope(objs, parents, 2);
    b.raise(U8G2GL_TRIGGER_SCROLL_CYCLE);
    EXPECT_LE(a.heard.size(), 2u);      // bounded, and the test returns
}

TEST_F(ChildEvents, ScopesNestAndRestore) {
    listener first_root;
    raiser first_leaf;
    u8g2gl_obj* first[] = {&first_root, &first_leaf};
    listener second_root;
    raiser second_leaf;
    u8g2gl_obj* second[] = {&second_root, &second_leaf};
    const uint8_t parents[] = {U8G2GL_NO_PARENT, 0};

    const u8g2gl_event_scope outer(first, parents, 2);
    {
        const u8g2gl_event_scope inner(second, parents, 2);
        EXPECT_FALSE(first_leaf.raise(U8G2GL_TRIGGER_SCROLL_CYCLE));
        EXPECT_TRUE(second_leaf.raise(U8G2GL_TRIGGER_SCROLL_CYCLE));
    }
    EXPECT_TRUE(first_leaf.raise(U8G2GL_TRIGGER_SCROLL_CYCLE));
    EXPECT_EQ(first_root.heard.size(), 1u);
    EXPECT_EQ(second_root.heard.size(), 1u);
}

// --- Input: PRESS, LONG_PRESS, VALUE_CHANGED ---

// A screen of a listener holding a container holding a switch and a button,
// the two focusable members, each with an event_cb for every input trigger.
struct input_screen {
    listener root;
    u8g2gl_obj container;
    u8g2gl_switch sw;
    u8g2gl_button button;
    std::array<u8g2gl_obj*, 4> objs{{&root, &container, &sw, &button}};
    std::array<uint8_t, 4> parents{{U8G2GL_NO_PARENT, 0, 1, 1}};
    std::array<u8g2gl_focus_stop, 2> ring{{{nullptr, 2}, {nullptr, 3}}};
    std::array<u8g2gl_obj_event, 5> events{{
        {nullptr, record_callback, 2, U8G2GL_TRIGGER_PRESS, U8G2GL_ACTION_CALLBACK},
        {nullptr, record_callback, 2, U8G2GL_TRIGGER_VALUE_CHANGED, U8G2GL_ACTION_CALLBACK},
        {nullptr, record_callback, 2, U8G2GL_TRIGGER_LONG_PRESS, U8G2GL_ACTION_CALLBACK},
        {nullptr, record_callback, 3, U8G2GL_TRIGGER_PRESS, U8G2GL_ACTION_CALLBACK},
        {nullptr, record_callback, 3, U8G2GL_TRIGGER_LONG_PRESS, U8G2GL_ACTION_CALLBACK},
    }};
    u8g2gl_screen_input input{ring.data(), 2, false, events.data(), 5};
    u8g2gl_screen_desc screen_desc{};
    u8g2gl_screen screen{screen_desc};

    input_screen() {
        screen_desc.objs = objs.data();
        screen_desc.parents = parents.data();
        screen_desc.obj_count = static_cast<uint8_t>(objs.size());
        screen_desc.input = &input;
    }
    ~input_screen() {
        if (u8g2gl_get_active_screen() == &screen) {
            u8g2gl_set_active_screen(nullptr);
        }
    }
};

TEST_F(ChildEvents, APressThatChangesAValueOffersPressThenValueChangedAfterTheCallbacks) {
    input_screen s;
    u8g2gl_set_active_screen(&s.screen);
    s.root.heard.clear();
    g_order.clear();

    ASSERT_TRUE(u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_PRESS));
    EXPECT_TRUE(s.sw.get_value());  // the switch's own response ran
    EXPECT_EQ(events_from(s.root, &s.sw),
              (std::vector<u8g2gl_trigger_t>{U8G2GL_TRIGGER_PRESS, U8G2GL_TRIGGER_VALUE_CHANGED}));
    // The XML events first (press, then value_changed), then the hooks: the
    // order the callbacks have always run in is untouched.
    EXPECT_EQ(g_order, (std::vector<const char*>{"event_cb", "event_cb", "hook", "hook"}));
}

TEST_F(ChildEvents, APressThatChangesNothingOffersOnlyPress) {
    input_screen s;
    u8g2gl_set_active_screen(&s.screen);
    ASSERT_TRUE(u8g2gl_dispatch(U8G2GL_EVENT_ENCODER_CW));  // onto the button
    s.root.heard.clear();

    ASSERT_TRUE(u8g2gl_dispatch(U8G2GL_EVENT_ENCODER_CLICK));
    EXPECT_EQ(events_from(s.root, &s.button), (std::vector<u8g2gl_trigger_t>{U8G2GL_TRIGGER_PRESS}));
}

TEST_F(ChildEvents, ALongPressOffersLongPressAndNeverToggles) {
    input_screen s;
    u8g2gl_set_active_screen(&s.screen);
    s.root.heard.clear();

    ASSERT_TRUE(u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_LONG_PRESS));
    EXPECT_FALSE(s.sw.get_value());
    EXPECT_EQ(events_from(s.root, &s.sw), (std::vector<u8g2gl_trigger_t>{U8G2GL_TRIGGER_LONG_PRESS}));
}

TEST_F(ChildEvents, ASetterNeverOffersValueChanged) {
    input_screen s;
    u8g2gl_set_active_screen(&s.screen);
    s.root.heard.clear();
    const u8g2gl_event_scope scope(&s.screen);
    s.sw.set_value(true);
    EXPECT_TRUE(s.root.heard.empty());
}

TEST_F(ChildEvents, APressWhoseEventLoadsAnotherScreenIsNotOffered) {
    input_screen other;
    listener root;
    u8g2gl_button button;
    std::array<u8g2gl_obj*, 2> objs{{&root, &button}};
    std::array<uint8_t, 2> parents{{U8G2GL_NO_PARENT, 0}};
    std::array<u8g2gl_focus_stop, 1> ring{{{nullptr, 1}}};
    std::array<u8g2gl_obj_event, 1> events{{{&other.screen, nullptr, 1, U8G2GL_TRIGGER_PRESS, U8G2GL_ACTION_SCREEN_LOAD}}};
    u8g2gl_screen_desc screen_desc{};
    u8g2gl_screen screen{screen_desc};
    screen_desc.objs = objs.data();
    screen_desc.parents = parents.data();
    screen_desc.obj_count = 2;
    const u8g2gl_screen_input input{ring.data(), 1, false, events.data(), 1};
    screen_desc.input = &input;

    u8g2gl_set_active_screen(&screen);
    root.heard.clear();
    ASSERT_TRUE(u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_PRESS));
    EXPECT_EQ(u8g2gl_get_active_screen(), &other.screen);
    // FOCUS_LOST when the screen was left, but no PRESS: the press's screen
    // was no longer showing once its event had run.
    EXPECT_EQ(events_from(root, &button), (std::vector<u8g2gl_trigger_t>{U8G2GL_TRIGGER_FOCUS_LOST}));
    u8g2gl_set_active_screen(nullptr);
}

// --- Focus ---

TEST_F(ChildEvents, FocusMovesOfferLostThenGained) {
    input_screen s;
    u8g2gl_set_active_screen(&s.screen);
    // Activation focused the switch, inside the screen's own scope.
    EXPECT_EQ(events_from(s.root, &s.sw), (std::vector<u8g2gl_trigger_t>{U8G2GL_TRIGGER_FOCUS_GAINED}));
    s.root.heard.clear();

    ASSERT_TRUE(u8g2gl_dispatch(U8G2GL_EVENT_ENCODER_CW));
    ASSERT_EQ(s.root.heard.size(), 2u);
    EXPECT_EQ(s.root.heard[0].source, &s.sw);
    EXPECT_EQ(s.root.heard[0].event, U8G2GL_TRIGGER_FOCUS_LOST);
    EXPECT_EQ(s.root.heard[1].source, &s.button);
    EXPECT_EQ(s.root.heard[1].event, U8G2GL_TRIGGER_FOCUS_GAINED);
}

TEST_F(ChildEvents, NoFocusEventWhenFocusDoesNotMove) {
    input_screen s;   // the ring does not wrap
    u8g2gl_set_active_screen(&s.screen);
    ASSERT_TRUE(u8g2gl_dispatch(U8G2GL_EVENT_ENCODER_CW));
    s.root.heard.clear();

    EXPECT_FALSE(u8g2gl_dispatch(U8G2GL_EVENT_ENCODER_CW));  // already at the end
    EXPECT_TRUE(s.root.heard.empty());

    // A repeated set_focused(true) on the focused member is not a transition.
    const u8g2gl_event_scope scope(&s.screen);
    s.button.set_focused(true, nullptr);
    EXPECT_TRUE(s.root.heard.empty());
}

TEST_F(ChildEvents, LeavingAScreenOffersFocusLost) {
    input_screen s;
    u8g2gl_set_active_screen(&s.screen);
    s.root.heard.clear();
    u8g2gl_set_active_screen(nullptr);
    EXPECT_EQ(events_from(s.root, &s.sw), (std::vector<u8g2gl_trigger_t>{U8G2GL_TRIGGER_FOCUS_LOST}));
}

// --- The label: SCROLL_CYCLE ---

// A listener with a label inside it, in scope for the whole test.
struct label_tree {
    listener root;
    u8g2gl_scroll_label label;
    std::array<u8g2gl_obj*, 2> objs{{&root, &label}};
    std::array<uint8_t, 2> parents{{U8G2GL_NO_PARENT, 0}};
    u8g2gl_event_scope scope{objs.data(), parents.data(), 2};

    size_t cycles() const { return events_from(root, &label).size(); }
};

// Ticks a label at every millisecond from `from` to `to` inclusive.
void tick_through(u8g2gl_label& label, uint32_t from, uint32_t to) {
    for (uint32_t t = from; t <= to; ++t) {
        label.tick(t);
    }
}

TEST_F(ChildEvents, ScrollCircularOffersACycleEachTimeItWrapsRound) {
    label_tree t;
    U8G2 display;
    display.utf8_width_val = 70;            // wider than the 50 px box
    t.label.set_coords(0, 0, 50, 10);
    t.label.set_long_mode(U8G2GL_LONG_SCROLL_CIRCULAR);
    t.label.set_scroll_px_per_sec(100);     // one pixel each 10 ms
    t.label.set_initial_delay_ms(0);
    t.label.set_text("wide text");
    t.label.render(display);
    t.root.heard.clear();                   // OVERFLOW_CHANGED from the measurement

    // From 0 to 100 px (70 + the 30 px gap) is 101 steps to the first wrap;
    // then from -50 back past 100 is 151 steps for each cycle after it.
    tick_through(t.label, 0, 1000);
    EXPECT_EQ(t.cycles(), 0u);
    tick_through(t.label, 1001, 1020);
    EXPECT_EQ(t.cycles(), 1u);
    tick_through(t.label, 1021, 1020 + 1510);
    EXPECT_EQ(t.cycles(), 2u);
    for (const heard_event& e : t.root.heard) {
        EXPECT_EQ(e.event, U8G2GL_TRIGGER_SCROLL_CYCLE);
    }
}

TEST_F(ChildEvents, ScrollOffersACycleWhenItArrivesBackAtItsStartNotAtTheFarEnd) {
    label_tree t;
    U8G2 display;
    display.utf8_width_val = 60;            // 10 px to travel in a 50 px box
    t.label.set_coords(0, 0, 50, 10);
    t.label.set_long_mode(U8G2GL_LONG_SCROLL);
    t.label.set_scroll_px_per_sec(100);
    t.label.set_initial_delay_ms(0);
    t.label.set_static_dwell_ms(100);
    t.label.set_text("wide text");
    t.label.render(display);
    t.root.heard.clear();

    // Out 10 px (100 ms), dwell 100 ms at the far end: no cycle yet.
    tick_through(t.label, 0, 150);
    EXPECT_EQ(t.cycles(), 0u);
    // Back 10 px: arriving at the start completes the cycle.
    tick_through(t.label, 151, 320);
    EXPECT_EQ(t.cycles(), 1u);
    tick_through(t.label, 321, 760);
    EXPECT_EQ(t.cycles(), 2u);
}

TEST_F(ChildEvents, FittingTextOffersACycleEveryDwell) {
    label_tree t;
    U8G2 display;
    display.utf8_width_val = 20;            // fits the 50 px box
    t.label.set_coords(0, 0, 50, 10);
    t.label.set_long_mode(U8G2GL_LONG_SCROLL_CIRCULAR);
    t.label.set_initial_delay_ms(100);
    t.label.set_static_dwell_ms(500);
    t.label.set_text("fits");
    t.label.render(display);

    t.label.tick(0);                        // the initial delay starts
    t.label.tick(599);
    EXPECT_EQ(t.cycles(), 0u);
    EXPECT_EQ(t.label.tick(600), 500u);     // first dwell done; the next begins
    EXPECT_EQ(t.cycles(), 1u);
    t.label.tick(1099);
    EXPECT_EQ(t.cycles(), 1u);
    t.label.tick(1100);
    EXPECT_EQ(t.cycles(), 2u);
    EXPECT_TRUE(t.label.is_scroll_finished());
}

TEST_F(ChildEvents, AFittingTextWithNoDwellCyclesOnceThenIdles) {
    label_tree t;
    U8G2 display;
    display.utf8_width_val = 20;
    t.label.set_coords(0, 0, 50, 10);
    t.label.set_long_mode(U8G2GL_LONG_SCROLL);
    t.label.set_initial_delay_ms(0);
    t.label.set_static_dwell_ms(0);
    t.label.set_text("fits");
    t.label.render(display);

    t.label.tick(0);
    EXPECT_EQ(t.label.tick(1), U8G2GL_IDLE);
    EXPECT_EQ(t.label.tick(1000), U8G2GL_IDLE);
    EXPECT_EQ(t.cycles(), 1u);
}

TEST_F(ChildEvents, NewTextRestartsTheCountFromTheInitialDelay) {
    label_tree t;
    U8G2 display;
    display.utf8_width_val = 20;
    t.label.set_coords(0, 0, 50, 10);
    t.label.set_long_mode(U8G2GL_LONG_SCROLL_CIRCULAR);
    t.label.set_initial_delay_ms(100);
    t.label.set_static_dwell_ms(500);
    t.label.set_text("first");
    t.label.render(display);
    t.label.tick(0);
    t.label.tick(400);                      // 300 ms into the first dwell

    t.label.set_text("second");
    t.label.render(display);                // re-measures and rewinds
    t.label.tick(400);                      // the initial delay starts again
    t.label.tick(999);
    EXPECT_EQ(t.cycles(), 0u);              // 600 ms would have ended the old dwell
    t.label.tick(1000);
    EXPECT_EQ(t.cycles(), 1u);
}

TEST_F(ChildEvents, AHandlerThatSetsTheNextTextRestartsTheLabel) {
    static u8g2gl_scroll_label* s_label = nullptr;
    label_tree t;
    s_label = &t.label;
    t.root.on_heard = [](u8g2gl_obj* /*source*/, u8g2gl_trigger_t event) {
        if (event == U8G2GL_TRIGGER_SCROLL_CYCLE) {
            s_label->set_text("next");      // a carousel moving on
        }
    };
    U8G2 display;
    display.utf8_width_val = 20;
    t.label.set_coords(0, 0, 50, 10);
    t.label.set_long_mode(U8G2GL_LONG_SCROLL_CIRCULAR);
    t.label.set_initial_delay_ms(100);
    t.label.set_static_dwell_ms(500);
    t.label.set_text("first");
    t.label.render(display);
    t.label.tick(0);
    t.label.tick(600);
    EXPECT_EQ(t.cycles(), 1u);
    EXPECT_STREQ(t.label.get_text(), "next");
    EXPECT_EQ(t.label.tick(601), 1u);       // asks for a frame to measure the new text
}

TEST_F(ChildEvents, ClipAndDotsNeverOfferScrollCycle) {
    for (u8g2gl_long_mode_t mode : {U8G2GL_LONG_CLIP, U8G2GL_LONG_DOTS}) {
        label_tree t;
        U8G2 display;
        display.utf8_width_val = 20;
        t.label.set_coords(0, 0, 50, 10);
        t.label.set_long_mode(mode);
        t.label.set_text("fits");
        t.label.render(display);
        tick_through(t.label, 0, 20000);
        EXPECT_EQ(t.cycles(), 0u);
    }
}

// --- The label: OVERFLOW_CHANGED ---

TEST_F(ChildEvents, OverflowChangedInEveryLongModeWhenTheTextStartsAndStopsOverflowing) {
    for (const int mode : kEveryLongMode) {
        label_tree t;
        U8G2 display;
        t.label.set_coords(0, 0, 50, 10);
        set_any_long_mode(t.label, mode);

        display.utf8_width_val = 20;
        t.label.set_text("fits");
        t.label.render(display);
        EXPECT_TRUE(t.root.heard.empty()) << "mode " << mode;  // fitting from the start: no change

        display.utf8_width_val = 80;
        t.label.set_text("now far too wide");
        t.label.render(display);
        ASSERT_EQ(t.root.heard.size(), 1u) << "mode " << mode;
        EXPECT_EQ(t.root.heard[0].event, U8G2GL_TRIGGER_OVERFLOW_CHANGED);

        t.label.render(display);            // nothing changed: not measured again
        EXPECT_EQ(t.root.heard.size(), 1u) << "mode " << mode;

        t.label.set_coords(0, 0, 100, 10);  // a wider box: the text fits again
        t.label.render(display);
        EXPECT_EQ(t.root.heard.size(), 2u) << "mode " << mode;
    }
}

TEST_F(ChildEvents, EmptyingAnOverflowingTextOffersOverflowChanged) {
    label_tree t;
    U8G2 display;
    display.utf8_width_val = 80;
    t.label.set_coords(0, 0, 50, 10);
    t.label.set_text("far too wide");
    t.label.render(display);
    ASSERT_EQ(t.root.heard.size(), 1u);
    t.label.set_text("");
    t.label.render(display);
    EXPECT_EQ(t.root.heard.size(), 2u);
}

// --- The label: refresh_text() on a buffer rewritten in place ---

TEST_F(ChildEvents, RefreshTextOffersOverflowChangedWhenARewrittenBufferFlipsOverflow) {
    for (const int mode : kEveryLongMode) {
        label_tree t;
        U8G2 display;
        char buffer[32] = "fits";
        t.label.set_coords(0, 0, 50, 10);
        set_any_long_mode(t.label, mode);
        display.utf8_width_val = 20;
        t.label.set_text(buffer);
        t.label.render(display);
        EXPECT_TRUE(t.root.heard.empty()) << "mode " << mode;

        // Rewritten wider in place: unnoticed until refresh_text(), and
        // re-setting the same pointer does not notice it either.
        std::strcpy(buffer, "now far too wide");
        display.utf8_width_val = 80;
        t.label.set_text(buffer);
        t.label.render(display);
        EXPECT_TRUE(t.root.heard.empty()) << "mode " << mode;

        t.label.refresh_text();
        t.label.render(display);
        ASSERT_EQ(t.root.heard.size(), 1u) << "mode " << mode;
        EXPECT_EQ(t.root.heard[0].event, U8G2GL_TRIGGER_OVERFLOW_CHANGED);

        // And back: it fits again.
        std::strcpy(buffer, "fits");
        display.utf8_width_val = 20;
        t.label.refresh_text();
        t.label.render(display);
        EXPECT_EQ(t.root.heard.size(), 2u) << "mode " << mode;
    }
}

TEST_F(ChildEvents, RefreshTextRestartsAFinishedDwellAndStartsAScrollWhenTheTextNowOverflows) {
    label_tree t;
    U8G2 display;
    char buffer[32] = "fits";
    display.utf8_width_val = 20;
    t.label.set_coords(0, 0, 50, 10);
    t.label.set_long_mode(U8G2GL_LONG_SCROLL_CIRCULAR);
    t.label.set_scroll_px_per_sec(100);     // one pixel each 10 ms
    t.label.set_initial_delay_ms(0);
    t.label.set_static_dwell_ms(500);
    t.label.set_text(buffer);
    t.label.render(display);

    // --- The fitting text dwells and finishes ---
    tick_through(t.label, 0, 600);
    EXPECT_TRUE(t.label.is_scroll_finished());
    EXPECT_EQ(t.cycles(), 1u);
    t.root.heard.clear();

    // --- Rewritten wider, refreshed: the finished dwell restarts, dirty ---
    std::strcpy(buffer, "now far too wide");
    display.utf8_width_val = 70;
    t.label.clear_dirty();
    t.label.refresh_text();
    EXPECT_FALSE(t.label.is_scroll_finished());
    EXPECT_TRUE(t.label.is_dirty());
    EXPECT_EQ(t.label.tick(601), 1u);       // a measurement is pending: draw now
    t.label.render(display);
    ASSERT_EQ(t.root.heard.size(), 1u);
    EXPECT_EQ(t.root.heard[0].event, U8G2GL_TRIGGER_OVERFLOW_CHANGED);
    t.root.heard.clear();

    // --- It now scrolls: from 0 to 100 px (70 + the 30 px gap) is 101 steps ---
    tick_through(t.label, 602, 602 + 1000);
    EXPECT_EQ(t.cycles(), 0u);
    tick_through(t.label, 602 + 1001, 602 + 1030);
    EXPECT_EQ(t.cycles(), 1u);
    EXPECT_EQ(t.root.heard[0].event, U8G2GL_TRIGGER_SCROLL_CYCLE);
}

// A handler may change state while the label is rendering; the change is
// drawn on the next frame, and the render in progress is undisturbed.
u8g2gl_label* g_render_label = nullptr;
u8g2gl_obj* g_render_sibling = nullptr;
void render_screen(U8G2& display) {
    g_render_label->render(display);
    g_render_sibling->render(display);
}

TEST_F(ChildEvents, AHandlerDuringTheRenderTakesEffectOnTheNextFrame) {
    listener root;
    u8g2gl_label label;
    u8g2gl_label sibling;
    std::array<u8g2gl_obj*, 3> objs{{&root, &label, &sibling}};
    std::array<uint8_t, 3> parents{{U8G2GL_NO_PARENT, 0, 0}};
    u8g2gl_screen_desc screen_desc{};
    u8g2gl_screen screen{screen_desc};
    screen_desc.objs = objs.data();
    screen_desc.parents = parents.data();
    screen_desc.obj_count = 3;
    screen_desc.render_fn = render_screen;
    g_render_label = &label;
    g_render_sibling = &sibling;

    static u8g2gl_label* s_label = nullptr;
    s_label = &label;
    root.on_heard = [](u8g2gl_obj* /*source*/, u8g2gl_trigger_t event) {
        if (event == U8G2GL_TRIGGER_OVERFLOW_CHANGED) {
            s_label->set_text("short");     // shorten the text that overflowed
        }
    };

    U8G2 display;
    display.utf8_width_val = 80;
    label.set_coords(0, 0, 50, 10);
    label.set_text("far too wide");
    sibling.set_coords(0, 20, 50, 10);
    sibling.set_text("sibling");
    u8g2gl_set_active_screen(&screen);

    ui_handler(display);                    // measures, overflows, the handler shortens it
    EXPECT_EQ(events_from(root, &label).size(), 1u);
    EXPECT_STREQ(label.get_text(), "short");
    EXPECT_TRUE(screen.dirty);              // the change is pending for the next frame

    display.utf8_width_val = 20;
    ui_handler(display);                    // the next frame draws and re-measures it
    EXPECT_EQ(events_from(root, &label).size(), 2u);  // it stopped overflowing
    u8g2gl_set_active_screen(nullptr);
}

// --- The progress bar: ANIMATION_DONE ---

TEST_F(ChildEvents, AnAnimatedFillOffersAnimationDoneOnceWhenItReachesItsTarget) {
    listener root;
    u8g2gl_progress_bar bar;
    std::array<u8g2gl_obj*, 2> objs{{&root, &bar}};
    std::array<uint8_t, 2> parents{{U8G2GL_NO_PARENT, 0}};
    const u8g2gl_event_scope scope(objs.data(), parents.data(), 2);

    bar.set_animate_duration_ms(100);
    bar.set_value(50);
    bar.tick(0);
    bar.tick(50);
    EXPECT_TRUE(root.heard.empty());
    bar.tick(100);
    ASSERT_EQ(root.heard.size(), 1u);
    EXPECT_EQ(root.heard[0].event, U8G2GL_TRIGGER_ANIMATION_DONE);
    bar.tick(200);
    EXPECT_EQ(root.heard.size(), 1u);       // idle at the target: not repeated
}

TEST_F(ChildEvents, AnInstantChangeIsNotAnAnimation) {
    listener root;
    u8g2gl_progress_bar bar;
    std::array<u8g2gl_obj*, 2> objs{{&root, &bar}};
    std::array<uint8_t, 2> parents{{U8G2GL_NO_PARENT, 0}};
    const u8g2gl_event_scope scope(objs.data(), parents.data(), 2);

    bar.set_animate_duration_ms(0);
    bar.set_value(70);
    bar.tick(0);
    bar.tick(1000);
    EXPECT_TRUE(root.heard.empty());
}

// --- The clock: MINUTE_CHANGED and TIME_UNKNOWN ---

// A listener with a clock inside it. The scope is opened per test step, so a
// test can also tick outside one.
struct clock_tree {
    listener root;
    u8g2gl_clock clock;
    std::array<u8g2gl_obj*, 2> objs{{&root, &clock}};
    std::array<uint8_t, 2> parents{{U8G2GL_NO_PARENT, 0}};

    void tick_in_scope(uint32_t now_ms) {
        const u8g2gl_event_scope scope(objs.data(), parents.data(), 2);
        clock.tick(now_ms);
    }
    std::vector<u8g2gl_trigger_t> heard() const { return events_from(root, &clock); }
};

constexpr uint32_t kTenFive = 10u * 3600u + 5u * 60u;   // 10:05:00

TEST_F(ChildEvents, TheFirstKnownTimeAndEachNewMinuteOfferMinuteChanged) {
    clock_tree t;
    t.clock.set_time(kTenFive);
    t.tick_in_scope(0);
    EXPECT_EQ(t.heard(), (std::vector<u8g2gl_trigger_t>{U8G2GL_TRIGGER_MINUTE_CHANGED}));

    t.clock.set_time(kTenFive + 30);        // a new second, the same minute
    t.tick_in_scope(1000);
    EXPECT_EQ(t.heard().size(), 1u);

    t.clock.set_time(kTenFive + 60);        // 10:06
    t.tick_in_scope(2000);
    EXPECT_EQ(t.heard().size(), 2u);

    t.clock.set_time(kTenFive + 60 + 86400);  // 10:06 the next day: shows the same
    t.tick_in_scope(3000);
    EXPECT_EQ(t.heard().size(), 2u);
}

TEST_F(ChildEvents, ATimeSetWithNoScopeIsReportedOnTheNextTickInOne) {
    clock_tree t;
    t.clock.set_time(kTenFive);             // as at init, or with the screen off
    t.clock.tick(0);                        // a tick outside any scope
    EXPECT_TRUE(t.heard().empty());
    t.tick_in_scope(10);
    EXPECT_EQ(t.heard(), (std::vector<u8g2gl_trigger_t>{U8G2GL_TRIGGER_MINUTE_CHANGED}));
}

TEST_F(ChildEvents, AChangeUndoneBeforeATickInScopeIsNotReported) {
    clock_tree t;
    t.clock.set_time(kTenFive);
    t.tick_in_scope(0);
    t.clock.set_time(kTenFive + 60);        // 10:06 while off screen...
    t.clock.tick(100);
    t.clock.set_time(kTenFive);             // ...and back to 10:05
    t.tick_in_scope(200);
    EXPECT_EQ(t.heard().size(), 1u);
}

TEST_F(ChildEvents, AKnownTimeBecomingUnknownOffersTimeUnknownOnce) {
    clock_tree t;
    t.clock.set_time(kTenFive);
    t.tick_in_scope(0);
    t.clock.set_time(U8G2GL_TIME_UNKNOWN);
    t.tick_in_scope(1000);
    t.tick_in_scope(2000);                  // still unknown: not repeated
    EXPECT_EQ(t.heard(), (std::vector<u8g2gl_trigger_t>{U8G2GL_TRIGGER_MINUTE_CHANGED,
                                                         U8G2GL_TRIGGER_TIME_UNKNOWN}));
    t.clock.set_time(kTenFive);             // known again, even the same minute
    t.tick_in_scope(3000);
    EXPECT_EQ(t.heard().back(), U8G2GL_TRIGGER_MINUTE_CHANGED);
    EXPECT_EQ(t.heard().size(), 3u);
}

TEST_F(ChildEvents, AClockThatStartsUnknownReportsOnlyWhenItsTimeIsKnown) {
    clock_tree t;
    t.clock.set_time(U8G2GL_TIME_UNKNOWN);
    t.tick_in_scope(0);
    EXPECT_TRUE(t.heard().empty());
    t.clock.set_time(kTenFive);
    t.tick_in_scope(1000);
    EXPECT_EQ(t.heard(), (std::vector<u8g2gl_trigger_t>{U8G2GL_TRIGGER_MINUTE_CHANGED}));
}

TEST_F(ChildEvents, TheClockReportsWithItsBlinkOff) {
    clock_tree t;
    t.clock.set_blink(false);
    t.clock.set_time(kTenFive);
    EXPECT_EQ(t.clock.tick(0), U8G2GL_IDLE);  // nothing to schedule, as before
    t.tick_in_scope(1);
    EXPECT_EQ(t.heard().size(), 1u);
}

TEST_F(ChildEvents, TheRepackedFlagsKeepTheClocksDefaultsAndBlink) {
    u8g2gl_clock clock;
    EXPECT_TRUE(clock.is_colon_visible());
    EXPECT_TRUE(clock.is_blink_enabled());
    clock.set_time(kTenFive);
    EXPECT_EQ(clock.tick(0), 500u);          // the restart shows the colon for half a cycle
    EXPECT_TRUE(clock.is_colon_visible());
    clock.tick(500);
    EXPECT_FALSE(clock.is_colon_visible());
    clock.set_blink(false);
    EXPECT_FALSE(clock.is_blink_enabled());
    EXPECT_TRUE(clock.is_colon_visible());
}

// --- ui_handler() and the escape hatch open the scope ---

u8g2gl_label* g_tick_label = nullptr;
uint32_t g_now_ms = 0;
uint32_t now_ms() { return g_now_ms; }
uint32_t tick_screen(uint32_t now) { return g_tick_label->tick(now); }
void render_label(U8G2& display) { g_tick_label->render(display); }

TEST_F(ChildEvents, UiHandlerDeliversEventsFromTheTickAndTheRender) {
    listener root;
    u8g2gl_scroll_label label;
    std::array<u8g2gl_obj*, 2> objs{{&root, &label}};
    std::array<uint8_t, 2> parents{{U8G2GL_NO_PARENT, 0}};
    u8g2gl_screen_desc screen_desc{};
    u8g2gl_screen screen{screen_desc};
    screen_desc.objs = objs.data();
    screen_desc.parents = parents.data();
    screen_desc.obj_count = 2;
    screen_desc.tick_fn = tick_screen;
    screen_desc.render_fn = render_label;
    g_tick_label = &label;
    u8g2gl_set_tick_cb(now_ms);

    U8G2 display;
    display.utf8_width_val = 20;
    label.set_coords(0, 0, 50, 10);
    label.set_long_mode(U8G2GL_LONG_SCROLL_CIRCULAR);
    label.set_initial_delay_ms(100);
    label.set_static_dwell_ms(200);
    label.set_text("fits");
    u8g2gl_set_active_screen(&screen);

    // Measured at 0, the initial delay from 1 to 101, the first dwell ends at
    // 301 and the second would at 501.
    for (g_now_ms = 0; g_now_ms <= 400; ++g_now_ms) {
        ui_handler(display);
    }
    EXPECT_EQ(events_from(root, &label),
              (std::vector<u8g2gl_trigger_t>{U8G2GL_TRIGGER_SCROLL_CYCLE}));
    u8g2gl_set_active_screen(nullptr);
    u8g2gl_set_tick_cb(nullptr);
}

TEST_F(ChildEvents, TheEscapeHatchDeliversThroughTheActiveScreen) {
    listener root;
    u8g2gl_progress_bar bar;
    std::array<u8g2gl_obj*, 2> objs{{&root, &bar}};
    std::array<uint8_t, 2> parents{{U8G2GL_NO_PARENT, 0}};
    u8g2gl_screen_desc screen_desc{};
    u8g2gl_screen screen{screen_desc};
    screen_desc.objs = objs.data();
    screen_desc.parents = parents.data();
    screen_desc.obj_count = 2;
    u8g2gl_set_active_screen(&screen);

    U8G2 display;
    bar.set_coords(0, 0, 50, 8);
    bar.set_animate_duration_ms(100);
    bar.set_value(40);
    bar.render_animation_update(display, 0);
    bar.render_animation_update(display, 100);
    EXPECT_EQ(events_from(root, &bar), (std::vector<u8g2gl_trigger_t>{U8G2GL_TRIGGER_ANIMATION_DONE}));
    u8g2gl_set_active_screen(nullptr);
}

}  // namespace
