/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_label_classes.cpp
 *
 * Purpose: Holds the two label classes to their contract: a u8g2gl_scroll_label
 *          that is not scrolling is a u8g2gl_label to the pixel and the frame,
 *          and C++ can turn its scrolling off and on. The designer relies on
 *          the first, building every label as the scrolling class while the
 *          firmware builds a still one plain (design_spec §6.3).
 *
 * Description: Draws both classes side by side in clip and dots, comparing
 *              what each drew, the frames each asked for and the events each
 *              raised; toggles scrolling through both setters and through a
 *              reference to the base; and checks what each class accepts.
 *              Refusing a scrolling mode on a plain label is a compile error,
 *              tested by label_guard/.
 *
 * Implements:
 * File scope:
 * - event_listener: A parent that records its label's events
 * - drawn:          What one label did over a run of changes
 * - run():          Puts one label through that run
 */
#include <gtest/gtest.h>

#include <string>
#include <type_traits>
#include <vector>

#include "U8g2lib.h"
#include "core/u8g2gl_core.h"
#include "core/u8g2gl_obj.h"
#include "widgets/label/u8g2gl_label.h"
#include "widgets/label/u8g2gl_scroll_label.h"
#include "styled.h"

namespace {

// Keeps every event offered to it.
class event_listener : public u8g2gl_obj {
public:
    std::vector<u8g2gl_trigger_t> heard;  // In the order they arrived
    bool on_child_event(u8g2gl_obj*, u8g2gl_trigger_t event) override {
        heard.push_back(event);
        return true;
    }
};

// Everything a label's run can show: where each frame drew, whether it then
// asked for another, each tick's answer, and the events.
struct drawn {
    std::vector<int> positions;             // x and y of each frame's text
    std::vector<bool> dirty_after;          // Whether the label asked for another frame
    std::vector<uint32_t> ticks;            // What tick() returned
    std::vector<u8g2gl_trigger_t> events;   // What its parent heard

    bool operator==(const drawn& other) const {
        return positions == other.positions && dirty_after == other.dirty_after && ticks == other.ticks &&
               events == other.events;
    }
};

// run
// A label of either class through a fitting text, an overflowing one, a
// resize and an empty text, drawn after each.
//   mode  — clip or dots
//   align — where it draws
template <typename Label>
drawn run(u8g2gl_long_mode_t mode, u8g2gl_align_t align) {
    event_listener root;
    styled<Label> label;
    u8g2gl_obj* const objs[] = {&root, &label};
    const uint8_t parents[] = {U8G2GL_NO_PARENT, 0};
    const u8g2gl_event_scope scope(objs, parents, 2);
    U8G2 display;
    drawn result;
    uint32_t now = 0;
    const auto frame = [&] {
        label.clear_dirty();
        label.render(display);
        result.positions.push_back(static_cast<int16_t>(display.last_draw_utf8_x));
        result.positions.push_back(static_cast<int16_t>(display.last_draw_utf8_y));
        result.positions.push_back(display.draw_utf8_count);
        result.dirty_after.push_back(label.is_dirty());
        result.ticks.push_back(label.tick(now += 7000));
    };

    label.set_coords(10, 4, 50, 12);
    label.set_align(align);
    label.set_long_mode(mode);
    display.utf8_width_val = 20;
    label.set_text("fits");
    frame();
    frame();
    display.utf8_width_val = 90;
    label.set_text("far too wide for it");
    frame();
    frame();
    label.set_coords(10, 4, 100, 12);
    frame();
    label.set_text("");
    frame();
    result.events = root.heard;
    return result;
}

}  // namespace

TEST(LabelClasses, AStillScrollLabelIsAPlainLabelToThePixelAndTheFrame) {
    for (const u8g2gl_long_mode_t mode : {U8G2GL_LONG_CLIP, U8G2GL_LONG_DOTS}) {
        for (const u8g2gl_align_t align : {U8G2GL_ALIGN_LEFT, U8G2GL_ALIGN_CENTER, U8G2GL_ALIGN_RIGHT}) {
            const drawn plain = run<u8g2gl_label>(mode, align);
            EXPECT_TRUE(plain == run<u8g2gl_scroll_label>(mode, align))
                << "mode " << static_cast<int>(mode) << ", align " << static_cast<int>(align);
            // The run is worth comparing: the text overflowed, then fitted.
            EXPECT_EQ(plain.events, (std::vector<u8g2gl_trigger_t>{U8G2GL_TRIGGER_OVERFLOW_CHANGED,
                                                                   U8G2GL_TRIGGER_OVERFLOW_CHANGED}));
        }
    }
}

TEST(LabelClasses, CppTurnsScrollingOffAndOn) {
    u8g2gl_scroll_label label;
    U8G2 display;
    display.utf8_width_val = 200;
    label.set_coords(0, 0, 60, 12);
    label.set_text("A line that needs scrolling");
    label.set_scroll_px_per_sec(100);
    label.set_initial_delay_ms(0);

    // --- On: it moves ---
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    EXPECT_EQ(label.get_long_mode(), U8G2GL_LONG_SCROLL);
    label.render(display);
    label.tick(0);
    label.tick(1);
    label.tick(11);
    label.render(display);
    EXPECT_LT(static_cast<int16_t>(display.last_draw_utf8_x), 0);

    // --- Off: it idles, back at its box's left ---
    label.set_long_mode(U8G2GL_LONG_CLIP);
    EXPECT_EQ(label.get_long_mode(), U8G2GL_LONG_CLIP);
    EXPECT_EQ(label.tick(20), U8G2GL_IDLE);
    label.render(display);
    EXPECT_EQ(display.last_draw_utf8_x, 0);

    // --- On again: from the start, its speed kept ---
    label.set_long_mode(U8G2GL_LONG_SCROLL_CIRCULAR);
    EXPECT_EQ(label.get_scroll_px_per_sec(), 100);
    label.render(display);
    EXPECT_EQ(display.last_draw_utf8_x, 0);
    label.tick(100);
    label.tick(101);
    label.render(display);
    EXPECT_LT(static_cast<int16_t>(display.last_draw_utf8_x), 0);
}

// A hybrid's member or a helper may hold any label as a u8g2gl_label.
TEST(LabelClasses, AStillModeSetThroughTheBaseStopsAScrollLabel) {
    u8g2gl_scroll_label label;
    U8G2 display;
    display.utf8_width_val = 200;
    label.set_coords(0, 0, 60, 12);
    label.set_text("A line that needs scrolling");
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.render(display);
    EXPECT_NE(label.tick(0), U8G2GL_IDLE);

    u8g2gl_label& as_plain = label;
    as_plain.set_long_mode(U8G2GL_LONG_DOTS);
    EXPECT_EQ(label.get_long_mode(), U8G2GL_LONG_DOTS);
    label.render(display);
    EXPECT_EQ(label.tick(1), U8G2GL_IDLE);
}

TEST(LabelClasses, TheScrollingClassCostsOnlyItsOwnState) {
    EXPECT_LT(sizeof(u8g2gl_label), sizeof(u8g2gl_scroll_label));
    EXPECT_LE(sizeof(u8g2gl_scroll_label), sizeof(u8g2gl_label) + 16);
    EXPECT_TRUE((std::is_base_of_v<u8g2gl_label, u8g2gl_scroll_label>));
}
