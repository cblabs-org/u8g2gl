/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/u8g2gl_obj.cpp
 *
 * Purpose: Implements the base object. Two thirds of this file is trivial
 *          accessor plumbing; the part worth reading is the data-binding system
 *          from "Data Binding System" onward, which is where objects and
 *          subjects are wired together and where the only non-obvious design
 *          decisions in the file live.
 *
 *          Binding is what makes the framework declarative: generated code says
 *          "this label shows that subject" once at init, and thereafter the
 *          subject notifies the object directly. Nothing polls.
 *
 * Description: Accessors for geometry, flags, parent index, dirty state and
 *              style; default no-op implementations of the virtual lifecycle;
 *              child-event delivery up the tree in scope; and the shared
 *              binding pool with its observer callbacks:
 *              u8g2gl_set_binding_pool() takes the pool the generated code
 *              sizes, or a hand-written application's; there is none until
 *              then (§16)
 *
 * Implements:
 * - u8g2gl_obj: the base object
 *
 *     Geometry:
 *     - set_coords(), set_x(), set_y(), set_width(), set_height()
 *     - get_x(), get_y(), get_width(), get_height()
 *     - on_size_changed():     Default no-op hook
 *
 *     Flags, visibility and hierarchy:
 *     - set_flag(), clear_flag(), has_flag()
 *     - set_hidden(), is_hidden(), set_disabled(), is_disabled()
 *     - set_overflow(), get_overflow()
 *     - set_parent_index(), get_parent_index()
 *     - mark_dirty(), is_dirty(), clear_dirty()
 *
 *     Lifecycle defaults:
 *     - tick(), render(), render_animation_update(), draws_own_outline()
 *     - attach_rows(), attach_buffer(), on_view_ready()
 *
 *     Style and focus:
 *     - set_look(), apply_style(), clear_style()
 *     - lay_style(), restyled(): What those share
 *     - set_focused(), is_focused()
 *     - draws_inverted():      Whether render() draws the inverted look now
 *     - begin_inverted_box():  Fill the box for the inverted look; the content colour
 *     - get_resolved_style():  The look as it is, or combine_styles()
 *     - combine_styles():      The look, then the applied style, then the focus style
 *     - on_font_changed():     Default no-op hook
 *
 *     Input and child events:
 *     - on_press_input(), on_adjust_input(), on_child_event(): Defaults that handle nothing
 *     - is_adjusting():        Read from the active screen, which holds the state
 *     - offer_child_event():   Deliver an event up the tree in scope
 *
 *     Bindings:
 *     - add_flag_binding():    Behind every bind_flag_if_*()
 *     - bind_flag_if_eq(), bind_flag_if_not_eq(), bind_flag_if_gt(), bind_flag_if_lt()
 *     - bind_text(), bound_text(), on_text_bound(), on_text_binding_changed()
 *     - bind_int_text():       Behind both int forms of bind_text()
 *     - format_plain(), format_printf(): An int binding's two formatters; only
 *                              the second refers to snprintf()
 *     - remove_binding_observer(): Unregister a slot from its subject
 *     - get_bound_text_subject(), get_bound_text_fmt(), get_bound_text_type()
 *     - add_value_binding(), bound_value_subject()
 *     - binding_object(), binding_subject(): Undo a handle's type erasure
 *     - bind_x(), bind_y(), bind_width(), bind_height()
 *     - on_x_bound(), on_y_bound(), on_width_bound(), on_height_bound()
 *     - carry_descendants():   Move every descendant by this object's move
 *     - shift_position_origins(): Move a carried object's bind_x() and bind_y()
 *                              origins by the same amount
 *
 * - u8g2gl_set_binding_pool():         Install the caller's pool before any binding exists;
 *                                      nullptr returns to having none
 *
 * File scope:
 * - s_pool, s_pool_count, s_per_obj_max: The binding pool and its caps
 * - default_look:                      What an element with no look draws with
 * - s_combine_styles_:                 combine_styles(), once a style is applied or focused
 * - u8g2gl_focus_style_of():           A focused object's focus style, from the active ring
 * - u8g2gl_pool_in_use():              Whether any slot holds a binding
 * - u8g2gl_condition_holds():          Whether one flag binding's condition holds now
 * - u8g2gl_on_binding_flag_change():   The flag bindings' observer callback: sets the
 *                                      flag while any of the object's conditions holds
 * - u8g2gl_find_text_binding():        The object's text binding, if any
 * - u8g2gl_allocate_binding():         Claim a slot, within the per-object cap
 * - u8g2gl_register_value_binding():   Claim a slot and an observer without calling back;
 *                                      nullptr, nothing consumed, on failure
 * - u8g2gl_bind_position():            A value binding carrying its container origin
 * - u8g2gl_bound_coord():              A subject's value plus an origin, clamped
 * - u8g2gl_position_origin():          A position binding's origin
 * - u8g2gl_tree_parent():              A parent index, from the table when there is one
 * - u8g2gl_descends_from():            Whether one index lies inside another
 */
#include "core/u8g2gl_obj.h"
#include "core/u8g2gl_coord.h"
#include "core/u8g2gl_core.h"
#include "core/u8g2gl_format_private.h"
#include "core/u8g2gl_private.h"
#include "input/u8g2gl_input.h"

#include <cstdio>
#include <cstdlib>
#include <new>

// U8G2's header is `U8g2lib.h` in every distribution — the Arduino library, the
// pinned submodule (extern/u8g2/cppsrc/, checked by the root CMakeLists.txt) and
// the host test stub (test/stubs/) all spell it that way. The quoted fallback
// covers a build that puts U8G2 only on the quoted search path.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

// Geometry setters — set_coords() and the four per-axis setters below all
// guard mark_dirty() on the value actually changing. Without the guard, a
// caller that re-sets an unchanged coordinate every tick (an animation, or a
// binding observer re-notifying with the same value) would dirty the frame on
// every call and defeat §11.2's gate — the exact cost the gate exists to
// avoid. A real change is still marked immediately, so no repaint is lost.
// A change of width or height (never a pure move) also calls on_size_changed(),
// so a widget that caches a measurement against its size can discard it.
// A change of x or y carries every descendant by the same amount
// (carry_descendants(), below the binding pool), so an element keeps the place
// it was given inside its container when the container moves (§7.2). A resize
// carries nothing.

void u8g2gl_obj::on_size_changed() {}

void u8g2gl_obj::set_coords(int16_t x, int16_t y, int16_t w, int16_t h) {
    if (x == x_ && y == y_ && w == w_ && h == h_) {
        return;
    }
    const bool size_changed = (w != w_) || (h != h_);
    const int32_t dx = static_cast<int32_t>(x) - x_;
    const int32_t dy = static_cast<int32_t>(y) - y_;
    x_ = x;
    y_ = y;
    w_ = w;
    h_ = h;
    if (size_changed) {
        on_size_changed();
    }
    if (dx != 0 || dy != 0) {
        carry_descendants(dx, dy);
    }
    mark_dirty();
}

void u8g2gl_obj::set_x(int16_t x) {
    if (x == x_) {
        return;
    }
    const int32_t dx = static_cast<int32_t>(x) - x_;
    x_ = x;
    carry_descendants(dx, 0);
    mark_dirty();
}

void u8g2gl_obj::set_y(int16_t y) {
    if (y == y_) {
        return;
    }
    const int32_t dy = static_cast<int32_t>(y) - y_;
    y_ = y;
    carry_descendants(0, dy);
    mark_dirty();
}

void u8g2gl_obj::set_width(int16_t w) {
    if (w == w_) {
        return;
    }
    w_ = w;
    on_size_changed();
    mark_dirty();
}

void u8g2gl_obj::set_height(int16_t h) {
    if (h == h_) {
        return;
    }
    h_ = h;
    on_size_changed();
    mark_dirty();
}

int16_t u8g2gl_obj::get_x() const {
    return x_;
}

int16_t u8g2gl_obj::get_y() const {
    return y_;
}

int16_t u8g2gl_obj::get_width() const {
    return w_;
}

int16_t u8g2gl_obj::get_height() const {
    return h_;
}

void u8g2gl_obj::set_flag(uint8_t flag) {
    flags_ |= flag;
}

void u8g2gl_obj::clear_flag(uint8_t flag) {
    flags_ &= static_cast<uint8_t>(~flag);
}

bool u8g2gl_obj::has_flag(uint8_t flag) const {
    return (flags_ & flag) != 0;
}

// u8g2gl_obj::set_hidden
// Live defect fix (PR-3R WO1): this is public API reachable from imperative
// code (obj->set_hidden(true)), not only from the flag-binding path, where
// u8g2gl_on_binding_flag_change() already calls mark_dirty() every time.
// Without the guard below, hiding or showing a static object left the frame
// dirty flag untouched, so §11.2's gate skipped sendBuffer() and the display
// never updated.
//   h — same value as is_hidden() would already report is a no-op: nothing
//       visible changed, so no frame is scheduled
void u8g2gl_obj::set_hidden(bool h) {
    if (h == is_hidden()) {
        return;
    }
    if (h) {
        set_flag(U8G2GL_FLAG_HIDDEN);
    } else {
        clear_flag(U8G2GL_FLAG_HIDDEN);
    }
    mark_dirty();
}

bool u8g2gl_obj::is_hidden() const {
    return has_flag(U8G2GL_FLAG_HIDDEN);
}

// u8g2gl_obj::set_disabled
// Same live-defect fix and reasoning as set_hidden() above.
void u8g2gl_obj::set_disabled(bool d) {
    if (d == is_disabled()) {
        return;
    }
    if (d) {
        set_flag(U8G2GL_FLAG_DISABLED);
    } else {
        clear_flag(U8G2GL_FLAG_DISABLED);
    }
    mark_dirty();
}

bool u8g2gl_obj::is_disabled() const {
    return has_flag(U8G2GL_FLAG_DISABLED);
}

// u8g2gl_obj::set_overflow
// A flag rather than a field, so an object stays the size it was. Changes
// what is drawn, so marks the frame dirty like set_hidden() (§11.2).
//   overflow — U8G2GL_OVERFLOW_CLIP or U8G2GL_OVERFLOW_VISIBLE
void u8g2gl_obj::set_overflow(u8g2gl_overflow_t overflow) {
    if (overflow == get_overflow()) {
        return;
    }
    if (overflow == U8G2GL_OVERFLOW_VISIBLE) {
        set_flag(U8G2GL_FLAG_OVERFLOW_VISIBLE);
    } else {
        clear_flag(U8G2GL_FLAG_OVERFLOW_VISIBLE);
    }
    mark_dirty();
}

u8g2gl_overflow_t u8g2gl_obj::get_overflow() const {
    return has_flag(U8G2GL_FLAG_OVERFLOW_VISIBLE) ? U8G2GL_OVERFLOW_VISIBLE : U8G2GL_OVERFLOW_CLIP;
}

void u8g2gl_obj::set_parent_index(uint8_t idx) {
    if (idx == parent_index_) {
        return;
    }
    parent_index_ = idx;
    mark_dirty();
}

uint8_t u8g2gl_obj::get_parent_index() const {
    return parent_index_;
}

void u8g2gl_obj::mark_dirty() {
    flags_ |= U8G2GL_FLAG_DIRTY;
    u8g2gl_mark_dirty();   // gate the frame
}

bool u8g2gl_obj::is_dirty() const {
    return has_flag(U8G2GL_FLAG_DIRTY);
}

void u8g2gl_obj::clear_dirty() {
    clear_flag(U8G2GL_FLAG_DIRTY);
}

uint32_t u8g2gl_obj::tick(uint32_t /*now_ms*/) {
    return U8G2GL_IDLE;
}

void u8g2gl_obj::render(U8G2& /*display*/) {
    // Default: no-op
}

// u8g2gl_obj::draws_own_outline
// Default: the element frames nothing of its own, so the framework draws a
// style's `border` outline for it. Only an element whose render() already
// draws that frame answers true: the button, the progress bar and the switch.
bool u8g2gl_obj::draws_own_outline() const {
    return false;
}

// u8g2gl_obj::attach_rows
// Default: an element with no <data> keeps no storage, so a view handed to it
// is ignored. A collection widget overrides this and keeps its view (§9.2).
void u8g2gl_obj::attach_rows(uint8_t /*data_index*/, const u8g2gl_rows& /*rows*/) {
}

// u8g2gl_obj::attach_buffer
// Default: an element with no <buffer> keeps no bytes, so a block handed to it
// is ignored. A widget declaring one overrides this and keeps it (§9.7).
void u8g2gl_obj::attach_buffer(uint8_t /*buffer_index*/, uint8_t* /*bytes*/, size_t /*size*/) {
}

// u8g2gl_obj::on_view_ready
// Default: an element with no <view> of its own has nothing to prepare. A
// layout + C++ widget overrides it to adjust its elements once they exist.
void u8g2gl_obj::on_view_ready() {
}

void u8g2gl_obj::render_animation_update(U8G2& /*display*/, uint32_t /*now_ms*/) {
    // Default: no-op
}

// --- Style (§10, §13.7) ---

// What an element with no look draws with: every property at its default.
static constexpr u8g2gl_style default_look;

// combine_styles(), once anything can need it. Null until the first applied
// style or styled focus. Volatile, because a compiler that sees only one
// function is ever stored here may call it by name instead: Clang does, and
// then every program links it.
volatile u8g2gl_obj::combine_styles_fn u8g2gl_obj::s_combine_styles_ = nullptr;

// u8g2gl_obj::on_font_changed
// Default: nothing measured, so nothing to discard.
void u8g2gl_obj::on_font_changed() {}

// u8g2gl_obj::restyled
// The end of every style change. A measurement is discarded when the font is
// now another, or when that cannot be told; a style that only inverts or
// frames keeps it, so it does not send a marquee back to its start.
//   old_font — the resolved font before the change
//   unsure   — a style may have been changed in place, so old_font proves nothing
void u8g2gl_obj::restyled(const uint8_t* old_font, bool unsure) {
    if (unsure || get_resolved_style().font != old_font) {
        on_font_changed();
    }
    mark_dirty();
}

// u8g2gl_obj::set_look
// Always treated as a new font: it runs once per element at init, when nothing
// has been measured, and the editor's looks are changed in place.
//   look — the element's complete style, which must outlive it
void u8g2gl_obj::set_look(const u8g2gl_style& look) {
    look_ = &look;
    restyled(nullptr, true);
}

void u8g2gl_obj::apply_style(const u8g2gl_style& style) {
    lay_style(style, false);
}

void u8g2gl_obj::apply_style(u8g2gl_style& style) {
    lay_style(style, true);
}

// u8g2gl_obj::lay_style
// Replaces the applied style. Applying the const style already there is not a
// change, so code that applies one every loop never repaints a still screen.
//   style    — the style to lay over the look
//   variable — the program may change it in place, so the same pointer may
//              hold new values
void u8g2gl_obj::lay_style(const u8g2gl_style& style, bool variable) {
    // --- Step 1: The same style again, which only a variable one can make new ---
    // A style once applied as a variable stays one, however it is passed the
    // next time: a const reference to it can still show changed values.
    const bool was_variable = has_flag(U8G2GL_FLAG_STYLE_VARIABLE);
    if (applied_ == &style) {
        variable = variable || was_variable;
        if (!variable) {
            return;
        }
    }

    // --- Step 2: Replace it ---
    s_combine_styles_ = combine_styles;
    const uint8_t* old_font = get_resolved_style().font;
    applied_ = &style;
    if (variable) {
        set_flag(U8G2GL_FLAG_STYLE_VARIABLE);
    } else {
        clear_flag(U8G2GL_FLAG_STYLE_VARIABLE);
    }

    // --- Step 3: Measure again if the font is new ---
    // The style being replaced counts too: changed in place since the last
    // measurement, the font it shows now is not the one that was measured.
    restyled(old_font, was_variable || variable);
}

// u8g2gl_obj::clear_style
// Back to the look.
void u8g2gl_obj::clear_style() {
    if (applied_ == nullptr) {
        return;
    }
    const bool was_variable = has_flag(U8G2GL_FLAG_STYLE_VARIABLE);
    const uint8_t* old_font = get_resolved_style().font;
    applied_ = nullptr;
    clear_flag(U8G2GL_FLAG_STYLE_VARIABLE);
    restyled(old_font, was_variable);
}

// u8g2gl_obj::get_resolved_style
// An element with neither an applied nor a focus style is drawn by its look
// alone. The pointer is installed before either can exist, so it is never null
// when it is needed.
u8g2gl_style u8g2gl_obj::get_resolved_style() const {
    if (applied_ != nullptr || has_flag(U8G2GL_FLAG_FOCUS_STYLED)) {
        return s_combine_styles_(*this);
    }
    return look_ != nullptr ? *look_ : default_look;
}

// u8g2gl_focus_style_of
// The focus style of the ring entry holding focus on the active screen, when
// that entry is this object's, or nullptr. Looked up rather than stored:
// exactly one object has focus, so a pointer in every object would be paid for
// by all the others. A screen being left has its focus taken away while it is
// still the active one, and gets it back only once active again, so the ring
// read here is always the one the flag was set from.
//   obj — a focused object
static const u8g2gl_style* u8g2gl_focus_style_of(const u8g2gl_obj& obj) {
    const u8g2gl_screen* screen = u8g2gl_get_active_screen();
    if (screen == nullptr || screen->desc->input == nullptr) {
        return nullptr;
    }
    const u8g2gl_screen_desc& desc = *screen->desc;
    if (screen->focus_pos >= desc.input->ring_count) {
        return nullptr;
    }
    const u8g2gl_focus_stop& stop = desc.input->ring[screen->focus_pos];
    if (stop.index >= desc.obj_count || desc.objs[stop.index] != &obj) {
        return nullptr;
    }
    return stop.focus_style;
}

// u8g2gl_obj::combine_styles
// The look, with each style over it in turn. Each sets only what it says, so
// the last to set a property wins: focus, then applied, then the look.
//   obj — the object whose styles are combined
u8g2gl_style u8g2gl_obj::combine_styles(const u8g2gl_obj& obj) {
    u8g2gl_style style = obj.look_ != nullptr ? *obj.look_ : default_look;
    if (obj.applied_ != nullptr) {
        style.merge_from(*obj.applied_);
    }
    if (obj.has_flag(U8G2GL_FLAG_FOCUS_STYLED)) {
        const u8g2gl_style* focus_style = u8g2gl_focus_style_of(obj);
        if (focus_style != nullptr) {
            style.merge_from(*focus_style);
        }
    }
    return style;
}

// u8g2gl_obj::set_focused
// Takes or loses focus for the focus ring. Only the flags change; what they
// mean for the style is worked out when it is read. The mark is unconditional
// because the flag alone changes what is drawn. FOCUS_GAINED or FOCUS_LOST is
// offered to the ancestors last, when the element looks as it now will, and
// only when the flag actually changed: the ring never re-focuses the member it
// is on, and a screen being left offers the loss once.
//   focused — true to take focus, false to lose it
//   styled  — the ring entry has a focus style
void u8g2gl_obj::set_focused(bool focused, bool styled) {
    const bool was_focused = is_focused();
    if (focused && styled) {
        s_combine_styles_ = combine_styles;
    }
    const uint8_t* old_font = get_resolved_style().font;
    if (focused) {
        set_flag(U8G2GL_FLAG_FOCUSED);
    } else {
        clear_flag(U8G2GL_FLAG_FOCUSED);
    }
    if (focused && styled) {
        set_flag(U8G2GL_FLAG_FOCUS_STYLED);
    } else {
        clear_flag(U8G2GL_FLAG_FOCUS_STYLED);
    }
    restyled(old_font, has_flag(U8G2GL_FLAG_STYLE_VARIABLE));
    if (focused != was_focused) {
        offer_child_event(focused ? U8G2GL_TRIGGER_FOCUS_GAINED : U8G2GL_TRIGGER_FOCUS_LOST);
    }
}

bool u8g2gl_obj::is_focused() const {
    return has_flag(U8G2GL_FLAG_FOCUSED);
}

// u8g2gl_obj::draws_inverted
// The focus look (§12.2), one rule for every built-in. Never while disabled,
// so one disabled while focused drops the highlight. Otherwise inverted when
// the resolved style sets `invert` (its look, an applied style or a focus style),
// or when it is focused and its ring entry has no focus style: focus inverts
// by default, and a focus style that does not set `invert` (a frame, a bold
// face) is the cue on its own, with no inversion forced on top.
//   style — the element's resolved style
bool u8g2gl_obj::draws_inverted(const u8g2gl_style& style) const {
    if (has_flag(U8G2GL_FLAG_DISABLED)) {
        return false;
    }
    if (style.invert) {
        return true;
    }
    return has_flag(U8G2GL_FLAG_FOCUSED) && !has_flag(U8G2GL_FLAG_FOCUS_STYLED);
}

// u8g2gl_obj::begin_inverted_box
// The inverted look of an element whose content is drawn in one colour over
// an empty box (a label, a glyph, a bitmap, a clock, a progress bar): fill the
// box, then draw the content in 0. That is the normal look with every pixel
// of the box swapped, which is what `invert` promises ("inverts the element's
// whole box"), and it is how the button has always drawn its highlight. Not
// an xor pass over the finished drawing, which would also flip whatever lies
// beneath the element and the corners outside a rounded box.
//   display — the U8G2 instance render() was given
//   style   — the element's resolved style
uint8_t u8g2gl_obj::begin_inverted_box(U8G2& display, const u8g2gl_style& style) const {
    const uint8_t color = static_cast<uint8_t>(style.draw_color);
    if (!draws_inverted(style)) {
        return color;
    }
    display.setDrawColor(color);
    u8g2gl_draw_styled_box(display, x_, y_, w_, h_, true, style, style.get_radius());
    return 0;
}

// u8g2gl_obj::on_press_input
// Default: a press changes nothing on an element with no value of its own; its
// `press` events still run.
bool u8g2gl_obj::on_press_input() {
    return false;
}

// u8g2gl_obj::on_adjust_input
// Default: not a control that is adjusted, so the press that asked goes to
// on_press_input() and next and previous move focus.
bool u8g2gl_obj::on_adjust_input(u8g2gl_adjust_t /*what*/) {
    return false;
}

// u8g2gl_obj::is_adjusting
// The state is the active screen's, since only its focused member can be
// adjusted; an element pays no RAM for it. Dispatch notices a disabled member
// at the next event, so one disabled in between is excluded here.
bool u8g2gl_obj::is_adjusting() const {
    const u8g2gl_screen* screen = u8g2gl_get_active_screen();
    return screen != nullptr && screen->adjusting && is_focused() && !is_disabled();
}

// u8g2gl_obj::on_child_event
// Default: an element with no C++ extension handles nothing, so every event
// passes on to the next ancestor.
bool u8g2gl_obj::on_child_event(u8g2gl_obj* /*source*/, u8g2gl_trigger_t /*event*/) {
    return false;
}

// u8g2gl_obj::offer_child_event
// Delivers an event upward through the tree in scope. An element holds no link
// to its parent (the hierarchy is the screen's parents[] table, [A-3]), so the
// walk starts by finding this element in the scope's objects: one scan of at
// most 255 pointers, paid only when an event fires, never per frame.
//   event — what happened to this element
bool u8g2gl_obj::offer_child_event(u8g2gl_trigger_t event) {
    // --- Step 1: Find this element in the tree in scope ---
    const u8g2gl_event_scope* scope = u8g2gl_event_scope::current();
    if (scope == nullptr || scope->objs() == nullptr) {
        return false;
    }
    u8g2gl_obj* const* objs = scope->objs();
    const uint8_t* parents = scope->parents();
    const uint8_t count = scope->count();
    uint8_t index = 0;
    while (index < count && objs[index] != this) {
        ++index;
    }
    if (index == count) {
        return false;
    }

    // --- Step 2: Offer it to each ancestor, nearest first ---
    // At most count - 1 ancestors exist in a well-formed tree, so the bound
    // only matters for a malformed parent table, which it keeps from looping.
    uint8_t parent = parents != nullptr ? parents[index] : get_parent_index();
    for (uint8_t step = 0; step < count && parent < count; ++step) {
        u8g2gl_obj* ancestor = objs[parent];
        if (ancestor == nullptr || ancestor == this) {
            break;  // the source is never offered its own event, even in a cycle
        }
        if (ancestor->on_child_event(this, event)) {
            break;
        }
        parent = parents != nullptr ? parents[parent] : ancestor->get_parent_index();
    }
    return true;
}

// ---------------------------------------------------------------------------
// Data Binding System (§8, §13.8)
//
// DESIGN NOTE — one shared pool, not per-object storage
// ----------------------------------------------------
// Bindings live in a single file-scope pool rather than in each object. The
// alternative — an array of binding slots inside u8g2gl_obj — would multiply
// worst-case capacity by every element on the screen, when in practice only a
// handful of objects are bound to anything. A shared pool sizes for the total,
// which is what the generator actually knows at build time (§13).
//
// The cost is type erasure: one pool must hold bindings to several subject
// types, so the subject is stored as void* alongside a u8g2gl_subject_type_t
// saying what it really is. That tag is how u8g2gl_condition_holds() casts
// back safely. This is deliberate and contained — the public bind_* overloads
// are fully typed, so a caller never sees the erasure and cannot get it wrong.
//
// No allocation happens here or anywhere else in the runtime ([D-1]): the pool
// is static, and exhaustion is reported by returning false rather than growing.
//
// WHOSE POOL (§16). The pool is not sized here. A library compiled on its own,
// as the Arduino IDE compiles it, cannot see the project's generated header, so
// a pool sized here would be sized by a default, never by the document. The
// generated ui.cpp declares the pool, sized from the document, and hands it
// over first thing in ui_init() (u8g2gl_set_binding_pool()). Until then there is
// no pool: one kept here for hand-written code would cost every firmware its
// RAM, so that code declares its own (U8G2GL_SET_BINDING_POOL()). Every scan
// below runs over the active pool through s_pool and s_pool_count, never over a
// compile-time extent, and with no pool set scans nothing.
// ---------------------------------------------------------------------------

// One slot, holding one binding, or free. Kept small because a project pays for
// it once per binding: 20 bytes on a 32-bit target. A slot is in use exactly
// while `obj` is set, so there is no separate flag to say so.
struct u8g2gl_binding_desc {
    u8g2gl_obj* obj = nullptr;       ///< The bound object; nullptr marks the slot free
    void* subject = nullptr;
    // One slot field, one stated meaning per binding kind (Chief Architect,
    // 2026-09-19): a flag binding (bind_flag_if_*) compares the subject against
    // `ref_value`; a position binding (bind_x/bind_y) adds `coord_origin`, its
    // container's build-time absolute origin, to the subject's value ([D-20]
    // amendment); a text binding formats the subject with `fmt`. Every other
    // value binding uses none of them. A union rather than separate fields,
    // because a separate field would cost RAM in every slot for a value only
    // one kind of binding carries. Read only the member the binding's kind sets.
    union {
        int32_t ref_value = 0;   ///< Flag bindings only
        int16_t coord_origin;    ///< bind_x / bind_y only; set before the first read
        const char* fmt;         ///< Text bindings only; set by every bind_text() overload
    };
    // Every text binding registers the same callback, on_text_bound, so storing
    // it would say nothing. The field holds the one thing that does vary: how an
    // int subject is formatted. Read through `is_text`, never one for the other.
    union {
        u8g2gl_observer_cb cb = nullptr;  ///< Flag and value bindings: the registered callback
        u8g2gl_obj::text_format_fn format; ///< Text bindings: the formatter; nullptr for a string subject
    };
    u8g2gl_subject_type_t subject_type = U8G2GL_SUBJECT_INT;
    u8g2gl_binding_op_t op = U8G2GL_BIND_OP_EQ;
    uint8_t flag = 0;
    bool is_text = false;
};

// The public slot is the descriptor's storage, so the two must agree in size and
// alignment on every target. u8g2gl_binding_slot::layout mirrors the members
// above; change one and not the other and this stops the build.
static_assert(sizeof(u8g2gl_binding_slot) == sizeof(u8g2gl_binding_desc),
              "u8g2gl_binding_slot::layout no longer mirrors u8g2gl_binding_desc's size");
static_assert(alignof(u8g2gl_binding_slot) == alignof(u8g2gl_binding_desc),
              "u8g2gl_binding_slot::layout no longer mirrors u8g2gl_binding_desc's alignment");
// What the budget and design_spec §16 state, held on the targets they are
// about: every supported one has 4-byte pointers.
static_assert(sizeof(void*) != 4 || sizeof(u8g2gl_binding_desc) == 20,
              "a binding slot is no longer 20 bytes on a 32-bit target (design_spec §16)");

// The active pool; none until u8g2gl_set_binding_pool(). Constant-initialised,
// so "no pool" is a valid state before any dynamic initialiser runs: a static
// object may bind (and be refused) or be destroyed during static initialisation.
static u8g2gl_binding_desc* s_pool = nullptr;
static size_t s_pool_count = 0;
static uint8_t s_per_obj_max = 0;

// u8g2gl_pool_in_use
// Whether any slot of the active pool holds a binding: the one state in which
// the pool cannot be replaced, since its subjects hold its slots' addresses.
static bool u8g2gl_pool_in_use() {
    for (size_t i = 0; i < s_pool_count; ++i) {
        if (s_pool[i].obj != nullptr) {
            return true;
        }
    }
    return false;
}

// u8g2gl_set_binding_pool
// Takes the caller's pool, once, before any binding.
// The header states the refusals; the steps below are those checks, in order.
//   slots       — the caller's pool, or nullptr to return to having none
//   count       — slots at `slots`
//   per_obj_max — the per-object cap that comes with the pool
bool u8g2gl_set_binding_pool(u8g2gl_binding_slot* slots, size_t count, uint8_t per_obj_max) {
    // --- Step 1: Return to no pool, when nothing is bound ---
    // A pool holding a binding cannot be left, because subjects hold its slots.
    if (slots == nullptr) {
        if (u8g2gl_pool_in_use()) {
            return false;
        }
        s_pool = nullptr;
        s_pool_count = 0;
        s_per_obj_max = 0;
        return true;
    }

    // --- Step 2: The same pool again changes nothing ---
    // ui_init() run twice, or the editor re-applying a scene, names the pool
    // already set; that is not a conflict.
    auto* pool = reinterpret_cast<u8g2gl_binding_desc*>(slots);
    if (pool == s_pool && count == s_pool_count && per_obj_max == s_per_obj_max) {
        return true;
    }

    // --- Step 3: Refuse a pool that cannot be taken ---
    // A set pool is kept: whoever set it first sized it for everything that
    // binds after, which may be more than the next caller knows about.
    if (count == 0 || s_pool != nullptr) {
        return false;
    }

    // --- Step 4: Take it, every slot a fresh descriptor ---
    // Placement-new begins each descriptor's lifetime in the caller's storage
    // (u8g2gl_binding_slot is raw bytes) and leaves every slot free. It
    // constructs in place and allocates nothing ([D-1]).
    for (size_t i = 0; i < count; ++i) {
        new (&slots[i]) u8g2gl_binding_desc{};
    }
    s_pool = pool;
    s_pool_count = count;
    s_per_obj_max = per_obj_max;
    return true;
}

// u8g2gl_condition_holds
// Whether one condition holds now: its subject's value against its ref_value.
// This is where the pool's type erasure is undone: subject_type says what the
// void* really is, and the cast back must match it.
//   b — a flag binding's slot, in use
static bool u8g2gl_condition_holds(const u8g2gl_binding_desc& b) {
    int32_t val = 0;
    if (b.subject_type == U8G2GL_SUBJECT_INT) {
        val = static_cast<const u8g2gl_subject_int_base*>(b.subject)->get();
    } else if (b.subject_type == U8G2GL_SUBJECT_BOOL) {
        val = static_cast<const u8g2gl_subject_bool_base*>(b.subject)->get() ? 1 : 0;
    } else {
        return false;
    }
    switch (b.op) {
        case U8G2GL_BIND_OP_EQ: return val == b.ref_value;
        case U8G2GL_BIND_OP_NOT_EQ: return val != b.ref_value;
        case U8G2GL_BIND_OP_GT: return val > b.ref_value;
        case U8G2GL_BIND_OP_LT: return val < b.ref_value;
    }
    return false;
}

// u8g2gl_on_binding_flag_change
// Observer callback for flag bindings, called with the slot whose subject
// changed. The flag is set when any of the object's conditions on it holds and
// clear when none does, so all of them are read again, not the changed one
// alone: one condition letting go must not show what another still hides. The
// pool is scanned for them, so no object or slot stores anything for it.
//   user_data — the u8g2gl_binding_desc registered with the subject
static void u8g2gl_on_binding_flag_change(void* user_data) {
    // --- Step 1: Nothing to do for a slot freed since ---
    const auto* changed = static_cast<const u8g2gl_binding_desc*>(user_data);
    if (changed == nullptr || changed->obj == nullptr) {
        return;
    }

    // --- Step 2: Does any of the object's conditions on this flag hold? ---
    // `is_text` is read before `cb`, which a text binding's slot does not have.
    // A slot's `flag` may name more than one bit, so the answer is kept per bit.
    uint8_t held = 0;
    for (size_t i = 0; i < s_pool_count; ++i) {
        const u8g2gl_binding_desc& b = s_pool[i];
        if (b.obj == changed->obj && !b.is_text && b.cb == u8g2gl_on_binding_flag_change &&
            (b.flag & changed->flag) != 0 && u8g2gl_condition_holds(b)) {
            held = static_cast<uint8_t>(held | b.flag);
        }
    }
    changed->obj->set_flag(static_cast<uint8_t>(changed->flag & held));
    changed->obj->clear_flag(static_cast<uint8_t>(changed->flag & ~held));

    // --- Step 3: Draw again ---
    // Marks dirty whenever the subject changed, even if the flag's value did
    // not — a subject going 5 -> 6 under an "if greater than 3" binding leaves
    // the flag set but still schedules a frame. Comparing the previous flag
    // state would avoid that redraw; it is not done because the check costs a
    // branch on every notification to save a redraw that only occurs when a
    // bound value is changing anyway, and a changing value usually means
    // something else on screen needs repainting too.
    changed->obj->mark_dirty();
}

// u8g2gl_obj::on_text_bound
// Observer callback for text bindings. Unlike a flag binding there is nothing to
// evaluate: the widget reads the subject through bound_text() when it renders.
// What a change does need is the object's hook, not a bare mark_dirty(): a
// label caches its text's measured width, and a hook that only scheduled a
// frame would draw the new text against the old width (PR-04 WO10b).
//   binding — the u8g2gl_binding_desc registered with the subject
void u8g2gl_obj::on_text_bound(void* binding) {
    auto* b = static_cast<u8g2gl_binding_desc*>(binding);
    if (b && b->obj) {
        b->obj->on_text_binding_changed();
    }
}

// u8g2gl_find_text_binding
// The object's active text binding, or nullptr. An object has at most one: all
// bind_text() overloads reuse an existing text slot rather than claim a second.
//   obj — the object whose text binding is wanted
static u8g2gl_binding_desc* u8g2gl_find_text_binding(const u8g2gl_obj* obj) {
    for (size_t i = 0; i < s_pool_count; ++i) {
        if (s_pool[i].obj == obj && s_pool[i].is_text) {
            return &s_pool[i];
        }
    }
    return nullptr;
}

// u8g2gl_obj::bound_value_subject
// Finds this object's active value binding registered with @p cb, and returns
// its subject. A scan of the pool, as bound_text() is, and only on input.
//   cb — the observer callback the widget registered the binding with
void* u8g2gl_obj::bound_value_subject(u8g2gl_observer_cb cb) const {
    for (size_t i = 0; i < s_pool_count; ++i) {
        const u8g2gl_binding_desc& b = s_pool[i];
        if (b.obj == this && !b.is_text && b.cb == cb) {
            return b.subject;
        }
    }
    return nullptr;
}

// u8g2gl_allocate_binding
// Claims a free slot in the shared pool for an object, subject to a per-object
// cap. Returns nullptr rather than growing when either limit is reached — the
// runtime never allocates ([D-1]), so exhaustion is a reportable outcome, not an
// error to recover from. Under U8G2GL_DEBUG either limit prints which one it was
// and aborts.
//   obj — the object the binding belongs to
static u8g2gl_binding_desc* u8g2gl_allocate_binding(u8g2gl_obj* obj) {
    if (!obj) {
        return nullptr;
    }
    // A bind with no pool can never succeed, whatever its size: the application
    // left out a line, rather than running out of anything. U8G2GL_DEBUG says
    // which line. Without it nothing is compiled here, and none is needed to
    // refuse: with no pool the cap is 0, so step 1 does. Not an assert(), which
    // Arduino builds would all compile in, as no core defines NDEBUG.
#ifdef U8G2GL_DEBUG
    if (s_pool == nullptr) {
        std::fputs("u8g2gl: no binding pool; call U8G2GL_SET_BINDING_POOL(n) before binding\n", stderr);
        std::abort();
    }
#endif

    // --- Step 1: Enforce the per-object cap ---
    // The pool is shared, so without this one object could consume every slot
    // and starve the rest of the screen. Capping per object turns exhaustion
    // into a local, diagnosable failure instead of an unrelated widget silently
    // losing its binding. The count is a size_t, so it cannot wrap below the
    // widest cap, 255. A cap of 0, as when no pool is set, refuses every binding
    // here.
    size_t count = 0;
    for (size_t i = 0; i < s_pool_count; ++i) {
        if (s_pool[i].obj == obj) {
            count++;
        }
    }
    if (count >= s_per_obj_max) {
        // Like a full subject (u8g2gl_subject.cpp): a sizing bug, so say so.
#ifdef U8G2GL_DEBUG
        std::fputs("u8g2gl: per-object binding cap reached; raise U8G2GL_MAX_BINDINGS_PER_OBJ, "
                   "or per_obj_max in u8g2gl_set_binding_pool()\n", stderr);
        std::abort();
#endif
        return nullptr;
    }

    // --- Step 2: Take the first free slot ---
    // Both passes scan the whole pool, so binding is O(pool) per call. That is
    // acceptable because binding happens once per object during init, never in
    // the render path.
    for (size_t i = 0; i < s_pool_count; ++i) {
        if (s_pool[i].obj == nullptr) {
            s_pool[i] = u8g2gl_binding_desc{};
            s_pool[i].obj = obj;
            return &s_pool[i];
        }
    }
#ifdef U8G2GL_DEBUG
    std::fputs("u8g2gl: binding pool full; set a pool with more slots, "
               "U8G2GL_SET_BINDING_POOL(n), before ui_init() if there is one\n", stderr);
    std::abort();
#endif
    return nullptr;
}

// u8g2gl_obj::remove_binding_observer
// Unregisters a binding slot's observer from its subject, casting back via
// subject_type. Idempotent: clears the subject's observer slot without altering
// the binding pool slot itself. A text binding's callback is not in its slot,
// which holds the formatter there, but it is always on_text_bound.
//   binding — the u8g2gl_binding_desc to detach from its subject
void u8g2gl_obj::remove_binding_observer(void* binding) {
    auto* slot = static_cast<u8g2gl_binding_desc*>(binding);
    if (!slot || !slot->subject) {
        return;
    }
    // A null callback, in a slot whose registration never completed, matches
    // nothing in remove_observer().
    const u8g2gl_observer_cb cb = slot->is_text ? &u8g2gl_obj::on_text_bound : slot->cb;
    switch (slot->subject_type) {
        case U8G2GL_SUBJECT_INT:
            static_cast<u8g2gl_subject_int_base*>(slot->subject)->remove_observer(slot, cb);
            break;
        case U8G2GL_SUBJECT_STRING:
            static_cast<u8g2gl_subject_string_base*>(slot->subject)->remove_observer(slot, cb);
            break;
        case U8G2GL_SUBJECT_BOOL:
            static_cast<u8g2gl_subject_bool_base*>(slot->subject)->remove_observer(slot, cb);
            break;
        case U8G2GL_SUBJECT_TIME:
            static_cast<u8g2gl_subject_time_base*>(slot->subject)->remove_observer(slot, cb);
            break;
    }
}

// u8g2gl_obj
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_obj::u8g2gl_obj() = default;

// u8g2gl_obj::~u8g2gl_obj
// Releases every pool slot belonging to this object and removes all observer
// registrations from the bound subjects.
//
// This is the counterpart to u8g2gl_allocate_binding and it is not optional:
// slots hold a raw u8g2gl_obj*, so a destroyed object leaving its observers
// registered would leave the subject firing into freed memory or dangling slots.
// For each slot belonging to this object, remove the observer from the subject
// first, then free the slot.
u8g2gl_obj::~u8g2gl_obj() {
    for (size_t i = 0; i < s_pool_count; ++i) {
        if (s_pool[i].obj == this) {
            remove_binding_observer(&s_pool[i]);
            s_pool[i].obj = nullptr;
            s_pool[i].subject = nullptr;
            s_pool[i].cb = nullptr;
        }
    }
}

// u8g2gl_obj::add_flag_binding
// Common implementation behind every bind_flag_if_* overload: claims a pool
// slot, registers as an observer on the subject, and evaluates once so the
// flag is correct before the first frame rather than after the first change.
//   subject   — the subject, type-erased; `type` says what it really is
//   type      — which subject type `subject` points to, for the cast back
//   op        — comparison applied against ref_value
//   ref_value — value compared against the subject's current value
//   flag      — flag set while this or another of the object's conditions on it holds
bool u8g2gl_obj::add_flag_binding(void* subject, u8g2gl_subject_type_t type, u8g2gl_binding_op_t op, int32_t ref_value, uint8_t flag) {
    if (!subject) {
        return false;
    }

    // --- Step 1: Claim a slot in the shared pool ---
    u8g2gl_binding_desc* slot = u8g2gl_allocate_binding(this);
    if (!slot) {
        return false;
    }

    slot->obj = this;
    slot->subject = subject;
    slot->subject_type = type;
    slot->op = op;
    slot->ref_value = ref_value;
    slot->flag = flag;
    slot->cb = u8g2gl_on_binding_flag_change;
    slot->is_text = false;

    // --- Step 2: Register with the subject, casting back via the type tag ---
    bool added = false;
    if (type == U8G2GL_SUBJECT_INT) {
        added = static_cast<u8g2gl_subject_int_base*>(subject)->add_observer(slot, u8g2gl_on_binding_flag_change);
    } else if (type == U8G2GL_SUBJECT_BOOL) {
        added = static_cast<u8g2gl_subject_bool_base*>(subject)->add_observer(slot, u8g2gl_on_binding_flag_change);
    }

    // --- Step 3: Roll the slot back if the subject had no observer capacity ---
    // Both allocations must succeed together. Leaving a claimed-but-unobserved
    // slot behind would leak pool capacity permanently — the slot would never
    // fire and never be reclaimed — and the caller would have no way to tell.
    if (!added) {
        slot->obj = nullptr;
        slot->subject = nullptr;
        slot->cb = nullptr;
        return false;
    }

    // --- Step 4: Evaluate immediately ---
    // Without this the flag stays at its default until the subject next
    // changes, so a screen bound to an already-correct value would render wrong
    // on its first frame and silently fix itself later.
    u8g2gl_on_binding_flag_change(slot);
    return true;
}

// The public bind_flag_if_* overloads below are type-safe entry points onto
// add_flag_binding(). They return its result rather than discarding it: before
// PR-04 WO2 they returned void, so a binding lost to an exhausted pool or
// subject was undetectable by the caller — including by tests, which had to
// infer success from a flag's value.
bool u8g2gl_obj::bind_flag_if_eq(u8g2gl_subject_int_base* subject, int32_t ref_value, uint8_t flag) {
    return add_flag_binding(subject, U8G2GL_SUBJECT_INT, U8G2GL_BIND_OP_EQ, ref_value, flag);
}

bool u8g2gl_obj::bind_flag_if_not_eq(u8g2gl_subject_int_base* subject, int32_t ref_value, uint8_t flag) {
    return add_flag_binding(subject, U8G2GL_SUBJECT_INT, U8G2GL_BIND_OP_NOT_EQ, ref_value, flag);
}

bool u8g2gl_obj::bind_flag_if_gt(u8g2gl_subject_int_base* subject, int32_t ref_value, uint8_t flag) {
    return add_flag_binding(subject, U8G2GL_SUBJECT_INT, U8G2GL_BIND_OP_GT, ref_value, flag);
}

bool u8g2gl_obj::bind_flag_if_lt(u8g2gl_subject_int_base* subject, int32_t ref_value, uint8_t flag) {
    return add_flag_binding(subject, U8G2GL_SUBJECT_INT, U8G2GL_BIND_OP_LT, ref_value, flag);
}

// A bool subject's binding stores its reference as 0 or 1, the value its
// get() compares equal to (u8g2gl_condition_holds()).
bool u8g2gl_obj::bind_flag_if_eq(u8g2gl_subject_bool_base* subject, bool ref_value, uint8_t flag) {
    return add_flag_binding(subject, U8G2GL_SUBJECT_BOOL, U8G2GL_BIND_OP_EQ, ref_value ? 1 : 0, flag);
}

bool u8g2gl_obj::bind_flag_if_not_eq(u8g2gl_subject_bool_base* subject, bool ref_value, uint8_t flag) {
    return add_flag_binding(subject, U8G2GL_SUBJECT_BOOL, U8G2GL_BIND_OP_NOT_EQ, ref_value ? 1 : 0, flag);
}

// u8g2gl_obj::format_plain
// Formats a bound value as "%d" would, without snprintf(). What an int binding
// made with no format uses.
//   buffer, capacity — where to write; cut to fit
//   value            — the subject's value
void u8g2gl_obj::format_plain(char* buffer, size_t capacity, const char* /*fmt*/, int32_t value) {
    u8g2gl_format_signed(buffer, capacity, value);
}

// u8g2gl_obj::format_printf
// Formats a bound value through its printf format. The one place a binding
// refers to snprintf(), and only bind_text() with a format refers to this.
//   buffer, capacity — where to write; snprintf() cuts to fit and terminates
//   fmt              — the binding's format, or nullptr for "%d"
//   value            — the subject's value
void u8g2gl_obj::format_printf(char* buffer, size_t capacity, const char* fmt, int32_t value) {
    // Passed as int because a format is written for one — "%d°C" (§8.4) — and
    // passing an int32_t where "%d" expects int is undefined on a toolchain
    // whose int32_t is long. Every target this runtime supports has a 32-bit
    // int (cpp.md §7), so nothing is lost.
    std::snprintf(buffer, capacity, fmt != nullptr ? fmt : "%d", static_cast<int>(value));
}

// u8g2gl_obj::bind_int_text
// Binds display text to an integer subject, for both forms of bind_text(). The
// caller, inline in the header, names the formatter, so this file links neither
// on its own account. Stores the
// subject in the pool rather than evaluating anything: the widget reads and
// formats the value at render time (bound_text()), so this only has to arrange
// for on_text_binding_changed() to run when the value changes — and once now,
// so a widget that measured a literal text re-measures the bound one.
//   subject — subject to observe; must outlive this object
//   fmt     — printf format handed to `format`, or nullptr
//   format  — formats the value at render time
bool u8g2gl_obj::bind_int_text(u8g2gl_subject_int_base* subject, const char* fmt, text_format_fn format) {
    if (!subject) {
        return false;
    }
    u8g2gl_binding_desc* slot = u8g2gl_find_text_binding(this);
    if (slot) {
        remove_binding_observer(slot);
    } else {
        slot = u8g2gl_allocate_binding(this);
    }
    if (!slot) {
        return false;
    }

    slot->obj = this;
    slot->subject = subject;
    slot->fmt = fmt;
    slot->format = format;
    slot->subject_type = U8G2GL_SUBJECT_INT;
    slot->is_text = true;

    if (!subject->add_observer(slot, &u8g2gl_obj::on_text_bound)) {
        slot->obj = nullptr;
        slot->subject = nullptr;
        slot->format = nullptr;
        return false;
    }
    on_text_binding_changed();
    return true;
}

// u8g2gl_obj::bind_text (string subject)
// As the int overloads, without formatting. They are mutually exclusive per
// object — binding one replaces the other, because an object has a single text
// source.
//   subject — subject to observe; must outlive this object
bool u8g2gl_obj::bind_text(u8g2gl_subject_string_base* subject) {
    if (!subject) {
        return false;
    }
    u8g2gl_binding_desc* slot = u8g2gl_find_text_binding(this);
    if (slot) {
        remove_binding_observer(slot);
    } else {
        slot = u8g2gl_allocate_binding(this);
    }
    if (!slot) {
        return false;
    }

    slot->obj = this;
    slot->subject = subject;
    slot->fmt = nullptr;
    slot->format = nullptr;
    slot->subject_type = U8G2GL_SUBJECT_STRING;
    slot->is_text = true;

    if (!subject->add_observer(slot, &u8g2gl_obj::on_text_bound)) {
        slot->obj = nullptr;
        slot->subject = nullptr;
        slot->format = nullptr;
        return false;
    }
    on_text_binding_changed();
    return true;
}

// u8g2gl_obj::bound_text
// The text an active text binding shows now: a string subject's own buffer, or
// an int subject formatted into the caller's buffer. nullptr when unbound, which
// is how a widget knows to fall back to its literal text.
//   buffer, capacity — scratch for an int subject's formatted value
const char* u8g2gl_obj::bound_text(char* buffer, size_t capacity) const {
    const u8g2gl_binding_desc* b = u8g2gl_find_text_binding(this);
    if (b == nullptr || b->subject == nullptr) {
        return nullptr;
    }
    if (b->subject_type == U8G2GL_SUBJECT_STRING) {
        return static_cast<const u8g2gl_subject_string_base*>(b->subject)->get();
    }
    if (buffer == nullptr || capacity == 0) {
        return "";
    }
    b->format(buffer, capacity, b->fmt, static_cast<const u8g2gl_subject_int_base*>(b->subject)->get());
    return buffer;
}

// u8g2gl_obj::on_text_binding_changed
// Default hook: the object draws its text afresh every frame, so scheduling one
// is all a change needs. See the header for when to override.
void u8g2gl_obj::on_text_binding_changed() {
    mark_dirty();
}

// u8g2gl_register_value_binding
// Steps 1-3 of add_value_binding(), apart so a position binding can store its
// origin in the slot before the first callback reads it. Returns the slot, or
// nullptr having consumed nothing.
//   obj, subject, type, cb — as add_value_binding()
static u8g2gl_binding_desc* u8g2gl_register_value_binding(u8g2gl_obj* obj, void* subject,
                                                          u8g2gl_subject_type_t type, u8g2gl_observer_cb cb) {
    if (!subject || !cb) {
        return nullptr;
    }

    // --- Step 1: Claim a slot in the shared pool ---
    u8g2gl_binding_desc* slot = u8g2gl_allocate_binding(obj);
    if (!slot) {
        return nullptr;
    }
    slot->subject = subject;
    slot->subject_type = type;
    slot->cb = cb;
    slot->is_text = false;

    // --- Step 2: Register with the subject, casting back via the type tag ---
    bool added = false;
    switch (type) {
        case U8G2GL_SUBJECT_INT:
            added = static_cast<u8g2gl_subject_int_base*>(subject)->add_observer(slot, cb);
            break;
        case U8G2GL_SUBJECT_STRING:
            added = static_cast<u8g2gl_subject_string_base*>(subject)->add_observer(slot, cb);
            break;
        case U8G2GL_SUBJECT_BOOL:
            added = static_cast<u8g2gl_subject_bool_base*>(subject)->add_observer(slot, cb);
            break;
        case U8G2GL_SUBJECT_TIME:
            added = static_cast<u8g2gl_subject_time_base*>(subject)->add_observer(slot, cb);
            break;
    }

    // --- Step 3: Roll the slot back if the subject had no observer capacity ---
    // Same reasoning as add_flag_binding(): a claimed-but-unobserved slot would
    // leak pool capacity permanently and break the one-slot-one-observer count.
    if (!added) {
        slot->obj = nullptr;
        slot->subject = nullptr;
        slot->cb = nullptr;
        return nullptr;
    }
    return slot;
}

// u8g2gl_obj::add_value_binding
// Claims one pool slot and one observer slot for a widget's own value binding,
// rolling the pool slot back if the subject has no observer capacity, then runs
// the widget's callback once so the current value is shown from the first frame.
//   subject — the subject, type-erased; `type` says what it really is
//   type    — which subject type `subject` points to, for the add_observer cast
//   cb      — the widget's observer callback, called with the slot as its handle
bool u8g2gl_obj::add_value_binding(void* subject, u8g2gl_subject_type_t type, u8g2gl_observer_cb cb) {
    u8g2gl_binding_desc* slot = u8g2gl_register_value_binding(this, subject, type, cb);
    if (!slot) {
        return false;
    }

    // --- Step 4: Apply the current value immediately ---
    cb(slot);
    return true;
}

// u8g2gl_bind_position
// A position binding: one value binding whose slot also carries the container
// origin, stored before the first callback applies the current value.
//   obj     — the object being bound
//   subject — an int subject
//   origin  — the container's absolute origin along this axis
//   cb      — on_x_bound or on_y_bound
static bool u8g2gl_bind_position(u8g2gl_obj* obj, u8g2gl_subject_int_base* subject, int16_t origin,
                                 u8g2gl_observer_cb cb) {
    u8g2gl_binding_desc* slot = u8g2gl_register_value_binding(obj, subject, U8G2GL_SUBJECT_INT, cb);
    if (!slot) {
        return false;
    }
    slot->coord_origin = origin;
    cb(slot);
    return true;
}

// Geometry bindings ([D-20]). Each consumes exactly one pool slot and one
// observer — the invariant the generator counts capacities against ([D-21]).
// The callbacks route through the per-axis setters rather than writing
// x_/y_/w_/h_ directly, so the change guard and mark_dirty() stay in one place.
// Only the two positions carry an origin: a bound coordinate is
// container-relative like a literal one (§7.2), and a size is a length.
bool u8g2gl_obj::bind_x(u8g2gl_subject_int_base* subject, int16_t origin) {
    return u8g2gl_bind_position(this, subject, origin, &u8g2gl_obj::on_x_bound);
}

bool u8g2gl_obj::bind_y(u8g2gl_subject_int_base* subject, int16_t origin) {
    return u8g2gl_bind_position(this, subject, origin, &u8g2gl_obj::on_y_bound);
}

bool u8g2gl_obj::bind_width(u8g2gl_subject_int_base* subject) {
    return add_value_binding(subject, U8G2GL_SUBJECT_INT, &u8g2gl_obj::on_width_bound);
}

bool u8g2gl_obj::bind_height(u8g2gl_subject_int_base* subject) {
    return add_value_binding(subject, U8G2GL_SUBJECT_INT, &u8g2gl_obj::on_height_bound);
}

// u8g2gl_bound_coord
// Reads an int subject for a geometry axis and adds an origin, clamping the sum
// into int16_t with u8g2gl_coord_bound() (u8g2gl_coord.h, where the reasoning
// lives). The clamp is shared with generated draw calls, which spell each bound
// integer argument through the same helper, so an object and a draw call
// bound to one subject are placed identically (§13.5, [D-18], PR-4R WO4).
//   obj     — binding_object() of the handle; nullptr once the slot is free
//   subject — binding_subject() of the handle, an int subject by construction
//   origin  — added to the value; 0 for a size
//   out     — receives the clamped sum
// Returns obj, or nullptr if the binding is no longer active.
static u8g2gl_obj* u8g2gl_bound_coord(u8g2gl_obj* obj, void* subject, int16_t origin, int16_t& out) {
    if (!obj || !subject) {
        return nullptr;
    }
    out = u8g2gl_coord_bound(origin, static_cast<u8g2gl_subject_int_base*>(subject)->get());
    return obj;
}

// u8g2gl_position_origin
// A position binding's container origin, read only from a slot in use:
// u8g2gl_bind_position() stored it before the first callback.
//   binding — the u8g2gl_binding_desc registered with the subject
static int16_t u8g2gl_position_origin(void* binding) {
    auto* b = static_cast<u8g2gl_binding_desc*>(binding);
    return (b && b->obj) ? b->coord_origin : 0;
}

void u8g2gl_obj::on_x_bound(void* binding) {
    int16_t v = 0;
    if (u8g2gl_obj* obj = u8g2gl_bound_coord(binding_object(binding), binding_subject(binding),
                                             u8g2gl_position_origin(binding), v)) {
        obj->set_x(v);
    }
}

void u8g2gl_obj::on_y_bound(void* binding) {
    int16_t v = 0;
    if (u8g2gl_obj* obj = u8g2gl_bound_coord(binding_object(binding), binding_subject(binding),
                                             u8g2gl_position_origin(binding), v)) {
        obj->set_y(v);
    }
}

void u8g2gl_obj::on_width_bound(void* binding) {
    int16_t v = 0;
    if (u8g2gl_obj* obj = u8g2gl_bound_coord(binding_object(binding), binding_subject(binding), 0, v)) {
        obj->set_width(v);
    }
}

void u8g2gl_obj::on_height_bound(void* binding) {
    int16_t v = 0;
    if (u8g2gl_obj* obj = u8g2gl_bound_coord(binding_object(binding), binding_subject(binding), 0, v)) {
        obj->set_height(v);
    }
}

// ---------------------------------------------------------------------------
// Carrying a container's contents (§7.2, [A-3])
//
// Positions are stored absolute, so a container's move must be applied to
// everything inside it, or its contents stay where they were. The alternative,
// storing each position relative to its parent and adding the ancestors' origins
// when drawing, changes what get_x() means to every drawing widget, or costs a
// parent pointer or a cached position in every object. Carrying costs neither:
// no object grows, get_x() keeps its meaning, and the work is paid only when a
// position actually changes, never per frame.
//
// An object holds no link to its screen, so its descendants are found in the
// tree the runtime already names: the open u8g2gl_event_scope (a tick, render,
// input, generated init, the editor host's build and frame), otherwise the
// active screen, which is where an application's setter between frames lands.
// An object found in neither moves alone. That is reached by moving an object
// of a screen that is not active, outside any scope, or one built by hand into
// no screen at all; it is safe, because nothing is read through a pointer the
// tree did not supply, and the object's own move is unaffected.
// ---------------------------------------------------------------------------

// u8g2gl_tree_parent
// An object's parent index in a tree, from the parallel table when there is one.
//   objs    — the tree's objects
//   parents — parent index per object, or nullptr for each object's own
//   index   — the object, already checked to be in range and non-null
static uint8_t u8g2gl_tree_parent(u8g2gl_obj* const* objs, const uint8_t* parents, uint8_t index) {
    return parents != nullptr ? parents[index] : objs[index]->get_parent_index();
}

// u8g2gl_descends_from
// Whether `index` lies inside `ancestor`, at any depth. Bounded by the tree's
// size, so a malformed parent table cannot loop.
//   objs, parents, count — the tree
//   index    — the candidate descendant
//   ancestor — the container
static bool u8g2gl_descends_from(u8g2gl_obj* const* objs, const uint8_t* parents, uint8_t count, uint8_t index,
                                 uint8_t ancestor) {
    uint8_t parent = u8g2gl_tree_parent(objs, parents, index);
    for (uint8_t step = 0; step < count && parent < count; ++step) {
        if (parent == ancestor) {
            return true;
        }
        if (objs[parent] == nullptr) {
            return false;
        }
        parent = u8g2gl_tree_parent(objs, parents, parent);
    }
    return false;
}

// u8g2gl_obj::shift_position_origins
// Moves the container origin of each position binding (bind_x / bind_y) `obj`
// holds by the container's move, so the binding's next value still lands
// relative to the container rather than where the container used to be (§7.2).
//   obj    — a carried descendant
//   dx, dy — the container's move
void u8g2gl_obj::shift_position_origins(const u8g2gl_obj* obj, int32_t dx, int32_t dy) {
    for (size_t i = 0; i < s_pool_count; ++i) {
        u8g2gl_binding_desc& b = s_pool[i];
        if (b.obj != obj || b.is_text) {
            continue;
        }
        if (b.cb == &u8g2gl_obj::on_x_bound) {
            b.coord_origin = u8g2gl_coord_bound(b.coord_origin, dx);
        } else if (b.cb == &u8g2gl_obj::on_y_bound) {
            b.coord_origin = u8g2gl_coord_bound(b.coord_origin, dy);
        }
    }
}

// u8g2gl_obj::carry_descendants
// Moves every descendant of this object by the move this object just made.
// Each descendant is moved directly, not through its own setter, so a nested
// container's contents are moved once, by this walk, rather than again by
// their container's. Sums are clamped into int16_t as a bound position is.
//   dx, dy — this object's move; at least one is non-zero
void u8g2gl_obj::carry_descendants(int32_t dx, int32_t dy) {
    // --- Step 1: The tree this object is on: the open scope's, else the active screen's ---
    u8g2gl_obj* const* objs = nullptr;
    const uint8_t* parents = nullptr;
    uint8_t count = 0;
    if (const u8g2gl_event_scope* scope = u8g2gl_event_scope::current()) {
        objs = scope->objs();
        parents = scope->parents();
        count = scope->count();
    } else if (const u8g2gl_screen* screen = u8g2gl_get_active_screen()) {
        objs = screen->desc->objs;
        parents = screen->desc->parents;
        count = screen->desc->obj_count;
    }
    if (objs == nullptr) {
        return;
    }
    uint8_t self = 0;
    while (self < count && objs[self] != this) {
        ++self;
    }
    if (self == count) {
        return;  // not on that tree: it moves alone (see the section note)
    }

    // --- Step 2: Move each descendant, and the origins its position bindings add ---
    for (uint8_t i = 0; i < count; ++i) {
        u8g2gl_obj* obj = objs[i];
        if (i == self || obj == nullptr || !u8g2gl_descends_from(objs, parents, count, i, self)) {
            continue;
        }
        obj->x_ = u8g2gl_coord_bound(obj->x_, dx);
        obj->y_ = u8g2gl_coord_bound(obj->y_, dy);
        shift_position_origins(obj, dx, dy);
        obj->mark_dirty();
    }
}

// u8g2gl_obj::binding_object / binding_subject
// Undo the handle's type erasure for a widget's observer callback. Both return
// nullptr for a free slot, which is how a notification arriving after the
// widget was destroyed (the destructor frees its slots) becomes a no-op.
//   binding — the u8g2gl_binding_desc registered with the subject
u8g2gl_obj* u8g2gl_obj::binding_object(void* binding) {
    auto* b = static_cast<u8g2gl_binding_desc*>(binding);
    return b ? b->obj : nullptr;
}

void* u8g2gl_obj::binding_subject(void* binding) {
    auto* b = static_cast<u8g2gl_binding_desc*>(binding);
    return b ? b->subject : nullptr;
}

void* u8g2gl_obj::get_bound_text_subject() const {
    const u8g2gl_binding_desc* b = u8g2gl_find_text_binding(this);
    return b != nullptr ? b->subject : nullptr;
}

const char* u8g2gl_obj::get_bound_text_fmt() const {
    const u8g2gl_binding_desc* b = u8g2gl_find_text_binding(this);
    return b != nullptr ? b->fmt : nullptr;
}

u8g2gl_subject_type_t u8g2gl_obj::get_bound_text_type() const {
    const u8g2gl_binding_desc* b = u8g2gl_find_text_binding(this);
    return b != nullptr ? b->subject_type : U8G2GL_SUBJECT_INT;
}
