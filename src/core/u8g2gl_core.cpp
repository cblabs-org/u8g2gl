/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/u8g2gl_core.cpp
 * Purpose: Implements the frame. ui_handler() is the only function an
 *          application calls per loop, and its shape encodes three decisions
 *          worth knowing: the whole frame is redrawn or none of it is ([D-4]),
 *          the dirty flag gates the expensive sendBuffer rather than individual
 *          objects, and the return value is a sleep hint aggregated from every
 *          timer's and every widget's own deadline ([D-15]). Timers run first,
 *          and the dirty check follows the render, so a subject written by
 *          either leaves the frame dirty and the hint 0.
 *
 * Description: Tick-source registration, active-screen management, frame-level
 *              dirty gating, the ui_handler entry points (which run the
 *              host's timers before ticking widgets, §11.1), the two calls
 *              generated code makes into the frame — the per-object render
 *              wrapper (§11.3) and the frame-dirty subject observer (§13.5) —
 *              the blocked-loop repaint that shares the wrapper's state guard
 *              ([D-5]), the style `border` outline both of them draw (§10),
 *              u8g2gl_apply_clip(), the single owner of the clip-corner
 *              convention, u8g2gl_get_clip(), which reads the window back in
 *              that convention, u8g2gl_clip_scope, the one set-and-reset of an
 *              object's clip — its effective clip for the render wrapper, its
 *              content clip for a bound draw call inside it — and
 *              u8g2gl_nested_clip, the narrow-and-restore widget code uses
 *              inside that clip, and u8g2gl_event_scope, the reference to the
 *              tree whose child events can be delivered now
 *
 * Implements:
 * File scope:
 * - s_tick_cb, s_active_screen:        The application's clock and the screen driven
 * - s_resume_cb, s_resume_user_data:   The hook that wakes a sleeping loop
 * - s_in_handler:                      Suppresses that hook while ui_handler() runs
 * - s_timer_handler:                   Runs due timers; null until a timer is initialised
 * - s_event_scope:                     The innermost open child-event scope
 * - mark_screen_dirty():               The one place a screen becomes dirty
 * - draw_style_outline():              A style's `border` frame on the object's box
 * - u8g2gl_sleep_after_frame():        A deadline less the time the frame took
 *
 * Time and wake-up:
 * - u8g2gl_set_tick_cb(), u8g2gl_tick_now()
 * - u8g2gl_set_resume_cb(), u8g2gl_resume_notify()
 * - u8g2gl_set_timer_handler():        Installed by the first timer's init
 *
 * Screens and the dirty gate:
 * - u8g2gl_activate_screen():          Switch screens, deactivate before activate
 * - u8g2gl_set_active_screen(), u8g2gl_get_active_screen()
 * - u8g2gl_mark_dirty(), u8g2gl_frame_dirty_observer()
 *
 * Child-event scope:
 * - u8g2gl_event_scope: current(), objs(), parents(), count()
 *
 * Rendering and clipping:
 * - u8g2gl_render_object():            One object under visibility, clip and state guard
 * - u8g2gl_repaint_object():           The same, outside the frame
 * - u8g2gl_get_clip(), u8g2gl_apply_clip(): Read and set the clip window
 *
 * The frame:
 * - ui_handler():                      Timers, ticks, render if dirty, sleep hint
 * - ui_handler_run_in_period():        ui_handler() at most once per period
 */
#include "core/u8g2gl_core.h"
#include "core/u8g2gl_coord.h"
#include "draw/u8g2gl_draw.h"
#include "core/u8g2gl_state_saver.h"
#include "core/u8g2gl_tree.h"
#include "core/u8g2gl_private.h"

#include <type_traits>

// U8G2's header is `U8g2lib.h` in every distribution — the Arduino library, the
// pinned submodule (extern/u8g2/cppsrc/, checked by the root CMakeLists.txt) and
// the host test stub (test/stubs/) all spell it that way. The quoted fallback
// covers a build that puts U8G2 only on the quoted search path.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

// Module state. Two pointers, deliberately: the library drives one screen at a
// time and pulls time from the application rather than owning a clock, so there
// is nothing else to keep here.
static u8g2gl_tick_cb_t s_tick_cb = nullptr;
static u8g2gl_screen* s_active_screen = nullptr;

// The wake-up hook, and whether ui_handler() is on the stack. The second
// exists only to suppress the first: the loop is awake while ui_handler() runs
// (see u8g2gl_resume_notify()).
static u8g2gl_resume_cb_t s_resume_cb = nullptr;
static void* s_resume_user_data = nullptr;
static bool s_in_handler = false;

// The timers' handler, installed by u8g2gl_timer_init(). A pointer rather than
// a call by name, so that initialising a timer is what links the timer code.
static uint32_t (*s_timer_handler)(uint32_t now) = nullptr;

// u8g2gl_set_tick_cb
// Registers the application's clock. Time is pulled rather than pushed so the
// framework never has to own a timer or an interrupt.
//   cb — returns milliseconds since boot; millis() on Arduino
void u8g2gl_set_tick_cb(u8g2gl_tick_cb_t cb) {
    s_tick_cb = cb;
}

// u8g2gl_tick_now
// Current time via the registered callback.
uint32_t u8g2gl_tick_now() {
    // With no callback registered, time never advances. Every animation then
    // appears frozen while rendering still works, which is a confusing symptom
    // — but returning 0 is preferable to calling through a null pointer, and the
    // condition is obvious the first time anything is expected to move.
    return s_tick_cb ? s_tick_cb() : 0;
}

// u8g2gl_set_resume_cb
// Registers the hook that wakes a sleeping loop. Passing nullptr clears it.
//   cb        — function to call, or nullptr
//   user_data — handed back to cb
void u8g2gl_set_resume_cb(u8g2gl_resume_cb_t cb, void* user_data) {
    s_resume_cb = cb;
    s_resume_user_data = user_data;
}

// u8g2gl_resume_notify
// Fires the resume callback in the caller's context. Suppressed inside
// ui_handler(): a timer callback writing a subject, or a render writing one,
// happens while the loop is awake, and the handler's own return value (0 when
// the frame is left dirty, the timers' deadline otherwise) already tells the
// loop not to sleep. Firing there would make every such write a spurious wake.
void u8g2gl_resume_notify() {
    if (s_resume_cb != nullptr && !s_in_handler) {
        s_resume_cb(s_resume_user_data);
    }
}

// u8g2gl_set_timer_handler
// Installs the function ui_handler() runs due timers with.
//   handler — u8g2gl_timer_handler(), from u8g2gl_timer_init()
void u8g2gl_set_timer_handler(uint32_t (*handler)(uint32_t now)) {
    s_timer_handler = handler;
}

// mark_screen_dirty
// The single place a screen becomes dirty. Fires the resume callback on the
// clean to dirty transition only: while the frame is already dirty a draw is
// already owed and the loop already woken, so a callback per write would be a
// storm on every subject write (LVGL fires per call).
//   screen — screen to mark
static void mark_screen_dirty(u8g2gl_screen* screen) {
    const bool was_clean = !screen->dirty;
    screen->dirty = true;
    if (was_clean) {
        u8g2gl_resume_notify();
    }
}

// u8g2gl_activate_screen
// Switches the active screen, running the outgoing screen's deactivate hook
// before the incoming screen's activate hook so the two never overlap. Focus
// leaves the outgoing screen first, while its objects are still configured,
// and enters the incoming one last, after its activate hook, so a hook that
// shows or hides members decides what can take focus. Focus is reached only
// through the screen's input tables, so a firmware with no ring links none of it.
//
// Either hook may ask for another screen. While the outgoing one's runs no
// screen is active, so the request cannot leave it a second time, for ever; the
// change already under way then wins. One asked for by the incoming screen's
// wins over this one, which must not take focus after it.
//   screen    — the screen to make active, or nullptr to leave none active
//   focus_pos — ring position to restore, or U8G2GL_NO_FOCUS for the first
void u8g2gl_activate_screen(u8g2gl_screen* screen, uint8_t focus_pos) {
    if (s_active_screen) {
        const u8g2gl_screen_desc& leaving = *s_active_screen->desc;
        if (leaving.input != nullptr) {
            leaving.input->leave_fn(*s_active_screen);
        }
        s_active_screen = nullptr;
        if (leaving.deactivate_fn) {
            leaving.deactivate_fn();
        }
    }
    s_active_screen = screen;
    if (screen) {
        // Force the first frame. A newly activated screen has changed nothing by
        // its own reckoning, so without this the dirty gate would suppress its
        // initial paint and the display would keep showing the previous screen
        // until something unrelated happened to change.
        mark_screen_dirty(screen);
        if (screen->desc->activate_fn) {
            screen->desc->activate_fn();
        }
        if (s_active_screen == screen && screen->desc->input != nullptr) {
            screen->desc->input->enter_fn(*screen, focus_pos);
        }
    }
}

// u8g2gl_set_active_screen
// The public switch: focus goes to the ring's first focusable member.
//   screen — the screen to make active, or nullptr to leave none active
void u8g2gl_set_active_screen(u8g2gl_screen* screen) {
    u8g2gl_activate_screen(screen, U8G2GL_NO_FOCUS);
}

u8g2gl_screen* u8g2gl_get_active_screen() {
    return s_active_screen;
}

void u8g2gl_mark_dirty() {
    if (s_active_screen) {
        mark_screen_dirty(s_active_screen);
    }
}

// Generated code passes u8g2gl_frame_dirty_observer straight to add_observer().
// Proving the signature here makes a drift in u8g2gl_observer_cb a library
// build error rather than a generated-code build error in someone's project.
static_assert(
    std::is_same<decltype(&u8g2gl_frame_dirty_observer), u8g2gl_observer_cb>::value,
    "u8g2gl_frame_dirty_observer must match u8g2gl_observer_cb"
);

// u8g2gl_frame_dirty_observer
// Adapts u8g2gl_mark_dirty() to the observer signature. There is deliberately
// no per-subject or per-screen state: whichever screen is active is the one
// that may show the value.
//   user_data — unused
void u8g2gl_frame_dirty_observer(void* /*user_data*/) {
    u8g2gl_mark_dirty();
}

// The innermost open child-event scope; nullptr when none is open. A third
// pointer of module state, and the only one that lives on the C++ stack: each
// scope links to the one it replaced, so nesting needs no fixed-depth array.
static const u8g2gl_event_scope* s_event_scope = nullptr;

// u8g2gl_event_scope::u8g2gl_event_scope
// Opens a scope over a tree given as its arrays, replacing the open one.
//   objs    — the tree's objects, document order
//   parents — parent index per object, or nullptr for each object's own
//   count   — entries in both arrays
u8g2gl_event_scope::u8g2gl_event_scope(u8g2gl_obj* const* objs, const uint8_t* parents, uint8_t count)
    : previous_(s_event_scope), objs_(objs), parents_(parents), count_(count) {
    s_event_scope = this;
}

// u8g2gl_event_scope::u8g2gl_event_scope
// Opens a scope over a screen's tree; a null screen is an empty tree, which
// still replaces the open scope, so nothing outside it is reached by mistake.
//   screen — the screen whose tree is in scope, or nullptr
u8g2gl_event_scope::u8g2gl_event_scope(const u8g2gl_screen* screen)
    : u8g2gl_event_scope(screen != nullptr ? screen->desc->objs : nullptr,
                         screen != nullptr ? screen->desc->parents : nullptr,
                         screen != nullptr ? screen->desc->obj_count : 0) {}

// u8g2gl_event_scope::u8g2gl_event_scope
// The escape hatch's scope. An object repainting itself while the loop is
// blocked belongs to the active screen, as mark_dirty() already assumes; but
// inside an open scope (the editor host's) that scope's tree is the one the
// object is in, so it is kept.
u8g2gl_event_scope::u8g2gl_event_scope()
    : u8g2gl_event_scope(s_event_scope != nullptr ? s_event_scope->objs_
                                                  : (s_active_screen != nullptr ? s_active_screen->desc->objs : nullptr),
                         s_event_scope != nullptr ? s_event_scope->parents_
                                                  : (s_active_screen != nullptr ? s_active_screen->desc->parents : nullptr),
                         s_event_scope != nullptr ? s_event_scope->count_
                                                  : (s_active_screen != nullptr ? s_active_screen->desc->obj_count : 0)) {}

u8g2gl_event_scope::~u8g2gl_event_scope() {
    s_event_scope = previous_;
}

const u8g2gl_event_scope* u8g2gl_event_scope::current() {
    return s_event_scope;
}

u8g2gl_obj* const* u8g2gl_event_scope::objs() const {
    return objs_;
}

const uint8_t* u8g2gl_event_scope::parents() const {
    return parents_;
}

uint8_t u8g2gl_event_scope::count() const {
    return count_;
}

// draw_style_outline
// Draws a style's `border` (§10): a frame of its width on the object's own box,
// in its draw colour and corner radius, unless the object already frames its
// box itself (draws_own_outline(): the button, the progress bar and the
// switch), where a second pass would erase the first under xor. The one
// implementation both render paths call, so
// the frame and the repaint cannot draw two different outlines. Runs inside
// the caller's clip and state guard, so it needs neither of its own.
//   display — the application's U8G2 instance, clip already set
//   obj     — the object just rendered
static void draw_style_outline(U8G2& display, const u8g2gl_obj& obj) {
    const u8g2gl_style style = obj.get_resolved_style();
    if (style.border == 0 || obj.draws_own_outline()) {
        return;
    }
    display.setDrawColor(static_cast<uint8_t>(style.draw_color));
    u8g2gl_draw_styled_border(display, obj.get_x(), obj.get_y(), obj.get_width(), obj.get_height(), style.border, style,
                              style.get_radius());
}

// u8g2gl_render_object
// Renders one object with the framework's containment around it: effective
// visibility, effective clip, and the state guard — the caller's U8G2 state
// saved, the framework's text baseline established, the caller's restored —
// then its style `border` outline inside the same containment.
//   display — the application's U8G2 instance
//   objs    — flat object array in document order
//   parents — parallel parent-index array, or nullptr for each object's own
//   index   — object to render
void u8g2gl_render_object(
    U8G2& display,
    u8g2gl_obj* const* objs,
    const uint8_t* parents,
    uint8_t index
) {
    // --- Step 1: Skip an object hidden by itself or any ancestor ---
    // This also rejects a null array or a null entry on the chain, so objs[index]
    // is safe to dereference below.
    if (!u8g2gl_is_effectively_visible(objs, parents, index)) {
        return;
    }

    // --- Step 2: Guard the ambient state, then set the effective clip ---
    // Declared in this order so they unwind in the reverse: the clip is reset
    // to the full display first, then the caller's state is restored. Neither
    // touches the other's state.
    u8g2gl_state_saver saver(display);
    const u8g2gl_clip_scope clip(display, objs, parents, index, U8G2GL_CLIP_EFFECTIVE);

    // --- Step 3: Draw, unless there is nothing left to draw into ---
    // An empty clip is the normal outcome for an element wholly outside its
    // container; one wholly above or left of the display has no pixel either.
    // There is no pixel it could legitimately set.
    if (!clip.drawable()) {
        return;
    }
    objs[index]->render(display);

    // --- Step 4: The style outline, over what render() drew ---
    // Still inside the clip and the guard. Children come later in document
    // order, so they draw over a container's outline.
    draw_style_outline(display, *objs[index]);
}

// u8g2gl_repaint_object
// Clears and re-renders one object outside the frame, under the same state
// guard as u8g2gl_render_object(), clipped to its own bounds, outline included.
//   display — the application's U8G2 instance
//   obj     — the object to repaint
bool u8g2gl_repaint_object(U8G2& display, u8g2gl_obj& obj) {
    // --- Step 1: Guard the ambient state ---
    // Before anything is drawn, so the clear below cannot leave draw colour 0
    // behind for the caller.
    u8g2gl_state_saver saver(display);

    // --- Step 2: Clip to the object's own bounds ---
    // No framework clip is in force on this path, and without one a marquee
    // draws across the whole row. A rejected rect leaves the display untouched,
    // so there is nothing to clear or reset.
    const u8g2gl_rect bounds = { obj.get_x(), obj.get_y(), obj.get_width(), obj.get_height() };
    if (!u8g2gl_apply_clip(display, bounds)) {
        return false;
    }

    // --- Step 3: Clear, then draw ---
    // The buffer still holds the previous frame here, so the object's old
    // pixels must go first ([D-5]).
    display.setDrawColor(0);
    u8g2gl_draw_box(display, bounds.x, bounds.y, bounds.w, bounds.h);
    obj.render(display);

    // --- Step 4: The style outline, as the frame path draws it ---
    // Before the clip is reset, so it stays inside the object's bounds; the
    // clear above erased the old outline along with everything else.
    draw_style_outline(display, obj);

    // --- Step 5: Leave the full display clipped, as between objects ---
    display.setMaxClipWindow();
    return true;
}

// u8g2gl_clip_scope
// Sets the clip window to one of an object's clip regions, through the
// functions that own those rules — u8g2gl_content_clip() or
// u8g2gl_effective_clip() for the rect and u8g2gl_apply_clip() for the
// window — and nothing else.
//   display — receives the clip window
//   objs    — flat array, document order
//   parents — parallel index array, or nullptr for each object's own
//   index   — the object whose clip is wanted
//   region  — its content, or its effective clip
u8g2gl_clip_scope::u8g2gl_clip_scope(
    U8G2& display,
    u8g2gl_obj* const* objs,
    const uint8_t* parents,
    uint8_t index,
    u8g2gl_clip_region_t region
)
    : display_(display),
      // u8g2gl_apply_clip() rejects an empty rect itself, leaving the display
      // untouched, so an empty clip needs no check of its own here.
      applied_(u8g2gl_apply_clip(display, region == U8G2GL_CLIP_EFFECTIVE ? u8g2gl_effective_clip(objs, parents, index)
                                                                          : u8g2gl_content_clip(objs, parents, index))) {
}

// ~u8g2gl_clip_scope
// Resets the window this guard set. The full display is the right state to
// leave, because no framework clip is ever nested inside another's active clip
// — each is computed from its ancestors — so there is nothing to put back.
// Nothing is reset when nothing was set.
u8g2gl_clip_scope::~u8g2gl_clip_scope() {
    if (applied_) {
        display_.setMaxClipWindow();
    }
}

// u8g2gl_nested_clip
// Reads the window in force, narrows it to its intersection with `rect`, and
// keeps what it read for the destructor. The intersection, not `rect`, is
// applied, so a guard can never widen past the clip it was constructed in.
//   display — receives the clip window
//   rect    — the region to allow; only its overlap with the window is used
u8g2gl_nested_clip::u8g2gl_nested_clip(U8G2& display, const u8g2gl_rect& rect)
    : display_(display),
      saved_(u8g2gl_get_clip(display)),
      // An empty intersection is rejected by u8g2gl_apply_clip(), which then
      // leaves the window untouched, so it needs no check of its own here.
      applied_(u8g2gl_apply_clip(display, u8g2gl_rect_intersect(rect, saved_))) {
}

// ~u8g2gl_nested_clip
// Puts back the window found at construction, through u8g2gl_apply_clip() so
// that function stays the one caller of setClipWindow(). Nothing is restored
// when nothing was set: the window is still the one found.
u8g2gl_nested_clip::~u8g2gl_nested_clip() {
    if (applied_) {
        u8g2gl_apply_clip(display_, saved_);
    }
}

// u8g2gl_get_clip
// Reads the window from U8G2's state struct, the far corner clamped to the
// display as u8g2gl_apply_clip() clamps it, so the two are inverses.
//   display — the U8G2 instance whose window is read
u8g2gl_rect u8g2gl_get_clip(const U8G2& display) {
    // --- Step 1: Read the window and the display size ---
    // U8G2's accessors are not const-qualified though neither writes, so the
    // const display is cast for the two reads; nothing is modified.
    U8G2& readable = const_cast<U8G2&>(display);
    const u8g2_t* u8g2 = readable.getU8g2();
    const int32_t display_w = static_cast<int32_t>(readable.getDisplayWidth());
    const int32_t display_h = static_cast<int32_t>(readable.getDisplayHeight());
    const int32_t x0 = static_cast<int32_t>(u8g2->clip_x0);
    const int32_t y0 = static_cast<int32_t>(u8g2->clip_y0);
    int32_t x1 = static_cast<int32_t>(u8g2->clip_x1);
    int32_t y1 = static_cast<int32_t>(u8g2->clip_y1);

    // --- Step 2: Clamp the far corner to the display ---
    // setMaxClipWindow() records the largest u8g2_uint_t, which is wider than
    // any display and, under U8G2_16BIT, wider than int16_t: clamped, "no
    // clip" reads as the whole display.
    if (x1 > display_w) {
        x1 = display_w;
    }
    if (y1 > display_h) {
        y1 = display_h;
    }

    // --- Step 3: The rect, empty if the window has no area left ---
    // A window wholly off the display, which u8g2gl_apply_clip() never sets,
    // reads as an empty rect rather than a negative size.
    const int32_t w = x1 > x0 ? x1 - x0 : 0;
    const int32_t h = y1 > y0 ? y1 - y0 : 0;
    return {static_cast<int16_t>(x0 > INT16_MAX ? INT16_MAX : x0), static_cast<int16_t>(y0 > INT16_MAX ? INT16_MAX : y0),
            static_cast<int16_t>(w), static_cast<int16_t>(h)};
}

// u8g2gl_apply_clip
// Converts a rect to setClipWindow() corners. The convention (exclusive second
// corner) and the evidence for it are documented on the declaration, which is
// the one place to change if PR-06's pixel test disagrees.
//   display — receives the clip window
//   clip    — region in device pixels; may be empty or partly negative
bool u8g2gl_apply_clip(U8G2& display, const u8g2gl_rect& clip) {
    // --- Step 1: Reject a rect with no area ---
    if (clip.w <= 0 || clip.h <= 0) {
        return false;
    }

    // --- Step 2: Compute the corners, exclusive at the far edge ---
    // In int32_t: x + w can leave int16_t, and int may be 16-bit.
    int32_t x0 = clip.x;
    int32_t y0 = clip.y;
    int32_t x1 = static_cast<int32_t>(clip.x) + clip.w;
    int32_t y1 = static_cast<int32_t>(clip.y) + clip.h;

    // --- Step 3: Clamp both corners to the display ---
    // U8G2 takes unsigned coordinates, so a negative near corner would wrap to
    // a huge value rather than clip. The far corner is clamped too, so the
    // window never names a column or row past the display and always fits
    // u8g2_uint_t, whatever its width on this build.
    const int32_t display_w = static_cast<int32_t>(display.getDisplayWidth());
    const int32_t display_h = static_cast<int32_t>(display.getDisplayHeight());
    if (x0 < 0) {
        x0 = 0;
    }
    if (y0 < 0) {
        y0 = 0;
    }
    if (x1 > display_w) {
        x1 = display_w;
    }
    if (y1 > display_h) {
        y1 = display_h;
    }

    // --- Step 4: Reject a rect with no pixel on the display ---
    // With an exclusive far corner, x1 <= x0 means no column survives: the rect
    // lay wholly left of, or wholly right of, the display (likewise rows).
    if (x1 <= x0 || y1 <= y0) {
        return false;
    }

    display.setClipWindow(u8g2gl_coord_clamp(x0), u8g2gl_coord_clamp(y0),
                          u8g2gl_coord_clamp(x1), u8g2gl_coord_clamp(y1));
    return true;
}

// u8g2gl_sleep_after_frame
// Converts a deadline measured at `now` into the sleep the caller can still
// take, after whatever the frame (timer callbacks, ticks, rendering) consumed.
//   now           — the tick the deadline was measured against
//   next_deadline — milliseconds from `now`, or U8G2GL_IDLE
static uint32_t u8g2gl_sleep_after_frame(uint32_t now, uint32_t next_deadline) {
    if (next_deadline == U8G2GL_IDLE) {
        return U8G2GL_IDLE;
    }

    // The deadline was measured before rendering, and rendering is not free —
    // a full redraw plus sendBuffer can take several milliseconds on a slow bus.
    // Re-read the clock and subtract what the frame consumed, otherwise the
    // caller sleeps for the full interval on top of the time already spent and
    // every animation runs progressively late.
    uint32_t elapsed = u8g2gl_tick_now() - now;
    if (next_deadline <= elapsed) {
        return 0;  // The frame overran its own deadline: due again immediately.
    }
    return next_deadline - elapsed;
}

// ui_handler
// One frame: run due timers, tick every widget, redraw if anything changed, and
// report how long the caller may sleep. This is the whole of the framework's
// per-loop work.
//   display — the application's U8G2 instance; the framework only draws into it
uint32_t ui_handler(U8G2& display) {
    // Mark the loop awake for the whole call, on every exit path. Not nested
    // and not re-entrant: ui_handler() must not be called from a timer
    // callback (§11.1), so a plain flag suffices.
    struct handler_scope {
        handler_scope() { s_in_handler = true; }
        ~handler_scope() { s_in_handler = false; }
    } const in_handler;

    uint32_t now = u8g2gl_tick_now();

    // --- Step 1: Run due timers, before any widget ticks ---
    // First, so a subject a timer writes (the wall clock's time, say) has
    // reached its bound widgets and marked the frame dirty before Step 3
    // decides whether to draw: the new value appears in this frame, not the
    // next. Timers are data rather than screen state, so they run, and their
    // deadline counts, with no screen active at all.
    uint32_t next_deadline = s_timer_handler != nullptr ? s_timer_handler(now) : U8G2GL_IDLE;
    if (!s_active_screen) {
        return u8g2gl_sleep_after_frame(now, next_deadline);
    }

    // --- Step 2: Tick all widgets, and keep the earlier deadline ---
    // Tick runs inside the active screen's child-event scope, so an event a
    // widget detects here reaches its ancestors. Scoped per step, not once for
    // both: a hook may change the active screen, and the render must then be
    // scoped to the screen it actually draws.
    if (s_active_screen->desc->tick_fn) {
        const u8g2gl_event_scope event_scope(s_active_screen);
        next_deadline = u8g2gl_min(next_deadline, s_active_screen->desc->tick_fn(now));
    }

    // --- Step 3: Render the whole frame, or none of it ---
    // There is no per-object skipping: clearBuffer() has wiped the buffer, so an
    // object that declined to draw would leave a hole rather than its previous
    // appearance ([D-4]). The gate is the whole frame, and what it saves is the
    // sendBuffer below — the SPI or I2C transfer, which dominates frame cost.
    // The flag is cleared BEFORE drawing, not after sendBuffer(): a subject
    // written during the render (an observer, a widget's render path) then
    // sets it again and the change is drawn next call. Cleared afterwards, that
    // write would be erased with the flag, and the display would stay stale
    // until something unrelated dirtied the frame.
    if (s_active_screen->dirty) {
        s_active_screen->dirty = false;
        display.clearBuffer();
        if (s_active_screen->desc->render_fn) {
            // The measurement a label takes while drawing raises its events
            // here (OVERFLOW_CHANGED), so the render is scoped as the tick is.
            const u8g2gl_event_scope event_scope(s_active_screen);
            s_active_screen->desc->render_fn(display);
        }
        display.sendBuffer();
    }

    // --- Step 4: Convert the deadline into a sleep the caller can use ---
    // A frame left dirty by the render is work already pending: no sleep.
    if (s_active_screen->dirty) {
        return 0;
    }
    return u8g2gl_sleep_after_frame(now, next_deadline);
}

// ui_handler_run_in_period
// Rate-limits ui_handler to at most one run per period. Convenience for loops
// that would rather cap the update rate than act on a returned deadline.
//   display   — the application's U8G2 instance
//   period_ms — minimum interval between actual handler runs
uint32_t ui_handler_run_in_period(U8G2& display, uint32_t period_ms) {
    // Function-local statics: this wrapper is a single global rate limiter, not
    // per-screen state. Calling it for two displays would have them share the
    // same period, which is a limitation of the convenience rather than a bug —
    // ui_handler() itself is stateless and should be used directly in that case.
    static uint32_t s_last_period_tick = 0;
    static bool s_period_initialized = false;

    uint32_t now = u8g2gl_tick_now();
    if (!s_period_initialized || (now - s_last_period_tick) >= period_ms) {
        s_period_initialized = true;
        s_last_period_tick = now;
        return ui_handler(display);
    }
    // Skipped: the rest of the period, which is at least 1 here, so a loop that
    // sleeps for the answer wakes when there is work to do and does not spin.
    return period_ms - (now - s_last_period_tick);
}
