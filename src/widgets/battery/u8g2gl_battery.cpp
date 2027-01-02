/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/battery/u8g2gl_battery.cpp
 *
 * Purpose: Implements the battery. Its inside is drawn a row at a time from one
 *          question, whether a pixel is lit, so that no pixel is drawn twice and
 *          an xor draw colour is right too.
 *
 * Description: The marks, the accessors, the bindings and the drawing
 *
 * Implements:
 * - mark, QUESTION, EXCLAMATION, BOLT, LARGE_BOLT: The marks inside the battery
 * - shape, shape_of(): The measurements of a battery of any size
 * - u8g2gl_battery: UNKNOWN, the level when it is not known
 * - u8g2gl_battery: set_value(), get_value(), bind_value(), on_value_changed()
 * - u8g2gl_battery: set_charging(), get_charging(), bind_charging(), on_charging_changed()
 * - u8g2gl_battery: set_low_value(), get_low_value(), set_orientation(), get_orientation()
 * - u8g2gl_battery: filled()
 * - u8g2gl_battery: tick(), draws_own_outline(), render() [u8g2gl_obj]
 */
#include "widgets/battery/u8g2gl_battery.h"
#include "draw/u8g2gl_draw.h"

// Spelled three ways across U8G2's distributions; see u8g2gl_button.cpp.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

namespace {

// A mark inside the battery: a small picture, drawn at a whole number of times
// its size. Each row's lowest bit is its rightmost pixel.
struct mark {
    uint8_t width;
    uint8_t height;
    uint8_t rows[9];
};

constexpr mark QUESTION = {3, 5, {0x06, 0x01, 0x02, 0x00, 0x02}};
constexpr mark EXCLAMATION = {3, 5, {0x02, 0x02, 0x02, 0x00, 0x02}};
constexpr mark BOLT = {3, 5, {0x01, 0x02, 0x07, 0x02, 0x04}};
// Three by five enlarged reads as a plus sign, so a larger battery has its own.
constexpr mark LARGE_BOLT = {5, 9, {0x02, 0x06, 0x0C, 0x0C, 0x1F, 0x06, 0x06, 0x0C, 0x08}};

// The battery's measurements along its length and across it, in pixels.
struct shape {
    int16_t contact;  // how long the contact is
    int16_t gap;      // from the outside of the frame to the level, on each side
    int16_t inside;   // how long a full level is; 0 or less when there is no room
};

// shape_of
//   length — the battery's, contact included
//   depth  — across it
shape shape_of(int16_t length, int16_t depth) {
    shape s;
    s.contact = static_cast<int16_t>((length + 12) / 16);
    s.gap = depth >= 7 ? 2 : 1;  // a dark line inside the frame, where there is room
    s.inside = static_cast<int16_t>(length - s.contact - 2 * s.gap);
    return s;
}

}  // namespace

// u8g2gl_battery
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_battery::u8g2gl_battery() = default;

constexpr uint8_t u8g2gl_battery::UNKNOWN;

// u8g2gl_battery::filled
// Rounded to the nearest pixel, except that a little is never nothing and
// nearly full is never full.
//   level — 0 to 100, or UNKNOWN, which fills nothing
int16_t u8g2gl_battery::filled(uint8_t level) const {
    const bool upright = orientation_ == U8G2GL_ORIENTATION_VERTICAL;
    const int16_t around = static_cast<int16_t>(2 * get_resolved_style().padding);
    const int16_t length = static_cast<int16_t>((upright ? h_ : w_) - around);
    const int16_t depth = static_cast<int16_t>((upright ? w_ : h_) - around);
    const int16_t inside = shape_of(length, depth).inside;
    if (inside <= 0 || level == 0 || level == UNKNOWN) {
        return 0;
    }
    int16_t pixels = static_cast<int16_t>((static_cast<int32_t>(level) * inside + 50) / 100);
    if (level < 100 && pixels == inside) {
        --pixels;
    }
    return pixels == 0 ? 1 : pixels;
}

// u8g2gl_battery::set_value
// A level that draws the same picture is kept, and no frame is sent for it.
//   percent — the new level; below 0 is not known
void u8g2gl_battery::set_value(int32_t percent) {
    const uint8_t level = percent < 0 ? UNKNOWN : static_cast<uint8_t>(percent > 100 ? 100 : percent);
    const uint8_t before = level_;
    if (level == before) {
        return;
    }
    level_ = level;
    if ((level == UNKNOWN) != (before == UNKNOWN) || (level <= low_) != (before <= low_) ||
        filled(level) != filled(before)) {
        mark_dirty();
    }
}

int8_t u8g2gl_battery::get_value() const {
    return level_ == UNKNOWN ? static_cast<int8_t>(-1) : static_cast<int8_t>(level_);
}

// u8g2gl_battery::bind_value
// Through the base object's shared pool, so it is counted like every other
// binding ([D-21]).
//   subject — int subject to observe; must outlive this battery
bool u8g2gl_battery::bind_value(u8g2gl_subject_int_base* subject) {
    return add_value_binding(subject, U8G2GL_SUBJECT_INT, &u8g2gl_battery::on_value_changed);
}

// u8g2gl_battery::on_value_changed
// Observer callback registered only by bind_value(), so the downcasts are safe.
//   binding — handle from add_value_binding(); inactive after destruction
void u8g2gl_battery::on_value_changed(void* binding) {
    auto* battery = static_cast<u8g2gl_battery*>(binding_object(binding));
    auto* subject = static_cast<u8g2gl_subject_int_base*>(binding_subject(binding));
    if (battery == nullptr || subject == nullptr) {
        return;
    }
    battery->set_value(subject->get());
}

// u8g2gl_battery::set_charging
//   charging — whether to show the bolt
void u8g2gl_battery::set_charging(bool charging) {
    if (charging_ != charging) {
        charging_ = charging;
        mark_dirty();
    }
}

bool u8g2gl_battery::get_charging() const {
    return charging_;
}

// u8g2gl_battery::bind_charging
//   subject — bool subject to observe; must outlive this battery
bool u8g2gl_battery::bind_charging(u8g2gl_subject_bool_base* subject) {
    return add_value_binding(subject, U8G2GL_SUBJECT_BOOL, &u8g2gl_battery::on_charging_changed);
}

// u8g2gl_battery::on_charging_changed
// Observer callback registered only by bind_charging(), so the downcasts are safe.
//   binding — handle from add_value_binding(); inactive after destruction
void u8g2gl_battery::on_charging_changed(void* binding) {
    auto* battery = static_cast<u8g2gl_battery*>(binding_object(binding));
    auto* subject = static_cast<u8g2gl_subject_bool_base*>(binding_subject(binding));
    if (battery == nullptr || subject == nullptr) {
        return;
    }
    battery->set_charging(subject->get());
}

// u8g2gl_battery::set_low_value
//   percent — the highest level that is low
void u8g2gl_battery::set_low_value(int32_t percent) {
    const uint8_t low = static_cast<uint8_t>(percent < 0 ? 0 : (percent > 100 ? 100 : percent));
    if (low_ != low) {
        low_ = low;
        mark_dirty();
    }
}

uint8_t u8g2gl_battery::get_low_value() const {
    return low_;
}

// u8g2gl_battery::set_orientation
//   orientation — lying or standing
void u8g2gl_battery::set_orientation(u8g2gl_orientation_t orientation) {
    if (orientation_ != orientation) {
        orientation_ = orientation;
        mark_dirty();
    }
}

u8g2gl_orientation_t u8g2gl_battery::get_orientation() const {
    return orientation_;
}

// u8g2gl_battery::tick
//   now_ms — current system millisecond timestamp (unused)
uint32_t u8g2gl_battery::tick(uint32_t now_ms) {
    (void)now_ms;
    return U8G2GL_IDLE;
}

bool u8g2gl_battery::draws_own_outline() const {
    return true;
}

// u8g2gl_battery::render
//   display — U8G2 display driver instance
void u8g2gl_battery::render(U8G2& display) {
    // --- Step 1: The space it has, along the battery and across it ---
    const u8g2gl_style style = get_resolved_style();
    display.setDrawColor(begin_inverted_box(display, style));
    const bool upright = orientation_ == U8G2GL_ORIENTATION_VERTICAL;
    const int16_t left = static_cast<int16_t>(x_ + style.padding);
    int16_t top = static_cast<int16_t>(y_ + style.padding);
    int16_t width = static_cast<int16_t>(w_ - 2 * style.padding);
    int16_t height = static_cast<int16_t>(h_ - 2 * style.padding);
    const int16_t depth = upright ? width : height;
    const shape s = shape_of(upright ? height : width, depth);
    if (s.inside <= 0 || depth <= 2 * s.gap) {
        return;
    }

    // --- Step 2: The contact, and the frame in what is left ---
    const int16_t shoulder = static_cast<int16_t>((depth + 2) / 4);
    const int16_t across = static_cast<int16_t>(depth - 2 * shoulder);
    if (upright) {
        u8g2gl_draw_square_box(display, static_cast<int16_t>(left + shoulder), top, across, s.contact, true);
        top = static_cast<int16_t>(top + s.contact);
        height = static_cast<int16_t>(height - s.contact);
    } else {
        width = static_cast<int16_t>(width - s.contact);
        u8g2gl_draw_square_box(display, static_cast<int16_t>(left + width), static_cast<int16_t>(top + shoulder),
                               s.contact, across, true);
    }
    u8g2gl_draw_square_box(display, left, top, width, height, false);

    // --- Step 3: The mark, as large as fits inside the frame, in the middle ---
    // Over a level that reaches the middle it is drawn dark on lit.
    const int16_t room_x = static_cast<int16_t>(width - 2);
    const int16_t room_y = static_cast<int16_t>(height - 2);
    const mark* m = nullptr;
    int16_t scale = static_cast<int16_t>(((room_x < room_y ? room_x : room_y) + 2) / 7);
    if (charging_) {
        m = &BOLT;
        // The large one leaves half of the length free, for the level to show in.
        const int16_t by_width = static_cast<int16_t>(room_x / (upright ? 7 : 14));
        const int16_t by_height = static_cast<int16_t>(room_y / (upright ? 18 : 9));
        const int16_t large = by_width < by_height ? by_width : by_height;
        if (large > 0) {
            m = &LARGE_BOLT;
            scale = large;
        }
    } else if (level_ == UNKNOWN) {
        m = &QUESTION;
    } else if (level_ <= low_) {
        m = &EXCLAMATION;
    }
    if (scale < 1) {
        scale = 1;
    }
    const int16_t mark_w = static_cast<int16_t>(m == nullptr ? 0 : m->width * scale);
    const int16_t mark_h = static_cast<int16_t>(m == nullptr ? 0 : m->height * scale);
    if (mark_w > room_x || mark_h > room_y) {
        m = nullptr;
    }
    const int16_t mark_x = static_cast<int16_t>(1 + (room_x - mark_w) / 2);
    const int16_t mark_y = static_cast<int16_t>(1 + (room_y - mark_h) / 2);
    const int16_t level = filled(level_);
    const bool dark_mark = 2 * (level + s.gap) > (upright ? height : width);

    // --- Step 4: The inside, in runs of lit pixels, a row at a time ---
    for (int16_t y = 1; y <= room_y; ++y) {
        int16_t run = 0;
        for (int16_t x = 1; x <= room_x + 1; ++x) {
            bool lit = false;
            if (x > room_x) {
                // Past the end: only closes the last run.
            } else if (m != nullptr && y >= mark_y && y < mark_y + mark_h && x >= mark_x - 1 && x <= mark_x + mark_w) {
                // The mark, and one column at each side to keep the level off it.
                const bool on = x >= mark_x && x < mark_x + mark_w &&
                                ((m->rows[(y - mark_y) / scale] >> (m->width - 1 - (x - mark_x) / scale)) & 1) != 0;
                lit = on != dark_mark;
            } else if (x >= s.gap && x < width - s.gap && y >= s.gap && y < height - s.gap) {
                lit = upright ? y >= height - s.gap - level : x < s.gap + level;
            }
            if (lit) {
                ++run;
            } else if (run > 0) {
                u8g2gl_draw_hline(display, static_cast<int16_t>(left + x - run), static_cast<int16_t>(top + y), run);
                run = 0;
            }
        }
    }
}
