/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/input/u8g2gl_input.cpp
 *
 * Purpose: Implements dispatch, the focus ring and the screen stack (§12). The
 *          rules live here once, and both the firmware and the editor build run
 *          them, so focus cannot move one way on the device and another on the
 *          designer canvas.
 *
 *          Each screen carries everything of its own — the generated ring and
 *          event tables through its constant description, and the focus position
 *          — so this module's own state is the screen stack alone. The helpers
 *          here run only for a screen that has input tables: activation reaches
 *          them through those tables, and dispatch checks for them first.
 *
 * Description: Focusability, focus movement with and without wrap, the press
 *              path (an element's own response, then its events, then its
 *              ancestors' child-event hooks), the child-event scopes input
 *              runs in, adjusting the focused element's value (§12.5), and the
 *              fixed-depth stack of (screen, focus position)
 *              behind load and back
 *
 * Implements:
 * File scope:
 * - s_stack, s_stack_depth:            The fixed-depth screen stack
 * - focusable():                       Whether a ring position may take focus now
 * - focused_object():                  The member a screen's focus is on
 * - start_adjusting():                 Ask the focused member whether it can be adjusted
 * - stop_adjusting():                  Tell it to choose nothing new
 * - settle_adjusting():                Match the state to what the focused member can take now
 * - focus_at():                        Move focus to a ring position, or nowhere
 * - first_focusable():                 The first focusable position from either end
 * - move_focus():                      One step forward or back, wrapped or not
 * - run_events():                      An object's events for a trigger, in table order
 * - input_outcome:                     What an event did, for the caller's offers
 * - press_member():                    A press's own response, by a member not being adjusted
 * - adjust_member():                   A step, a finish or a stop, by one that is
 *
 * Focus and dispatch:
 * - u8g2gl_focus_enter(), u8g2gl_focus_leave(): Focus a screen on entry; undo it on exit
 * - u8g2gl_dispatch():                 One input event onto the active screen's ring
 * - u8g2gl_get_focused()
 *
 * Screen stack:
 * - u8g2gl_screen_load(), u8g2gl_screen_back()
 * - u8g2gl_screen_stack_depth(), u8g2gl_screen_stack_clear()
 */
#include "input/u8g2gl_input.h"
#include "core/u8g2gl_config.h"
#include "core/u8g2gl_core.h"
#include "core/u8g2gl_tree.h"
#include "core/u8g2gl_private.h"

namespace {

// One remembered screen: where back returns to, and which member it focused.
struct stack_entry {
    u8g2gl_screen* screen;
    uint8_t focus_pos;
};

// The screen stack. Static, fixed-depth ([D-1]); the oldest entry is dropped
// when a load finds it full (§12.3).
stack_entry s_stack[U8G2GL_SCREEN_STACK_DEPTH] = {};
uint8_t s_stack_depth = 0;

// focusable
// Whether ring position @p pos may take focus now: its object exists, is not
// hidden by itself or any ancestor, and is not disabled (§12.2). Checked at
// every move rather than cached, because a binding can hide or disable a
// member at any time.
//   screen — the screen whose ring is read
//   pos    — ring position; out of range is not focusable
bool focusable(const u8g2gl_screen& screen, uint8_t pos) {
    const u8g2gl_screen_desc& desc = *screen.desc;
    const u8g2gl_screen_input& input = *desc.input;
    if (input.ring == nullptr || pos >= input.ring_count) {
        return false;
    }
    const uint8_t index = input.ring[pos].index;
    if (desc.objs == nullptr || index >= desc.obj_count || desc.objs[index] == nullptr) {
        return false;
    }
    return u8g2gl_is_effectively_visible(desc.objs, desc.parents, index) &&
           !desc.objs[index]->is_disabled();
}

// focused_object
// The member holding focus. Call it only while focus_pos is inside the ring.
//   screen — the screen whose focus is read
u8g2gl_obj& focused_object(const u8g2gl_screen& screen) {
    return *screen.desc->objs[screen.desc->input->ring[screen.focus_pos].index];
}

// start_adjusting
// Asks the focused member whether it can be adjusted, and records the answer.
// The frame is marked dirty because the member shows the state itself.
//   screen — the screen whose focused member is asked
// Returns true when it is now being adjusted.
bool start_adjusting(u8g2gl_screen& screen) {
    if (!focused_object(screen).on_adjust_input(U8G2GL_ADJUST_START)) {
        return false;
    }
    screen.adjusting = true;
    screen.dirty = true;
    return true;
}

// stop_adjusting
// Tells a member being adjusted to choose nothing new. What it has already
// written stays written.
//   screen — the screen whose focused member is told
void stop_adjusting(u8g2gl_screen& screen) {
    if (!screen.adjusting) {
        return;
    }
    focused_object(screen).on_adjust_input(U8G2GL_ADJUST_STOP);
    screen.adjusting = false;
    screen.dirty = true;
}

// settle_adjusting
// Run before each event, because a binding can hide or disable the focused
// member at any time: one that can no longer take input stops being adjusted,
// and a ring's only member, once it can take input again, starts.
//   screen — the active screen
void settle_adjusting(u8g2gl_screen& screen) {
    if (!focusable(screen, screen.focus_pos)) {
        stop_adjusting(screen);
    } else if (!screen.adjusting && screen.desc->input->ring_count == 1) {
        start_adjusting(screen);
    }
}

// focus_at
// Moves focus to ring position @p pos (or nowhere), taking it from the member
// that held it. set_focused() marks each object dirty, so both repaint. Each
// call is made while focus_pos is that object's own entry, because the object
// reads its focus style through it. Adjusting belongs to the focused member, so
// it ends first; a ring's only member starts being adjusted on arrival (§12.5).
//   screen — the screen whose focus changes
//   pos    — new ring position, or U8G2GL_NO_FOCUS
void focus_at(u8g2gl_screen& screen, uint8_t pos) {
    if (screen.focus_pos == pos) {
        return;
    }
    const u8g2gl_screen_desc& desc = *screen.desc;
    const u8g2gl_screen_input& input = *desc.input;
    if (screen.focus_pos < input.ring_count) {
        const u8g2gl_focus_stop& old_stop = input.ring[screen.focus_pos];
        if (old_stop.index < desc.obj_count && desc.objs[old_stop.index] != nullptr) {
            stop_adjusting(screen);
            desc.objs[old_stop.index]->set_focused(false);
        }
    }
    screen.focus_pos = pos;
    if (pos < input.ring_count) {
        const u8g2gl_focus_stop& stop = input.ring[pos];
        desc.objs[stop.index]->set_focused(true, stop.focus_style != nullptr);
        if (input.ring_count == 1) {
            start_adjusting(screen);
        }
    }
}

// first_focusable
// The ring's first focusable position from one end, or U8G2GL_NO_FOCUS.
//   screen  — the screen whose ring is searched
//   forward — true searches from the first entry, false from the last
uint8_t first_focusable(const u8g2gl_screen& screen, bool forward) {
    const uint8_t ring_count = screen.desc->input->ring_count;
    for (uint8_t k = 0; k < ring_count; ++k) {
        const uint8_t pos = forward ? k : static_cast<uint8_t>(ring_count - 1 - k);
        if (focusable(screen, pos)) {
            return pos;
        }
    }
    return U8G2GL_NO_FOCUS;
}

// move_focus
// Steps focus one focusable member forward or back. Unwrapped, the search
// stops at the end, so moving past it does nothing; wrapped, it continues from
// the other end and stops on returning to where it began. With nothing
// focused (no member was focusable when the screen activated), a move takes
// the first focusable member from the end it moves away from.
//   screen  — the active screen
//   forward — true for CW/NEXT, false for CCW/PREV
// Returns true when focus moved.
bool move_focus(u8g2gl_screen& screen, bool forward) {
    // --- Step 1: Nothing focused yet: enter the ring from its near end ---
    const u8g2gl_screen_input& input = *screen.desc->input;
    if (screen.focus_pos >= input.ring_count) {
        const uint8_t pos = first_focusable(screen, forward);
        if (pos == U8G2GL_NO_FOCUS) {
            return false;
        }
        focus_at(screen, pos);
        return true;
    }

    // --- Step 2: Step past unfocusable members, to an end or round it ---
    // ring_count - 1 steps at most: the last would bring a wrapped search back
    // to the start, which is not a move.
    int16_t pos = screen.focus_pos;
    for (uint8_t step = 1; step < input.ring_count; ++step) {
        pos = static_cast<int16_t>(pos + (forward ? 1 : -1));
        if (pos < 0 || pos >= input.ring_count) {
            if (!input.ring_wrap) {
                return false;
            }
            pos = forward ? 0 : static_cast<int16_t>(input.ring_count - 1);
        }
        if (focusable(screen, static_cast<uint8_t>(pos))) {
            focus_at(screen, static_cast<uint8_t>(pos));
            return true;
        }
    }
    return false;
}

// run_events
// Runs the events of object @p index that fire on @p trigger, in table order,
// stopping once one changes the active screen: the remaining entries belong to
// a screen no longer showing, and on the editor target its objects may already
// have been rebuilt.
//   screen  — the screen the event reached
//   target  — the object at @p index
//   index   — the object's index in the screen's array
//   trigger — what fired
void run_events(u8g2gl_screen& screen, u8g2gl_obj& target, uint8_t index, u8g2gl_trigger_t trigger) {
    const u8g2gl_screen_input& input = *screen.desc->input;
    for (uint8_t i = 0; i < input.event_count; ++i) {
        if (u8g2gl_get_active_screen() != &screen) {
            return;
        }
        const u8g2gl_obj_event& event = input.events[i];
        if (event.index != index || event.trigger != trigger) {
            continue;
        }
        switch (event.action) {
            case U8G2GL_ACTION_SCREEN_LOAD:
                u8g2gl_screen_load(event.screen);
                break;
            case U8G2GL_ACTION_SCREEN_BACK:
                u8g2gl_screen_back();
                break;
            case U8G2GL_ACTION_CALLBACK:
                if (event.callback != nullptr) {
                    event.callback(target, trigger);
                }
                break;
        }
    }
}

// What an input event did to the focused member, before any XML event runs.
struct input_outcome {
    bool fires;    // whether the event's own trigger (PRESS, LONG_PRESS) fires
    bool changed;  // whether the member's value was written
};

// press_member
// A press or long press on a member that is not being adjusted. A press first
// asks whether it can be: if so it is the press that starts adjusting, which
// fires nothing. Otherwise the member responds itself (a switch toggles), so
// its `press` callbacks see the new value.
//   screen  — the active screen, its focused member focusable
//   trigger — PRESS or LONG_PRESS
input_outcome press_member(u8g2gl_screen& screen, u8g2gl_trigger_t trigger) {
    if (trigger == U8G2GL_TRIGGER_LONG_PRESS) {
        return { true, false };
    }
    if (start_adjusting(screen)) {
        return { false, false };
    }
    return { true, focused_object(screen).on_press_input() };
}

// adjust_member
// An event for the member being adjusted. A step leaves it being adjusted; a
// finish or a stop ends that, except for a ring's only member, which starts
// again at once and before its events run, so a callback sees the state the
// next event will. Only there does a long press fire `long_press`: elsewhere
// stopping is what it was for.
//   screen — the active screen, its focused member being adjusted
//   what   — UP, DOWN, FINISH or STOP
input_outcome adjust_member(u8g2gl_screen& screen, u8g2gl_adjust_t what) {
    if (what == U8G2GL_ADJUST_UP || what == U8G2GL_ADJUST_DOWN) {
        return { false, focused_object(screen).on_adjust_input(what) };
    }
    const bool only_member = screen.desc->input->ring_count == 1;
    bool changed = false;
    if (what == U8G2GL_ADJUST_FINISH) {
        changed = focused_object(screen).on_adjust_input(what);
        screen.adjusting = false;
        screen.dirty = true;
    } else {
        stop_adjusting(screen);
    }
    if (only_member) {
        start_adjusting(screen);
    }
    return { what == U8G2GL_ADJUST_FINISH || only_member, changed };
}

}  // namespace

// u8g2gl_focus_enter
// Focuses an activated screen: the remembered position when it is still
// focusable, else the ring's first focusable member, else nothing.
//   screen    — the screen just activated
//   focus_pos — position to restore, or U8G2GL_NO_FOCUS
void u8g2gl_focus_enter(u8g2gl_screen& screen, uint8_t focus_pos) {
    // The screen's own scope, so FOCUS_GAINED reaches its ancestors whether
    // focus enters from dispatch, a screen load, or the application.
    const u8g2gl_event_scope event_scope(&screen);
    const uint8_t pos = focusable(screen, focus_pos) ? focus_pos : first_focusable(screen, true);
    focus_at(screen, pos);
}

// u8g2gl_focus_leave
// Unfocuses a screen being left, so its focused look and focus style are
// undone while it is off screen and a later load starts from the first member.
//   screen — the screen being deactivated
void u8g2gl_focus_leave(u8g2gl_screen& screen) {
    const u8g2gl_event_scope event_scope(&screen);
    focus_at(screen, U8G2GL_NO_FOCUS);
}

// u8g2gl_dispatch
// Maps one event onto the active screen's ring: a move, a press, or a step of
// the element being adjusted. The element responds first, then its XML events
// run, then its ancestors are offered the same events.
//   event — the event the application read from its hardware
bool u8g2gl_dispatch(u8g2gl_event_t event) {
    u8g2gl_screen* screen = u8g2gl_get_active_screen();
    const u8g2gl_screen_input* input = screen != nullptr ? screen->desc->input : nullptr;
    if (input == nullptr || input->ring == nullptr || input->ring_count == 0) {
        return false;  // §12.2: a screen with no ring ignores input
    }
    // Input is one of the places child events fire (focus moves, presses), so
    // it runs inside the active screen's scope. A press that loads another
    // screen opens that screen's scopes for its own focus changes, nested in
    // this one, and they close before control returns here.
    const u8g2gl_event_scope event_scope(screen);
    settle_adjusting(*screen);

    // --- Step 1: What the event means, to a ring and to an adjusted member ---
    u8g2gl_trigger_t trigger = U8G2GL_TRIGGER_PRESS;
    u8g2gl_adjust_t adjust = U8G2GL_ADJUST_FINISH;
    switch (event) {
        case U8G2GL_EVENT_ENCODER_CW:
        case U8G2GL_EVENT_BUTTON_NEXT:
            adjust = U8G2GL_ADJUST_UP;
            break;
        case U8G2GL_EVENT_ENCODER_CCW:
        case U8G2GL_EVENT_BUTTON_PREV:
            adjust = U8G2GL_ADJUST_DOWN;
            break;
        case U8G2GL_EVENT_ENCODER_CLICK:
        case U8G2GL_EVENT_BUTTON_PRESS:
            break;
        case U8G2GL_EVENT_ENCODER_LONG_CLICK:
        case U8G2GL_EVENT_BUTTON_LONG_PRESS:
            trigger = U8G2GL_TRIGGER_LONG_PRESS;
            adjust = U8G2GL_ADJUST_STOP;
            break;
        default:
            return false;
    }

    // --- Step 2: Move focus, unless the focused member takes the event ---
    const bool step = adjust == U8G2GL_ADJUST_UP || adjust == U8G2GL_ADJUST_DOWN;
    if (step && !screen->adjusting) {
        return move_focus(*screen, adjust == U8G2GL_ADJUST_UP);
    }
    if (!focusable(*screen, screen->focus_pos)) {
        return false;
    }

    // --- Step 3: The element's own response, before any event runs ---
    const uint8_t index = input->ring[screen->focus_pos].index;
    u8g2gl_obj& target = focused_object(*screen);
    const input_outcome outcome =
        screen->adjusting ? adjust_member(*screen, adjust) : press_member(*screen, trigger);

    // --- Step 4: Its events, then value_changed if input wrote the value ---
    if (outcome.fires) {
        run_events(*screen, target, index, trigger);
    }
    if (outcome.changed) {
        run_events(*screen, target, index, U8G2GL_TRIGGER_VALUE_CHANGED);
    }

    // --- Step 5: The same events, offered to its ancestors ---
    // Only while the screen is still showing: an event that loaded another
    // leaves this one's objects off screen, and on the editor target already
    // rebuilt.
    if (outcome.fires && u8g2gl_get_active_screen() == screen) {
        target.offer_child_event(trigger);
    }
    if (outcome.changed && u8g2gl_get_active_screen() == screen) {
        target.offer_child_event(U8G2GL_TRIGGER_VALUE_CHANGED);
    }
    return true;
}

// u8g2gl_get_focused
// The active screen's focused object, read from its ring position; nullptr
// with no screen or nothing focused.
u8g2gl_obj* u8g2gl_get_focused() {
    u8g2gl_screen* screen = u8g2gl_get_active_screen();
    const u8g2gl_screen_input* input = screen != nullptr ? screen->desc->input : nullptr;
    if (input == nullptr || screen->focus_pos >= input->ring_count) {
        return nullptr;
    }
    return screen->desc->objs[input->ring[screen->focus_pos].index];
}

// u8g2gl_screen_load
// Pushes the active screen with its focus position, dropping the oldest entry
// from a full stack, then activates the target at its first focusable member.
//   target — the screen to load
void u8g2gl_screen_load(u8g2gl_screen* target) {
    u8g2gl_screen* current = u8g2gl_get_active_screen();
    if (target == nullptr || target == current) {
        return;
    }
    if (current != nullptr) {
        // --- Step 1: Make room by dropping the oldest entry ---
        if (s_stack_depth == U8G2GL_SCREEN_STACK_DEPTH) {
            for (uint8_t i = 1; i < U8G2GL_SCREEN_STACK_DEPTH; ++i) {
                s_stack[i - 1] = s_stack[i];
            }
            --s_stack_depth;
        }
        // --- Step 2: Remember the screen and its focus before leaving it ---
        // Captured now: leaving the screen clears its focus position.
        s_stack[s_stack_depth] = { current, current->focus_pos };
        ++s_stack_depth;
    }
    u8g2gl_activate_screen(target, U8G2GL_NO_FOCUS);
}

// u8g2gl_screen_back
// Pops the stack and activates that screen at its remembered focus position.
bool u8g2gl_screen_back() {
    if (s_stack_depth == 0) {
        return false;
    }
    --s_stack_depth;
    const stack_entry entry = s_stack[s_stack_depth];
    u8g2gl_activate_screen(entry.screen, entry.focus_pos);
    return true;
}

uint8_t u8g2gl_screen_stack_depth() {
    return s_stack_depth;
}

void u8g2gl_screen_stack_clear() {
    s_stack_depth = 0;
}
