/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/u8g2gl_types.h
 * Purpose: The shared vocabulary every other header depends on — the enums and
 *          constants that would otherwise create circular includes if they lived
 *          with the types that use them.
 *
 *          Every enum here carries an explicit uint8_t base type. That is not
 *          stylistic: an untyped enum is int, and these are stored in structs
 *          instantiated per object and per binding, where four bytes instead of
 *          one is multiplied across the whole screen.
 *
 * Description: Alignment, draw colour, font and bitmap modes, object flags,
 *              event kinds, and the sentinel constants (U8G2GL_NO_PARENT,
 *              U8G2GL_IDLE, U8G2GL_TIME_UNKNOWN) that mark "no value" in their
 *              respective domains
 *
 * Exported Types:
 * - u8g2gl_align_t: Text alignment
 * - u8g2gl_valign_t: Vertical text alignment (drawn by the label)
 * - u8g2gl_color_t: Draw color (0, 1, XOR)
 * - u8g2gl_font_mode_t: Font rendering mode
 * - u8g2gl_bitmap_mode_t: Bitmap rendering mode
 * - u8g2gl_overflow_t: Clip to the object's own box, or to its parent's clip
 * - u8g2gl_long_mode_t: Label overflow behaviour, for a text that stays still ([D-19])
 * - u8g2gl_scroll_mode_t: The label modes that scroll, which only u8g2gl_scroll_label takes
 * - u8g2gl_wrap_mode_t: The long_mode value that draws more than one line
 * - u8g2gl_event_t: The input events an application dispatches (§12.1)
 * - u8g2gl_trigger_t: What an element's event fires on (§12.3)
 * - u8g2gl_adjust_t: What an element being adjusted is told (§12.5)
 *
 * Exported Constants:
 * - U8G2GL_IDLE: The deadline that means "no deadline"
 * - U8G2GL_TIME_UNKNOWN: A time subject's value before the time is known
 * - U8G2GL_NO_PARENT: The parent index of a root object
 * - U8G2GL_FLAG_HIDDEN, U8G2GL_FLAG_DIRTY, U8G2GL_FLAG_DISABLED,
 *   U8G2GL_FLAG_FOCUSED, U8G2GL_FLAG_OVERFLOW_VISIBLE,
 *   U8G2GL_FLAG_FOCUS_STYLED, U8G2GL_FLAG_STYLE_VARIABLE: An object's flag bits
 *
 * Exported Functions:
 * - u8g2gl_min(): The smaller of two uint32_t values (used for deadlines)
 */
#ifndef U8G2GL_TYPES_H
#define U8G2GL_TYPES_H

#include <cstdint>
#include <cstddef>
#include <climits>

static constexpr uint32_t U8G2GL_IDLE = UINT32_MAX;

/// A time subject's value while the wall-clock time is not known — before NTP
/// has synced, or with no RTC fitted. u8g2gl_wall_clock publishes it, and
/// u8g2gl_clock renders it as "--:--" rather than a plausible but wrong time.
/// UINT32_MAX is 2106-02-07 as Unix epoch seconds, so it cannot be mistaken for
/// a real time a device will display.
static constexpr uint32_t U8G2GL_TIME_UNKNOWN = UINT32_MAX;
static constexpr uint8_t U8G2GL_NO_PARENT = UINT8_MAX;

// Flag constants (as uint8_t)
static constexpr uint8_t U8G2GL_FLAG_HIDDEN   = 0x01;
static constexpr uint8_t U8G2GL_FLAG_DIRTY    = 0x02;
static constexpr uint8_t U8G2GL_FLAG_DISABLED = 0x04;
// Set and cleared only by the runtime's focus ring (§12.2), never by a setter
// or a binding: exactly one ring member holds it while its screen is active.
static constexpr uint8_t U8G2GL_FLAG_FOCUSED  = 0x08;
// Set and cleared by set_overflow() alone: the object's clip is its parent's
// clip rather than its own box (§11.3, `overflow="visible"`).
static constexpr uint8_t U8G2GL_FLAG_OVERFLOW_VISIBLE = 0x10;
// Set and cleared only by the runtime with U8G2GL_FLAG_FOCUSED: the focus came
// with a `focus_style`, which then decides the focused look alone (§12.2).
// Without one, focus itself inverts the element.
static constexpr uint8_t U8G2GL_FLAG_FOCUS_STYLED = 0x20;
// Set and cleared only by the runtime with the applied style: it is one the
// program may change in place, so a font read through it earlier proves nothing.
static constexpr uint8_t U8G2GL_FLAG_STYLE_VARIABLE = 0x40;

// Alignment enum (WO6 Finding C: explicit narrow base type, was untyped `int`)
enum u8g2gl_align_t : uint8_t {
    U8G2GL_ALIGN_LEFT = 0,
    U8G2GL_ALIGN_CENTER,
    U8G2GL_ALIGN_RIGHT
};

// Vertical text alignment: where the glyph box (ascent to descent, the height
// the label measures) sits within a u8g2gl_label's box. A style property, as
// align is (u8g2gl_style), so a <style> may set it; only the label draws by it.
// Enumerator spelling matches the manifest's `emit="U8G2GL_VALIGN_{VALUE^^}"`.
enum u8g2gl_valign_t : uint8_t {
    U8G2GL_VALIGN_TOP = 0,     ///< Glyph box top at the label's top edge.
    U8G2GL_VALIGN_CENTER,      ///< Centred in the label's height. Default.
    U8G2GL_VALIGN_BOTTOM,      ///< Glyph box bottom at the label's bottom edge.
};

// Color enum (WO6 Finding C: explicit narrow base type, was untyped `int`)
enum u8g2gl_color_t : uint8_t {
    U8G2GL_COLOR_0 = 0,
    U8G2GL_COLOR_1 = 1,
    U8G2GL_COLOR_XOR = 2
};

// Font mode enum (WO6 Finding C: explicit narrow base type, was untyped `int`)
enum u8g2gl_font_mode_t : uint8_t {
    U8G2GL_FONT_MODE_SOLID = 0,
    U8G2GL_FONT_MODE_TRANSPARENT = 1
};

// Bitmap mode enum (WO6 Finding C: explicit narrow base type, was untyped `int`)
enum u8g2gl_bitmap_mode_t : uint8_t {
    U8G2GL_BITMAP_MODE_SOLID = 0,
    U8G2GL_BITMAP_MODE_TRANSPARENT = 1
};

// What an object's drawing is clipped to (§11.3), the `overflow` attribute.
// `clip`, the default, is the object's own box within its ancestors'; `visible`
// is its parent's clip instead (the panel at the top level), so it can draw
// past its own box but never past its container or the panel. Distinct from a
// label's long_mode below, which is how text that does not fit is shown.
// Enumerator spelling matches the manifest's `emit="U8G2GL_OVERFLOW_{VALUE^^}"`.
enum u8g2gl_overflow_t : uint8_t {
    U8G2GL_OVERFLOW_CLIP = 0,   ///< Clipped to its own box. Default.
    U8G2GL_OVERFLOW_VISIBLE,    ///< Clipped to its parent's clip.
};

// How a label shows text wider than its box ([D-19], design_spec.md §6.3), the
// `long_mode` attribute. One property with three enum types, because the modes
// need classes of their own: u8g2gl_label draws one still line and takes this
// type only, u8g2gl_scroll_label also takes u8g2gl_scroll_mode_t, and
// u8g2gl_wrap_label also takes u8g2gl_wrap_mode_t. So asking a plain label to
// scroll or wrap is refused by the compiler, never ignored on the device.
//
// Enumerator spelling matches the manifest's `emit="U8G2GL_LONG_{VALUE^^}"`
// (design_spec.md §13.7) — U8G2GL_LONG_*, not U8G2GL_LONG_MODE_*.
enum u8g2gl_long_mode_t : uint8_t {
    U8G2GL_LONG_CLIP = 0,      ///< Hard clip at the widget bounds. Default.
    U8G2GL_LONG_DOTS = 1,      ///< Whole glyphs, then an ellipsis, when text overflows.
};

// The long_mode values that move the text, which only a u8g2gl_scroll_label
// takes. The numbers follow u8g2gl_long_mode_t's, so one byte holds either.
enum u8g2gl_scroll_mode_t : uint8_t {
    U8G2GL_LONG_SCROLL = 2,           ///< Marquee that reverses at each end.
    U8G2GL_LONG_SCROLL_CIRCULAR = 3,  ///< Marquee that wraps round, endlessly.
};

// The long_mode value that draws more than one line, which only a
// u8g2gl_wrap_label takes.
enum u8g2gl_wrap_mode_t : uint8_t {
    U8G2GL_LONG_WRAP = 4,  ///< Fills the width and carries on below.
};

// Inline helper
inline uint32_t u8g2gl_min(uint32_t a, uint32_t b) {
    return a < b ? a : b;
}

/**
 * @brief A semantic input event, which the application dispatches with
 *        ui_dispatch(), the generated wrapper over u8g2gl_dispatch() (§12.1).
 *
 * The application reads its own hardware, debounces it and times long presses;
 * the framework never times input. An encoder and a set of buttons map onto
 * the same three actions: CW and NEXT move focus forward, CCW and PREV move it
 * back, CLICK and PRESS fire the focused element's `press` events, and the two
 * long events fire its `long_press` events. While the focused element is being
 * adjusted (§12.5) they change its value instead: see u8g2gl_adjust_t.
 *
 * The first five values keep the numbers they had before dispatch existed; the
 * rest are appended, so no existing value changes meaning.
 */
enum u8g2gl_event_t : uint8_t {
    U8G2GL_EVENT_NONE = 0,              ///< No event; dispatching it does nothing
    U8G2GL_EVENT_ENCODER_CW,            ///< Move focus forward
    U8G2GL_EVENT_ENCODER_CCW,           ///< Move focus back
    U8G2GL_EVENT_ENCODER_CLICK,         ///< Fire the focused element's `press`
    U8G2GL_EVENT_BUTTON_PRESS,          ///< Fire the focused element's `press`
    U8G2GL_EVENT_BUTTON_LONG_PRESS,     ///< Fire the focused element's `long_press`
    U8G2GL_EVENT_ENCODER_LONG_CLICK,    ///< Fire the focused element's `long_press`
    U8G2GL_EVENT_BUTTON_NEXT,           ///< Move focus forward
    U8G2GL_EVENT_BUTTON_PREV,           ///< Move focus back
};

/**
 * @brief What happened to an element: what an element's event fires on
 *        (§12.3), and what a C++ extension hears through
 *        u8g2gl_obj::on_child_event() (design_spec "Child events for C++
 *        extensions").
 *
 * The first three are the input triggers. They alone have an XML trigger
 * (`<event_cb trigger=…>`), so they alone appear in a generated event table
 * and reach an `<event_cb>` callback. The rest are offered only to the hook:
 * C++ only, no attribute, no schema. New kinds are appended, so the values
 * already emitted into generated tables never change.
 */
enum u8g2gl_trigger_t : uint8_t {
    U8G2GL_TRIGGER_PRESS = 0,           ///< A press reached the focused element
    U8G2GL_TRIGGER_LONG_PRESS,          ///< A long press reached the focused element
    U8G2GL_TRIGGER_VALUE_CHANGED,       ///< Input changed the element's value; never a binding or a setter
    // --- Hook only: no XML trigger ---
    U8G2GL_TRIGGER_FOCUS_GAINED,        ///< The focus ring moved onto the element
    U8G2GL_TRIGGER_FOCUS_LOST,          ///< The focus ring moved off the element
    U8G2GL_TRIGGER_SCROLL_CYCLE,        ///< Label: a scroll cycle, or a fitting text's dwell, completed
    U8G2GL_TRIGGER_OVERFLOW_CHANGED,    ///< Label: its text started or stopped being wider than its box
    U8G2GL_TRIGGER_ANIMATION_DONE,      ///< Progress bar: its animated fill reached its target
    U8G2GL_TRIGGER_MINUTE_CHANGED,      ///< Clock: the minute it shows changed, or first became known
    U8G2GL_TRIGGER_TIME_UNKNOWN,        ///< Clock: its time became unknown ("--:--")
};

/**
 * @brief What u8g2gl_dispatch() tells an element whose value is adjusted with
 *        next and previous (§12.5), through u8g2gl_obj::on_adjust_input().
 *
 * An element that can be adjusted hears START once, any number of UP and DOWN,
 * then one FINISH or STOP. New kinds are appended; an override must ignore one
 * it does not know.
 */
enum u8g2gl_adjust_t : uint8_t {
    U8G2GL_ADJUST_START = 0,  ///< A press wants to adjust the element; return whether it can be
    U8G2GL_ADJUST_UP,         ///< One step up: next, or the encoder clockwise
    U8G2GL_ADJUST_DOWN,       ///< One step down: previous, or the encoder anticlockwise
    U8G2GL_ADJUST_FINISH,     ///< A press: keep what was chosen
    U8G2GL_ADJUST_STOP,       ///< A long press, or focus was taken away: choose nothing new
};

#endif // U8G2GL_TYPES_H
