/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_label.cpp
 *
 * Purpose: Verification suite for u8g2gl_label, including the marquee
 *          behaviour absorbed from the deleted u8g2gl_scrolling_label
 *          (PR-3R WO2, [D-19]). The scrolling-mode tests below are the former
 *          test_scrolling_label.cpp suite, moved and re-targeted at
 *          long_mode="scroll" rather than rewritten — the work order was a
 *          relocation, and a relocation that quietly altered timing would be
 *          a regression no test here would catch if the assertions had been
 *          rewritten instead of moved. Also proves that scrolling is scheduled
 *          by due time and that a resized label re-measures its text.
 *
 * Description: GoogleTest suite exercising the complete contract of
 *              u8g2gl_label across all four long_mode values, and bound text
 *              (PR-04 WO10b): a label bound to a subject draws that subject's
 *              value, asserted on the text the U8G2 stub's ordered call log
 *              recorded (it copies the text, so a value formatted on render()'s
 *              stack can still be read after render() returns). It also covers
 *              due-time scroll scheduling (exact rate, no catch-up burst, one
 *              step per due time) and re-measuring a label when it is resized.
 */
#include <gtest/gtest.h>
#include "widgets/label/u8g2gl_label.h"
#include "widgets/label/u8g2gl_scroll_label.h"
#include "core/u8g2gl_coord.h"
#include "core/u8g2gl_core.h"
#include "core/u8g2gl_obj.h"
#include "core/u8g2gl_tree.h"
#include "core/u8g2gl_types.h"
#include "binding/u8g2gl_subject.h"
#include "U8g2lib.h"
#include "styled.h"
#include <cstring>
#include <iostream>
#include <string>
#include <vector>

// These tests bind by hand, so the program supplies the pool, before any test
// runs; the runtime has none (§16).
[[maybe_unused]] static const bool s_binding_pool_set = U8G2GL_SET_BINDING_POOL(16);

// Test dummy font array
static const uint8_t s_mock_font[4] = { 0x01, 0x02, 0x03, 0x04 };

// =====================================================================
// Core behaviour: construction, text, static (clip) rendering, alignment
// =====================================================================

TEST(Label, DefaultConstruction) {
    u8g2gl_scroll_label label;

    // Default label holds nullptr text, defaults to long_mode="clip", and
    // returns idle on tick (clip never animates).
    EXPECT_EQ(label.get_text(), nullptr);
    EXPECT_EQ(label.get_long_mode(), U8G2GL_LONG_CLIP);
    EXPECT_EQ(label.tick(0), U8G2GL_IDLE);
    EXPECT_FALSE(label.is_dirty());

    // Default marquee configuration, carried from the absorbed
    // u8g2gl_scrolling_label even though clip mode never uses it.
    EXPECT_EQ(label.get_scroll_px_per_sec(), 25);
    EXPECT_EQ(label.get_initial_delay_ms(), 3000);
    EXPECT_EQ(label.get_static_dwell_ms(), 5000);
}

TEST(Label, SetText) {
    u8g2gl_label label;
    const char* literal = "Hello";

    label.set_text(literal);
    EXPECT_EQ(label.get_text(), literal);

    // Clear back to nullptr
    label.set_text(nullptr);
    EXPECT_EQ(label.get_text(), nullptr);
}

TEST(Label, SetTextMarksDirty) {
    u8g2gl_label label;
    EXPECT_FALSE(label.is_dirty());

    label.set_text("Updated");
    EXPECT_TRUE(label.is_dirty());

    label.clear_dirty();
    EXPECT_FALSE(label.is_dirty());
}

TEST(Label, SetTextUnchangedDoesNotMarkDirty) {
    u8g2gl_label label;
    const char* literal = "Same";
    label.set_text(literal);
    label.clear_dirty();

    label.set_text(literal);  // identical pointer — no visible change
    EXPECT_FALSE(label.is_dirty());
}

TEST(Label, TickAlwaysIdleUnderClip) {
    u8g2gl_label label;
    label.set_text("Static");

    // Static text never animates regardless of timestamp
    EXPECT_EQ(label.tick(0), U8G2GL_IDLE);
    EXPECT_EQ(label.tick(12345), U8G2GL_IDLE);
    EXPECT_EQ(label.tick(999999), U8G2GL_IDLE);
}

TEST(Label, RenderWithNullText) {
    u8g2gl_label label;
    U8G2 display;

    // render() with nullptr text must early-exit safely without drawing
    label.render(display);
    EXPECT_EQ(display.draw_utf8_count, 0);
}

TEST(Label, RenderEmptyTextDoesNotDraw) {
    u8g2gl_label label;
    label.set_text("");
    U8G2 display;

    // render() with empty string must also early-exit
    label.render(display);
    EXPECT_EQ(display.draw_utf8_count, 0);
}

TEST(Label, RenderDrawsText) {
    styled<u8g2gl_label> label;
    label.set_coords(10, 20, 60, 16);
    label.set_font(s_mock_font);
    label.set_text("Hello");

    U8G2 display;
    label.render(display);

    EXPECT_EQ(display.last_font, s_mock_font);
    EXPECT_EQ(display.draw_utf8_count, 1);
    EXPECT_STREQ(display.last_draw_utf8_text, "Hello");
}

TEST(Label, AlignmentRenderingUnderClip) {
    U8G2 display;
    display.utf8_width_val = 30; // Mock width of text

    // 1. Left alignment (default)
    {
        styled<u8g2gl_label> label;
        label.set_coords(10, 5, 80, 20);
        label.set_align(U8G2GL_ALIGN_LEFT);
        label.set_text("Aligned");

        display.draw_utf8_count = 0;
        label.render(display);
        EXPECT_EQ(display.last_draw_utf8_x, 10);
    }

    // 2. Center alignment: x + (w - textWidth) / 2 = 10 + (80 - 30) / 2 = 35
    {
        styled<u8g2gl_label> label;
        label.set_coords(10, 5, 80, 20);
        label.set_align(U8G2GL_ALIGN_CENTER);
        label.set_text("Aligned");

        display.draw_utf8_count = 0;
        label.render(display);
        EXPECT_EQ(display.last_draw_utf8_x, 35);
    }

    // 3. Right alignment: x + (w - textWidth) = 10 + (80 - 30) = 60
    {
        styled<u8g2gl_label> label;
        label.set_coords(10, 5, 80, 20);
        label.set_align(U8G2GL_ALIGN_RIGHT);
        label.set_text("Aligned");

        display.draw_utf8_count = 0;
        label.render(display);
        EXPECT_EQ(display.last_draw_utf8_x, 60);
    }
}

TEST(Label, VerticalCentering) {
    U8G2 display;
    display.ascent_val = 10;
    display.descent_val = -2; // fontHeight = 10 - (-2) = 12

    // Positive height: h = 20, y = 5 -> yOffset = (20 - 12) / 2 = 4 -> drawY = 9
    {
        u8g2gl_label label;
        label.set_coords(0, 5, 50, 20);
        label.set_text("Centered");

        label.render(display);
        EXPECT_EQ(display.last_draw_utf8_y, 9);
    }

    // Zero height: h = 0 -> yOffset = 0 -> drawY = y
    {
        u8g2gl_label label;
        label.set_coords(0, 5, 50, 0);
        label.set_text("ZeroH");

        label.render(display);
        EXPECT_EQ(display.last_draw_utf8_y, 5);
    }
}

TEST(Label, StyleApplication) {
    styled<u8g2gl_label> label;
    label.set_text("Styled");
    label.set_draw_color(U8G2GL_COLOR_0);
    label.set_font_mode(U8G2GL_FONT_MODE_TRANSPARENT);

    U8G2 display;
    label.render(display);

    EXPECT_EQ(display.getDrawColor(), 0);
    EXPECT_EQ(display.last_font_mode, static_cast<uint8_t>(U8G2GL_FONT_MODE_TRANSPARENT));
}

TEST(Label, InheritsFromObj) {
    u8g2gl_label label;
    label.set_coords(1, 2, 30, 10);
    label.set_text("Polymorphic");

    // Static pointer conversion
    u8g2gl_obj* obj = &label;
    EXPECT_EQ(obj->get_x(), 1);
    EXPECT_EQ(obj->get_y(), 2);
    EXPECT_EQ(obj->get_width(), 30);
    EXPECT_EQ(obj->get_height(), 10);

    // Virtual dispatch for tick()
    EXPECT_EQ(obj->tick(500), U8G2GL_IDLE);

    // Virtual dispatch for render()
    U8G2 display;
    obj->render(display);
    EXPECT_EQ(display.draw_utf8_count, 1);
    EXPECT_STREQ(display.last_draw_utf8_text, "Polymorphic");
}

// =====================================================================
// valign: default, guard, and the row each value draws at
// (test_label_valign.cpp proves the same in real U8G2 pixels)
// =====================================================================

TEST(LabelValign, DefaultIsCenter) {
    u8g2gl_label label;
    EXPECT_EQ(label.get_valign(), U8G2GL_VALIGN_CENTER);
}

TEST(LabelValign, SetValignMarksDirty) {
    styled<u8g2gl_label> label;
    label.clear_dirty();
    label.set_valign(U8G2GL_VALIGN_TOP);
    EXPECT_TRUE(label.is_dirty());
    EXPECT_EQ(label.get_valign(), U8G2GL_VALIGN_TOP);
}

// set_valign() is u8g2gl_obj's style setter, guarded as set_align() is: on the
// value and on the property being set. Setting it again to the same value is
// no change; the first explicit set of the default is one, because it records
// the property as the label's own (§10), which a later style cannot override.
TEST(LabelValign, TheSameStyleAgainDoesNotMarkDirty) {
    static constexpr u8g2gl_style middle = u8g2gl_style().with_valign(U8G2GL_VALIGN_CENTER);
    u8g2gl_label label;
    label.apply_style(middle);
    label.clear_dirty();
    label.apply_style(middle);
    EXPECT_FALSE(label.is_dirty());
    EXPECT_TRUE(label.get_resolved_style().has(U8G2GL_STYLE_VALIGN));
}

// Glyph box 12 high (ascent 10, descent -2) in a box at y 5, 20 high: top
// draws at 5, centre at 5 + (20 - 12) / 2 = 9, bottom at 5 + 20 - 12 = 13.
// A label with no height draws at its y whatever the value.
TEST(LabelValign, EachValueDrawsAtItsRow) {
    struct row_case {
        u8g2gl_valign_t valign;
        int16_t h;
        int expected_y;
    };
    const row_case cases[] = {
        {U8G2GL_VALIGN_TOP, 20, 5},    {U8G2GL_VALIGN_CENTER, 20, 9}, {U8G2GL_VALIGN_BOTTOM, 20, 13},
        {U8G2GL_VALIGN_TOP, 0, 5},     {U8G2GL_VALIGN_CENTER, 0, 5},  {U8G2GL_VALIGN_BOTTOM, 0, 5},
    };
    for (const row_case& c : cases) {
        U8G2 display;
        display.ascent_val = 10;
        display.descent_val = -2;
        styled<u8g2gl_label> label;
        label.set_coords(0, 5, 50, c.h);
        label.set_text("Row");
        label.set_valign(c.valign);
        label.render(display);
        EXPECT_EQ(display.last_draw_utf8_y, c.expected_y)
            << "valign " << static_cast<int>(c.valign) << ", h " << c.h;
    }
}

// The ellipsis is drawn on the same row as the text it ends.
TEST(LabelValign, DotsEllipsisFollowsTheRow) {
    U8G2 display;
    display.ascent_val = 10;
    display.descent_val = -2;
    display.custom_utf8_width = [](const char* s) -> int {
        return std::string(s) == "..." ? 12 : 200;
    };
    styled<u8g2gl_label> label;
    label.set_coords(0, 5, 50, 20);
    label.set_long_mode(U8G2GL_LONG_DOTS);
    label.set_text("This text is much wider than the widget");
    label.set_valign(U8G2GL_VALIGN_BOTTOM);
    label.render(display);
    EXPECT_STREQ(display.last_draw_utf8_text, "...");
    EXPECT_EQ(display.last_draw_utf8_y, 13);
}

// Changing valign moves only the row: a scrolling label keeps its place in
// the marquee rather than rewinding.
TEST(LabelValign, ChangingItDoesNotRewindTheMarquee) {
    U8G2 display;
    display.utf8_width_val = 200;
    static constexpr u8g2gl_style at_top = u8g2gl_style().with_valign(U8G2GL_VALIGN_TOP);
    u8g2gl_scroll_label label;
    label.set_coords(0, 0, 60, 16);
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.set_text("A long marquee line that needs scrolling");
    label.set_scroll_px_per_sec(100);
    label.set_initial_delay_ms(0);
    label.render(display);
    uint32_t now = 1000;
    label.tick(now);
    for (int step = 0; step < 3; ++step) {
        now += 10;
        label.tick(now);
    }
    label.render(display);
    const int scrolled_x = display.last_draw_utf8_x;
    label.apply_style(at_top);  // no font in it, so nothing is measured again
    label.render(display);
    EXPECT_EQ(display.last_draw_utf8_x, scrolled_x);
}

// =====================================================================
// long_mode: default, guard, and dots coverage
// =====================================================================

TEST(Label, LongModeDefaultIsClip) {
    u8g2gl_label label;
    EXPECT_EQ(label.get_long_mode(), U8G2GL_LONG_CLIP);
}

TEST(Label, SetLongModeMarksDirty) {
    u8g2gl_scroll_label label;
    label.clear_dirty();
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    EXPECT_TRUE(label.is_dirty());
    EXPECT_EQ(label.get_long_mode(), U8G2GL_LONG_SCROLL);
}

TEST(Label, SetLongModeUnchangedDoesNotMarkDirty) {
    u8g2gl_label label;
    EXPECT_EQ(label.get_long_mode(), U8G2GL_LONG_CLIP);
    label.clear_dirty();
    label.set_long_mode(U8G2GL_LONG_CLIP);  // already clip — no visible change
    EXPECT_FALSE(label.is_dirty());
}

namespace {

// five_px_per_byte
// A stub font whose every byte is 5 px wide, so a longer text measures wider.
int five_px_per_byte(const char* s) {
    return static_cast<int>(std::strlen(s)) * 5;
}

// one_px_per_byte
// A stub font whose every byte is 1 px wide, so a box can hold more glyphs
// than the label's prefix bound.
int one_px_per_byte(const char* s) {
    return static_cast<int>(std::strlen(s));
}

// five_px_per_glyph
// A stub font whose every UTF-8 glyph is 5 px wide, however many bytes it has:
// continuation bytes (10xxxxxx) add nothing.
int five_px_per_glyph(const char* s) {
    int glyphs = 0;
    for (const char* p = s; *p != '\0'; ++p) {
        glyphs += ((static_cast<uint8_t>(*p) & 0xC0) != 0x80) ? 1 : 0;
    }
    return glyphs * 5;
}

// s_width_calls / counting_width
// A five_px_per_byte font that counts how often the label measures.
int s_width_calls = 0;
int counting_width(const char* s) {
    ++s_width_calls;
    return five_px_per_byte(s);
}

}  // namespace

TEST(Label, DotsDrawsTheShortenedTextOnceWhenOverflowing) {
    u8g2gl_label label;
    label.set_coords(0, 0, 50, 16);
    label.set_long_mode(U8G2GL_LONG_DOTS);
    label.set_text("This text is much wider than the widget");

    U8G2 display;
    display.custom_utf8_width = five_px_per_byte;

    label.render(display);

    // The longest whole-glyph prefix whose width with "..." fits 50 px is
    // 7 bytes: 5 * (7 + 3) = 50. It is drawn once, with "..." after it, from
    // the box's left; no full-width draw and no cleared patch.
    EXPECT_EQ(display.draw_utf8_count, 1);
    EXPECT_EQ(display.draw_box_count, 0);
    EXPECT_STREQ(display.last_draw_utf8_buf, "This te...");
    EXPECT_EQ(display.last_draw_utf8_x, 0);
}

// The shortened text is aligned as a text that fits is: centred in the box,
// or ending at its right edge.
TEST(Label, DotsAlignsTheShortenedText) {
    struct align_case {
        u8g2gl_align_t align;
        int expected_x;
    };
    // "This te..." in a 52 px box at x=10: 50 px wide, so 2 px spare.
    const align_case cases[] = {
        {U8G2GL_ALIGN_LEFT, 10},
        {U8G2GL_ALIGN_CENTER, 11},
        {U8G2GL_ALIGN_RIGHT, 12},
    };
    for (const align_case& c : cases) {
        styled<u8g2gl_label> label;
        label.set_coords(10, 0, 52, 16);
        label.set_align(c.align);
        label.set_long_mode(U8G2GL_LONG_DOTS);
        label.set_text("This text is much wider than the widget");

        U8G2 display;
        display.custom_utf8_width = five_px_per_byte;
        label.render(display);
        EXPECT_STREQ(display.last_draw_utf8_buf, "This te...") << "align " << static_cast<int>(c.align);
        EXPECT_EQ(display.last_draw_utf8_x, c.expected_x) << "align " << static_cast<int>(c.align);
    }
}

// The cut never splits a multi-byte glyph: with 5 px glyphs, four of the
// three-byte "€" and "..." fit 35 px, five do not, and the prefix is twelve
// bytes, not a byte or two into the fifth.
TEST(Label, DotsCutsBetweenWholeMultiByteGlyphs) {
    u8g2gl_label label;
    label.set_coords(0, 0, 38, 16);
    label.set_long_mode(U8G2GL_LONG_DOTS);
    label.set_text("\xE2\x82\xAC\xE2\x82\xAC\xE2\x82\xAC\xE2\x82\xAC\xE2\x82\xAC\xE2\x82\xAC\xE2\x82\xAC\xE2\x82\xAC");

    U8G2 display;
    display.custom_utf8_width = five_px_per_glyph;
    label.render(display);
    EXPECT_STREQ(display.last_draw_utf8_buf, "\xE2\x82\xAC\xE2\x82\xAC\xE2\x82\xAC\xE2\x82\xAC...");
}

// The prefix is bounded at U8G2GL_LABEL_DOTS_PREFIX_MAX bytes. A box that
// would hold more of the text draws that many bytes and "...", and aligns the
// shorter result in the box as any shortened text: a 300-byte text of 1 px
// glyphs overflows a right-aligned 200 px box, which would hold 197 bytes and
// "...", and ends 64 + 3 px of text at its right edge.
TEST(Label, DotsBoundsThePrefixAndAlignsWhatItDraws) {
    static_assert(U8G2GL_LABEL_DOTS_PREFIX_MAX == 64, "the expectations below assume a 64-byte bound");
    const std::string text(300, 'a');
    styled<u8g2gl_label> label;
    label.set_coords(0, 0, 200, 16);
    label.set_align(U8G2GL_ALIGN_RIGHT);
    label.set_long_mode(U8G2GL_LONG_DOTS);
    label.set_text(text.c_str());

    U8G2 display;
    display.custom_utf8_width = one_px_per_byte;
    label.render(display);
    EXPECT_EQ(display.draw_utf8_count, 1);
    EXPECT_EQ(display.last_draw_utf8_x, 200 - (64 + 3));

    // The drawn text is the 64-byte prefix and "...": its width says so, and
    // its start (the stub keeps 31 bytes) is the text's.
    EXPECT_EQ(std::string(display.last_draw_utf8_buf), std::string(31, 'a'));
}

// The prefix is measured once per change, not every frame: a second render
// of the same text measures nothing, and a new text is measured again.
TEST(Label, DotsMeasuresOncePerChange) {
    u8g2gl_label label;
    label.set_coords(0, 0, 50, 16);
    label.set_long_mode(U8G2GL_LONG_DOTS);
    label.set_text("This text is much wider than the widget");

    U8G2 display;
    display.custom_utf8_width = counting_width;
    s_width_calls = 0;
    label.render(display);
    EXPECT_GT(s_width_calls, 0);

    const int after_first = s_width_calls;
    label.render(display);
    label.render(display);
    EXPECT_EQ(s_width_calls, after_first);
    EXPECT_STREQ(display.last_draw_utf8_buf, "This te...");

    label.set_text("Another text far wider than the widget");
    label.render(display);
    EXPECT_GT(s_width_calls, after_first);
    EXPECT_STREQ(display.last_draw_utf8_buf, "Another...");
}

TEST(Label, DotsDoesNotDrawEllipsisWhenTextFits) {
    u8g2gl_label label;
    label.set_coords(0, 0, 100, 16);
    label.set_long_mode(U8G2GL_LONG_DOTS);
    label.set_text("Fits fine");

    U8G2 display;
    display.utf8_width_val = 40; // fits within w=100

    label.render(display);

    EXPECT_EQ(display.draw_utf8_count, 1);
    EXPECT_STREQ(display.last_draw_utf8_text, "Fits fine");
}

// =====================================================================
// long_mode="scroll" — the absorbed u8g2gl_scrolling_label suite, moved
// unchanged. Every assertion below is byte-for-byte the same expectation the
// deleted test_scrolling_label.cpp made; only the widget type and the
// long_mode="scroll" setup line differ.
// =====================================================================

TEST(LabelScroll, DefaultsBeforeUse) {
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);

    EXPECT_EQ(label.get_text(), nullptr);
    EXPECT_EQ(label.tick(0), U8G2GL_IDLE);
    EXPECT_FALSE(label.is_scroll_finished());
}

TEST(LabelScroll, SetTextInvalidatesLayoutAndMarksDirty) {
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    const char* literal = "Platform 2 — 07:42 Departure to London Waterloo";

    label.set_text(literal);
    EXPECT_EQ(label.get_text(), literal);
    EXPECT_TRUE(label.is_dirty());

    label.clear_dirty();
    label.set_text(nullptr);
    EXPECT_EQ(label.get_text(), nullptr);
    EXPECT_TRUE(label.is_dirty());
}

TEST(LabelScroll, TickReturnsDeadlineNotIdle) {
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.set_coords(0, 0, 60, 16);
    label.set_text("Calling at all stations");

    // Before render(), needs_layout_ is true: requests immediate frame (returns 1)
    EXPECT_EQ(label.tick(0), 1u);

    // After layout measurement in render(), tick returns initial delay deadline
    U8G2 display;
    display.utf8_width_val = 120; // text wider than widget width (60)
    label.render(display);

    uint32_t deadline = label.tick(100);
    EXPECT_NE(deadline, U8G2GL_IDLE);
    EXPECT_GT(deadline, 0u);
}

TEST(LabelScroll, InitialDelayBeforeScroll) {
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.set_coords(0, 0, 50, 16);
    label.set_text("Delayed train notice");

    U8G2 display;
    display.utf8_width_val = 150; // Requires scrolling
    label.render(display);

    // First tick at t=1000 establishes initial pause of 3000ms
    uint32_t d1 = label.tick(1000);
    EXPECT_EQ(d1, 3000u);

    // Subsequent tick during delay (t=2000) returns remaining 2000ms
    uint32_t d2 = label.tick(2000);
    EXPECT_EQ(d2, 2000u);

    // Verify offset has not moved yet
    label.render(display);
    EXPECT_EQ(display.last_draw_utf8_x, 0);

    // Once initial delay elapses (t=4001 > 4000), scrolling begins
    uint32_t d3 = label.tick(4001);
    // The step was due at t=4000 and ran at 4001, one ms late. The next step is
    // due one 40 ms interval after the DUE time (4040), so 39 ms remain — the
    // old "40" restarted the interval from when the step ran.
    EXPECT_EQ(d3, 39u);

    // Verify pixel offset has incremented to 1 (drawn at x - scroll_x = 0 - 1 = -1)
    label.render(display);
    // x_ - scroll_x_ = -1 reaches U8G2 through u8g2gl_coord_pos(), which wraps
    // it explicitly (WO4c ruling); the retyped stub records what hardware
    // receives, so -1 is observed as 65535.
    EXPECT_EQ(display.last_draw_utf8_x, static_cast<int>(u8g2gl_coord_pos(-1)));
    EXPECT_EQ(display.last_draw_utf8_x, 65535);
}

TEST(LabelScroll, ResetScroll) {
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.set_coords(0, 0, 50, 16);
    label.set_text("Reset test text");

    U8G2 display;
    display.utf8_width_val = 100;
    label.render(display);

    // Advance past initial delay
    label.tick(0);
    label.tick(3001);

    label.render(display);
    // x_ - scroll_x_ = -1 reaches U8G2 through u8g2gl_coord_pos(), which wraps
    // it explicitly (WO4c ruling); the retyped stub records what hardware
    // receives, so -1 is observed as 65535.
    EXPECT_EQ(display.last_draw_utf8_x, static_cast<int>(u8g2gl_coord_pos(-1)));
    EXPECT_EQ(display.last_draw_utf8_x, 65535);

    // Reset rewinds offset back to 0
    label.reset_scroll();
    EXPECT_TRUE(label.is_dirty());
    EXPECT_FALSE(label.is_scroll_finished());

    label.render(display);
    EXPECT_EQ(display.last_draw_utf8_x, 0);
}

TEST(LabelScroll, ConfigurableScrollSpeed) {
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.set_coords(0, 0, 40, 16);
    label.set_text("High speed text");

    // Configure 50 px/sec (20ms interval) and 500ms initial delay
    label.set_scroll_px_per_sec(50);
    label.set_initial_delay_ms(500);
    label.set_static_dwell_ms(2000);

    EXPECT_EQ(label.get_scroll_px_per_sec(), 50);
    EXPECT_EQ(label.get_initial_delay_ms(), 500);
    EXPECT_EQ(label.get_static_dwell_ms(), 2000);

    U8G2 display;
    display.utf8_width_val = 100;
    label.render(display);

    // First tick at t=0 returns initial delay of 500ms
    EXPECT_EQ(label.tick(0), 500u);

    // The step was due at t=500 and ran at 501. The next is due at 500 + 20 (the
    // 1000 / 50 interval, from the DUE time), so 19 ms remain from 501. The old
    // value, 20, restarted the interval from when the step ran.
    EXPECT_EQ(label.tick(501), 19u);
}

// WO2b: long_mode="scroll" must reverse at each end rather than wrap
// continuously — the design spec's semantics table always specified this;
// WO2 had wired the absorbed u8g2gl_scrolling_label's continuous wrap onto
// this value by mistake (that mechanic is scroll_circular's, and stays
// there — see LabelScrollCircular below). This test replaces WO2's
// WrapAroundSignalsFinished, which asserted exactly the wrapping behaviour
// this work order corrects.
TEST(LabelScroll, ReversesAtFarEdgeAndReturnsToOrigin) {
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.set_coords(10, 5, 50, 16);
    label.set_text("Short text");

    U8G2 display;
    display.utf8_width_val = 60; // message_width = 60; scroll_max = 60 - 50 = 10
    label.render(display);

    // Initial tick establishes the initial-delay pause.
    label.tick(0);

    // Step well past the point where the far edge (scroll_max = 10 px) is
    // reached; each interval advances the offset by exactly 1 px.
    uint32_t t = 3001;
    for (int i = 0; i < 15; ++i) {
        label.tick(t);
        t += 41;
    }

    // Far edge reached and clamped: draw_x = x_ - scroll_max = 10 - 10 = 0,
    // putting the text's right edge (0 + message_width 60 = 60) exactly on
    // the widget's right bound (x_ + w_ = 10 + 50 = 60).
    label.render(display);
    EXPECT_EQ(display.last_draw_utf8_x, 0);

    // Reversing is endless — see set_long_mode() — so it must never latch,
    // unlike WO2's old wrap-based implementation.
    EXPECT_FALSE(label.is_scroll_finished());

    // Dwell at the far end for static_dwell_ms (default 5000ms), then the
    // offset must begin DECREASING again. This is the assertion that fails
    // against WO2's continuous-wrap implementation and is the whole point of
    // this work order.
    t += 5001; // clear the far-end dwell
    label.tick(t);
    t += 41;
    label.tick(t);
    label.render(display);
    EXPECT_GT(display.last_draw_utf8_x, 0); // moved back off the far edge
    EXPECT_LT(display.last_draw_utf8_x, 10);

    // Keep stepping until the marquee returns fully to the origin.
    for (int i = 0; i < 15; ++i) {
        t += 41;
        label.tick(t);
    }
    label.render(display);
    EXPECT_EQ(display.last_draw_utf8_x, 10); // back at x_ - scroll_x(0) = 10
    EXPECT_FALSE(label.is_scroll_finished()); // still never latches
}

// WO2b: dwell at both ends uses static_dwell_ms — no second timing property.
TEST(LabelScroll, DwellsAtFarEndForStaticDwellMs) {
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.set_coords(10, 5, 50, 16);
    label.set_text("Short text");
    label.set_static_dwell_ms(2000);

    U8G2 display;
    display.utf8_width_val = 60; // scroll_max = 10
    label.render(display);

    label.tick(0);
    uint32_t t = 3001;
    uint32_t deadline = 0;
    // Exactly scroll_max (10) movement ticks are needed to walk scroll_x_
    // from 0 to the far edge; the 10th is the one that clamps and dwells.
    for (int i = 0; i < 10; ++i) {
        deadline = label.tick(t);
        t += 41;
    }
    // The tick that reached the far edge must report the configured dwell,
    // not the usual per-pixel scroll interval.
    EXPECT_EQ(deadline, 2000u);

    // Position must hold steady while still inside the dwell window.
    label.render(display);
    int16_t x_during_dwell = display.last_draw_utf8_x;
    label.tick(t); // still short of the 2000ms dwell
    label.render(display);
    EXPECT_EQ(display.last_draw_utf8_x, x_during_dwell);
}

// WO2b: scroll and scroll_circular must remain observably different so they
// can never be silently collapsed back into one behaviour again. scroll's
// offset is bounded to [0, scroll_max] by reversing; scroll_circular's wrap
// drives it negative once the text has fully exited.
TEST(Label, ScrollAndScrollCircularAreObservablyDifferent) {
    U8G2 display;
    display.utf8_width_val = 60; // message_width = 60

    u8g2gl_scroll_label scroll_label;
    scroll_label.set_long_mode(U8G2GL_LONG_SCROLL);
    scroll_label.set_coords(10, 5, 50, 16);
    scroll_label.set_text("Short text");
    scroll_label.render(display);

    u8g2gl_scroll_label circular_label;
    circular_label.set_long_mode(U8G2GL_LONG_SCROLL_CIRCULAR);
    circular_label.set_coords(10, 5, 50, 16);
    circular_label.set_text("Short text");
    circular_label.render(display);

    scroll_label.tick(0);
    circular_label.tick(0);

    uint32_t t = 3001;
    for (int i = 0; i < 100; ++i) {
        scroll_label.tick(t);
        circular_label.tick(t);
        t += 41;
    }

    scroll_label.render(display);
    int16_t scroll_x = display.last_draw_utf8_x;
    circular_label.render(display);
    int16_t circular_x = display.last_draw_utf8_x;

    // scroll never advances past the origin (draw_x <= x_ = 10): it bounces
    // between 0 and the far edge and back.
    EXPECT_LE(scroll_x, 10);
    // scroll_circular, having wrapped at least once by now, draws with
    // draw_x = x_ - scroll_x_ where scroll_x_ went negative (-w_ = -50),
    // producing an offset scroll can never reach.
    EXPECT_GT(circular_x, 10);

    EXPECT_FALSE(scroll_label.is_scroll_finished());
    EXPECT_FALSE(circular_label.is_scroll_finished());
}

// WO2b line-item: text shorter than the widget does not scroll in either
// mode — the marquee state machine's Step 4 (no-scroll dwell path) governs
// both, and neither should move scroll_x_ off the origin.
TEST(Label, ShortTextDoesNotScrollInEitherMode) {
    U8G2 display;
    display.utf8_width_val = 20; // fits well within w=50

    for (u8g2gl_scroll_mode_t mode : {U8G2GL_LONG_SCROLL, U8G2GL_LONG_SCROLL_CIRCULAR}) {
        u8g2gl_scroll_label label;
        label.set_long_mode(mode);
        label.set_coords(10, 5, 50, 16);
        label.set_text("Fits");
        label.render(display);

        // Establish the initial-delay deadline (default 3000ms), then jump
        // straight past the static dwell deadline that follows it (default
        // 5000ms more) — this is the no-scroll path (Step 4), which never
        // touches scroll_x_. The dwell repeats (one SCROLL_CYCLE each), so the
        // tick reports the next dwell's end rather than going idle.
        label.tick(0);
        EXPECT_EQ(label.tick(8001), 4999u);

        label.render(display);
        // No marquee offset applied: render_scroll's static-fit centering
        // path draws at the centered x, not x_ - scroll_x_, but scroll_x_
        // itself must never have moved off 0 regardless.
        EXPECT_TRUE(label.is_scroll_finished()); // static-fit dwell elapsed
    }
}

TEST(LabelScroll, StaticTextDwell) {
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.set_coords(0, 0, 80, 16);
    label.set_text("Fits fine");

    U8G2 display;
    display.utf8_width_val = 40; // Less than w=80, no scrolling needed
    label.render(display);

    // First tick at t=1000 returns initial delay of 3000ms
    EXPECT_EQ(label.tick(1000), 3000u);
    EXPECT_FALSE(label.is_scroll_finished());

    // Tick at t=4000: last_scroll_ms is 4000, dwell_deadline is 4000 + 5000 = 9000
    // Remaining dwell = 9000 - 4000 = 5000
    EXPECT_EQ(label.tick(4000), 5000u);
    EXPECT_FALSE(label.is_scroll_finished());

    // Tick at t=9000: the first dwell is finished, and latches. The next
    // dwell runs from its end (each completed dwell is a SCROLL_CYCLE), so the
    // tick reports 5000 ms to the next one instead of going idle.
    EXPECT_EQ(label.tick(9000), 5000u);
    EXPECT_TRUE(label.is_scroll_finished());

    // A tick within the second dwell reports what is left of it, and the
    // finished state stays latched.
    EXPECT_EQ(label.tick(9500), 4500u);
    EXPECT_TRUE(label.is_scroll_finished());
}

// Replaces RenderSetsClipWindow (WO4b, F6). That test asserted the marquee set a
// clip of its own bounds and reset to the full display — the behaviour that let
// a scrolling label escape its container. The framework clip (§11.3) now bounds
// it, so render() must set and reset nothing.
TEST(LabelScroll, RenderSetsNoClipWindow) {
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.set_coords(10, 20, 60, 16);
    label.set_text("Clipped marquee text");

    U8G2 display;
    display.utf8_width_val = 120; // Overflows: the marquee path

    label.render(display);

    EXPECT_EQ(display.draw_utf8_count, 1);  // it did take the marquee path
    EXPECT_EQ(display.set_clip_window_count, 0);
    EXPECT_EQ(display.max_clip_window_count, 0);
}

// Snapshots the clip state immediately after the label has drawn, while still
// inside u8g2gl_render_object(), so the test sees what the label left in force.
class clip_probe_label : public u8g2gl_scroll_label {
public:
    int set_clip_count_after_draw = -1;
    int max_clip_count_after_draw = -1;
    int clip_x1_after_draw = -1;

    void render(U8G2& display) override {
        u8g2gl_scroll_label::render(display);
        set_clip_count_after_draw = display.set_clip_window_count;
        max_clip_count_after_draw = display.max_clip_window_count;
        clip_x1_after_draw = display.last_clip_x1;
    }
};

TEST(LabelScroll, InsideNarrowerContainerNeverWidensClip) {
    // A 40-px container holding a 100-px scrolling label: before WO4b the label
    // replaced the container's clip with its own 100-px bounds.
    u8g2gl_obj container;
    container.set_coords(0, 0, 40, 16);
    clip_probe_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.set_coords(0, 0, 100, 16);
    label.set_text("A marquee wider than its container");

    u8g2gl_obj* const objs[] = { &container, &label };
    const uint8_t parents[] = { U8G2GL_NO_PARENT, 0 };

    U8G2 display;
    display.utf8_width_val = 200; // Overflows the label: the marquee path

    u8g2gl_render_object(display, objs, parents, 1);

    // The only clip ever set is the wrapper's, bounded by the container
    // (x1 = 40, exclusive), and the label neither replaced nor reset it.
    EXPECT_EQ(display.draw_utf8_count, 1);
    EXPECT_EQ(label.set_clip_count_after_draw, 1);
    EXPECT_EQ(label.max_clip_count_after_draw, 0);
    EXPECT_EQ(label.clip_x1_after_draw, 40);
    EXPECT_EQ(display.set_clip_window_count, 1);
    EXPECT_EQ(display.max_clip_window_count, 1);  // the wrapper's reset only
}

TEST(LabelScroll, RenderAnimationUpdateClipsToOwnBounds) {
    // Outside the render wrapper no framework clip exists, so the blocked-loop
    // redraw bounds itself — through u8g2gl_apply_clip(), not its own arithmetic.
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.set_coords(10, 20, 60, 16);
    label.set_text("Blocked loop scrolling");

    U8G2 display;
    display.utf8_width_val = 120;
    label.render(display);
    label.tick(0);

    label.render_animation_update(display, 3001);  // past the initial delay

    EXPECT_EQ(display.set_clip_window_count, 1);
    EXPECT_EQ(display.last_clip_x0, 10);
    EXPECT_EQ(display.last_clip_y0, 20);
    EXPECT_EQ(display.last_clip_x1, 70);  // exclusive: 10 + 60
    EXPECT_EQ(display.last_clip_y1, 36);  // exclusive: 20 + 16
    EXPECT_EQ(display.max_clip_window_count, 1);
}

TEST(LabelScroll, RenderAnimationUpdate) {
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.set_coords(0, 0, 50, 16);
    label.set_text("Blocked loop scrolling");

    U8G2 display;
    display.utf8_width_val = 100;
    label.render(display);

    // Initial delay tick
    label.tick(0);

    display.update_display_area_count = 0;
    display.draw_box_count = 0;

    // During delay (t=1000), no coordinate change -> no partial update
    label.render_animation_update(display, 1000);
    EXPECT_EQ(display.update_display_area_count, 0);

    // After delay (t=3001), scroll_x advances -> partial refresh triggered
    label.render_animation_update(display, 3001);
    EXPECT_GT(display.update_display_area_count, 0);
    EXPECT_GT(display.draw_box_count, 0);
}

TEST(LabelScroll, RenderAnimationUpdateNoOpOutsideScrollModes) {
    u8g2gl_label label;  // long_mode defaults to clip
    label.set_coords(0, 0, 50, 16);
    label.set_text("Not scrolling");

    U8G2 display;
    label.render(display);
    display.update_display_area_count = 0;

    label.render_animation_update(display, 3001);
    EXPECT_EQ(display.update_display_area_count, 0);
}

TEST(LabelScroll, InheritsFromObj) {
    styled<u8g2gl_scroll_label> label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.set_coords(5, 10, 40, 12);
    label.set_font(s_mock_font);
    label.set_text("Polymorphic label");

    u8g2gl_obj* obj = &label;
    EXPECT_EQ(obj->get_x(), 5);
    EXPECT_EQ(obj->get_y(), 10);
    EXPECT_EQ(obj->get_width(), 40);
    EXPECT_EQ(obj->get_height(), 12);

    U8G2 display;
    display.utf8_width_val = 30; // Fits statically
    obj->render(display);

    EXPECT_EQ(display.draw_utf8_count, 1);
    EXPECT_EQ(display.last_font, s_mock_font);
}

// =====================================================================
// long_mode="scroll_circular" — same marquee mechanics, distinguished only
// by never latching is_scroll_finished(). See u8g2gl_label.h's
// set_long_mode() doc for why no separate reversing/bounce timing was
// implemented, and WO2's Completion Report for the full reasoning.
// =====================================================================

TEST(LabelScrollCircular, WrapsWithoutSignalingFinished) {
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL_CIRCULAR);
    label.set_coords(10, 5, 50, 16);
    label.set_text("Short text");

    U8G2 display;
    display.utf8_width_val = 60; // message_width = 60
    label.render(display);

    label.tick(0);

    // Step well past the point where long_mode="scroll" would have wrapped
    // and latched finished (see LabelScroll.WrapAroundSignalsFinished).
    uint32_t t = 3001;
    for (int i = 0; i < 200; ++i) {
        label.tick(t);
        t += 41;
    }

    // The marquee still wraps (pixel offset resets), but scroll_circular never
    // reports a finished cycle — there is no external controller to signal.
    EXPECT_FALSE(label.is_scroll_finished());
}

TEST(LabelScrollCircular, StillMarquees) {
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL_CIRCULAR);
    label.set_coords(0, 0, 50, 16);
    label.set_text("Circular marquee text");

    U8G2 display;
    display.utf8_width_val = 120;
    label.render(display);

    label.tick(0);
    label.tick(3001);

    label.render(display);
    // x_ - scroll_x_ = -1 reaches U8G2 through u8g2gl_coord_pos(), which wraps
    // it explicitly (WO4c ruling); the retyped stub records what hardware
    // receives, so -1 is observed as 65535.
    EXPECT_EQ(display.last_draw_utf8_x, static_cast<int>(u8g2gl_coord_pos(-1)));
    EXPECT_EQ(display.last_draw_utf8_x, 65535);
}

// WO4c ruling: a text origin left of the display reaches U8G2 wrapped,
// explicitly, through u8g2gl_coord_pos(), and U8G2's glyph renderer draws the
// visible part. Clamping would freeze a marquee and skipping would blank it.
TEST(LabelScroll, TextLeftOfOriginReachesU8g2Wrapped) {
    u8g2gl_label label;
    label.set_coords(-5, 4, 20, 10);   // clip mode, partly off the left edge
    label.set_text("Hi");

    U8G2 display;
    label.render(display);

    ASSERT_EQ(display.draw_utf8_count, 1);
    EXPECT_EQ(display.last_draw_utf8_x, 65531);   // -5 modulo 2^16
    EXPECT_EQ(display.last_draw_utf8_y, 9);       // 4 + (10 - 0) / 2, centred
}

// =====================================================================
// Bound text (PR-04 WO10b). Before WO10b every render path read only the
// literal set_text() text, so a bound label drew nothing: these tests assert
// the text actually drawn, never merely that a frame was scheduled.
// =====================================================================

namespace {

// drawn_texts
// Every drawUTF8 text the stub logged, in call order.
std::vector<std::string> drawn_texts(const U8G2& display) {
    std::vector<std::string> texts;
    for (int i = 0; i < display.call_log_count && i < U8G2::kCallLogCapacity; ++i) {
        if (std::strcmp(display.call_log[i].op, "drawUTF8") == 0) {
            texts.emplace_back(display.call_log[i].text);
        }
    }
    return texts;
}

// width_by_length
// A stub font whose every byte is 5 px wide, so a longer text measures wider.
int width_by_length(const char* s) {
    return static_cast<int>(std::strlen(s)) * 5;
}

}  // namespace

// The Chief Architect's acceptance test (1): bind, set a value, render, and the
// text drawn IS that value.
TEST(LabelBoundText, StringSubjectValueIsTheTextDrawn) {
    u8g2gl_subject_string_n<16> station;
    u8g2gl_label label;
    label.set_coords(0, 0, 100, 10);
    ASSERT_TRUE(label.bind_text(&station));
    station.set("Euston");

    U8G2 display;
    label.render(display);

    EXPECT_EQ(drawn_texts(display), std::vector<std::string>{"Euston"});
}

TEST(LabelBoundText, ChangingTheSubjectChangesTheTextDrawn) {
    u8g2gl_subject_string_n<16> station;
    station.set("Euston");
    u8g2gl_label label;
    label.set_coords(0, 0, 100, 10);
    ASSERT_TRUE(label.bind_text(&station));

    U8G2 first;
    label.render(first);
    EXPECT_EQ(drawn_texts(first), std::vector<std::string>{"Euston"});

    label.clear_dirty();
    station.set("Crewe");
    EXPECT_TRUE(label.is_dirty());
    U8G2 second;
    label.render(second);
    EXPECT_EQ(drawn_texts(second), std::vector<std::string>{"Crewe"});
}

TEST(LabelBoundText, IntSubjectIsFormattedThroughItsFormat) {
    u8g2gl_subject_int temperature(21);
    u8g2gl_label label;
    label.set_coords(0, 0, 100, 10);
    ASSERT_TRUE(label.bind_text(&temperature, "%d°C"));

    U8G2 display;
    label.render(display);
    EXPECT_EQ(drawn_texts(display), std::vector<std::string>{"21°C"});

    temperature.set(-4);
    U8G2 colder;
    label.render(colder);
    EXPECT_EQ(drawn_texts(colder), std::vector<std::string>{"-4°C"});
}

TEST(LabelBoundText, IntSubjectWithNoFormatDrawsItsDecimalValue) {
    u8g2gl_subject_int count(-2147483647 - 1);
    u8g2gl_label label;
    label.set_coords(0, 0, 100, 10);
    ASSERT_TRUE(label.bind_text(&count));

    U8G2 display;
    label.render(display);
    EXPECT_EQ(drawn_texts(display), std::vector<std::string>{"-2147483648"});
}

// A null format decided at run time still means "%d", and rebinding changes how
// the value is formatted, in both directions, without a second registration.
TEST(LabelBoundText, RebindingSwapsTheFormatterAndANullFormatIsDecimal) {
    u8g2gl_subject_int_n<1> value(-8);
    u8g2gl_subject_string_n<8, 1> name;
    name.set("eight");
    u8g2gl_label label;
    label.set_coords(0, 0, 100, 10);
    const auto drawn = [&label] {
        U8G2 display;
        label.render(display);
        return drawn_texts(display);
    };

    const char* no_format = nullptr;
    ASSERT_TRUE(label.bind_text(&value, no_format));
    EXPECT_EQ(drawn(), std::vector<std::string>{"-8"});
    // One observer slot each: a rebind that left its old registration behind
    // would have no room for the new one.
    ASSERT_TRUE(label.bind_text(&value, "%03d!"));
    EXPECT_EQ(drawn(), std::vector<std::string>{"-08!"});
    ASSERT_TRUE(label.bind_text(&name));
    EXPECT_EQ(drawn(), std::vector<std::string>{"eight"});
    ASSERT_TRUE(label.bind_text(&value));
    EXPECT_EQ(drawn(), std::vector<std::string>{"-8"});
}

TEST(LabelBoundText, FormattedTextLongerThanTheBufferIsTruncatedNotOverflowed) {
    u8g2gl_subject_int count(7);
    u8g2gl_label label;
    label.set_coords(0, 0, 100, 10);
    // 1 + 40 characters: longer than U8G2GL_BOUND_TEXT_BUFFER_SIZE.
    ASSERT_TRUE(label.bind_text(&count, "%d and a unit suffix far too long to fit"));

    U8G2 display;
    // The stub copies only 31 bytes into the call log, so measure the pointer
    // U8G2 was handed, while render() is still on the stack: the width callback
    // runs inside render() (clip measures the live text).
    static size_t s_seen_length = 0;
    display.custom_utf8_width = [](const char* s) -> int {
        s_seen_length = std::strlen(s);
        return 0;
    };
    label.render(display);
    EXPECT_EQ(s_seen_length, static_cast<size_t>(U8G2GL_BOUND_TEXT_BUFFER_SIZE - 1));
    EXPECT_EQ(drawn_texts(display).size(), 1u);
}

TEST(LabelBoundText, BindingWinsOverALiteralSetBeforeIt) {
    u8g2gl_subject_string_n<16> station;
    station.set("Euston");
    u8g2gl_label label;
    label.set_coords(0, 0, 100, 10);
    label.set_text("Literal");
    ASSERT_TRUE(label.bind_text(&station));

    U8G2 display;
    label.render(display);
    EXPECT_EQ(drawn_texts(display), std::vector<std::string>{"Euston"});
}

TEST(LabelBoundText, BindingWinsOverALiteralSetAfterIt) {
    u8g2gl_subject_string_n<16> station;
    station.set("Euston");
    u8g2gl_label label;
    label.set_coords(0, 0, 100, 10);
    ASSERT_TRUE(label.bind_text(&station));
    label.set_text("Literal");

    U8G2 display;
    label.render(display);
    EXPECT_EQ(drawn_texts(display), std::vector<std::string>{"Euston"});
    // get_text() still reports the literal it was given.
    EXPECT_STREQ(label.get_text(), "Literal");
}

TEST(LabelBoundText, DotsOnALongBoundStringTruncatesAndReMeasuresOnChange) {
    u8g2gl_subject_string_n<32> message;
    message.set("A message far wider than this label");   // 35 chars -> 175 px
    u8g2gl_label label;
    label.set_coords(0, 0, 60, 10);
    label.set_long_mode(U8G2GL_LONG_DOTS);
    ASSERT_TRUE(label.bind_text(&message));

    U8G2 display;
    display.custom_utf8_width = width_by_length;
    label.render(display);
    // The longest prefix that fits 60 px with "...": 5 * (9 + 3) = 60.
    EXPECT_EQ(drawn_texts(display), std::vector<std::string>{"A message..."});
    EXPECT_EQ(display.last_draw_utf8_x, 0);

    // The subject now fits. The cached width must be re-measured, or the stale
    // overflow would still draw an ellipsis over text that fits.
    message.set("Fits");
    U8G2 after;
    after.custom_utf8_width = width_by_length;
    label.render(after);
    EXPECT_EQ(drawn_texts(after), std::vector<std::string>{"Fits"});
}

TEST(LabelBoundText, ScrollModeMarqueesABoundTextWithNoLiteral) {
    u8g2gl_subject_string_n<32> message;
    message.set("A message far wider than this label");
    u8g2gl_scroll_label label;
    label.set_coords(0, 0, 60, 10);
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    ASSERT_TRUE(label.bind_text(&message));

    // tick() reads the same text render() does, so a bound label with no
    // literal still asks for frames rather than idling.
    EXPECT_NE(label.tick(0), U8G2GL_IDLE);

    U8G2 display;
    display.custom_utf8_width = width_by_length;
    label.render(display);
    ASSERT_EQ(drawn_texts(display).size(), 1u);
    EXPECT_EQ(drawn_texts(display)[0], "A message far wider than this l");
    EXPECT_NE(label.tick(1), U8G2GL_IDLE);
}

TEST(LabelBoundText, LiteralStillDrawsWhenNothingIsBound) {
    u8g2gl_label label;
    label.set_coords(0, 0, 100, 10);
    label.set_text("Literal");

    U8G2 display;
    label.render(display);
    EXPECT_EQ(drawn_texts(display), std::vector<std::string>{"Literal"});
}

// =====================================================================
// Memory footprint
// =====================================================================

TEST(Label, SizeOf) {
    std::cout << "\n================ u8g2gl_label SIZEOF REPORT ================" << std::endl;
    std::cout << "sizeof(u8g2gl_obj):   " << sizeof(u8g2gl_obj) << " bytes" << std::endl;
    std::cout << "sizeof(u8g2gl_label): " << sizeof(u8g2gl_label) << " bytes" << std::endl;
    std::cout << "============================================================\n" << std::endl;

    RecordProperty("sizeof_u8g2gl_label", std::to_string(sizeof(u8g2gl_label)));

    // u8g2gl_label absorbed u8g2gl_scrolling_label's members (PR-3R WO2,
    // [D-19]); every label now carries marquee state whether it scrolls or
    // not. Measured at 80 bytes on this 64-bit host (sizeof(u8g2gl_obj) here
    // is 48 bytes) — up from the pre-WO2 label's 56 bytes, a +24 byte cost.
    // [D-19] estimated roughly +16 bytes from the gap between the old label
    // (56 B) and the old scrolling_label (72 B); the measured figure is
    // larger because the merged class also carries the `overflow_` flag and
    // the `long_mode_` selector that scrolling_label never needed, on top of
    // the moved marquee state. Per §1.3, this ceiling is the measured number,
    // not the estimate — see WO2's Completion Report.
    //
    // 88 since focus (§10, §12): u8g2gl_obj gained its base-style pointer, 8
    // bytes here (its own-property mask fills existing padding), and every
    // element inherits it.
    EXPECT_LE(sizeof(u8g2gl_label), 88u);
}

// =====================================================================
// Scroll timing - due-time scheduling
//
// Every test here drives the label with a simulated clock; none reads real
// time, so a failure is a property of the scheduling and not of the machine.
// =====================================================================

namespace {

// Screen harness for the ui_handler-level tests: one label, one scripted
// clock, so the test sees exactly the frames a real loop would send.
u8g2gl_label* s_timing_label = nullptr;
uint32_t s_timing_now = 0;

uint32_t timing_clock() { return s_timing_now; }
uint32_t timing_tick(uint32_t now_ms) { return s_timing_label->tick(now_ms); }
void timing_render(U8G2& display) { s_timing_label->render(display); }

// Builds a scrolling label that needs the marquee: 200 px of text in a 60 px
// widget, so scroll_max is 140 and the bounce never turns inside a 20 s run.
void configure_marquee(u8g2gl_scroll_label& label, u8g2gl_scroll_mode_t mode,
                       uint8_t px_per_sec, uint16_t initial_delay_ms) {
    label.set_long_mode(mode);
    label.set_coords(0, 0, 60, 16);
    label.set_text("A long marquee line that needs scrolling");
    label.set_scroll_px_per_sec(px_per_sec);
    label.set_initial_delay_ms(initial_delay_ms);
}

}  // namespace

// Redundant sends during the initial delay. An uncapped loop on hardware once
// saw 33 full-frame sends with no buffer change inside the initial-delay window.
// An uncapped loop calls ui_handler() every millisecond; inside the delay the
// only frames that may be sent are the first paint, so any more is the defect.
TEST(LabelScrollTiming, NoRedundantFramesInsideInitialDelay) {
    u8g2gl_scroll_label label;
    configure_marquee(label, U8G2GL_LONG_SCROLL, 40, 1000);

    u8g2gl_obj* objs[] = { &label };
    uint8_t parents[] = { 0xFF };
    u8g2gl_screen_desc screen_desc{};
    u8g2gl_screen screen{screen_desc};
    screen_desc.objs = objs;
    screen_desc.parents = parents;
    screen_desc.obj_count = 1;
    screen_desc.tick_fn = timing_tick;
    screen_desc.render_fn = timing_render;

    s_timing_label = &label;
    s_timing_now = 0;
    u8g2gl_set_tick_cb(timing_clock);
    u8g2gl_set_active_screen(&screen);

    U8G2 display;
    display.utf8_width_val = 200;

    // Millisecond 0 is the first paint; every later millisecond up to the end of
    // the delay is an uncapped-loop wake with nothing new to show.
    for (s_timing_now = 0; s_timing_now < 1000; ++s_timing_now) {
        ui_handler(display);
    }

    // First paint, plus the one repaint the layout measurement is allowed to
    // cause (render() measures, then rewinds the marquee).
    EXPECT_LE(display.send_count, 2);

    u8g2gl_set_active_screen(nullptr);
    u8g2gl_set_tick_cb(nullptr);
}

namespace {

// A label that scrolls for the whole run: 2000 px of text in a 60 px widget, so
// neither the bounce nor the circular wrap occurs inside a 20 s test.
struct TimingRig {
    u8g2gl_scroll_label label;
    U8G2 display;

    TimingRig(u8g2gl_scroll_mode_t mode, uint8_t px_per_sec, uint16_t initial_delay_ms,
              int16_t text_width = 2000, int16_t widget_w = 60) {
        configure_marquee(label, mode, px_per_sec, initial_delay_ms);
        label.set_coords(0, 0, widget_w, 16);   // before the first render measures
        display.utf8_width_val = text_width;
        label.render(display);   // measures the text and rewinds the marquee
        label.clear_dirty();
    }

    // The marquee offset, read from where render() draws. The stub records the
    // x U8G2 received; the 16-bit wrap in u8g2gl_coord_pos() is undone here.
    int offset() {
        label.render(display);
        return -static_cast<int16_t>(display.last_draw_utf8_x);
    }

    // One tick; true when it moved the marquee (a step marks the label dirty).
    bool tick_stepped(uint32_t now, uint32_t& deadline) {
        label.clear_dirty();
        deadline = label.tick(now);
        return label.is_dirty();
    }
};

// Runs the loop an application would: sleep for the returned deadline, wake
// 0-1 ms late (deterministic jitter), tick. Counts steps and checks the two
// timing promises as it goes. `start` lets a run straddle the uint32_t wrap.
struct RateResult {
    int steps = 0;
    int wakes = 0;
    int zero_returns = 0;
    int wakes_without_step = 0;
};

RateResult run_at_deadlines(TimingRig& rig, uint32_t start, uint32_t first_step_offset_ms,
                            uint32_t run_ms) {
    RateResult r;
    uint32_t deadline = 0;
    uint32_t now = start;
    rig.tick_stepped(now, deadline);            // establishes the initial delay
    if (deadline == 0) r.zero_returns++;
    const uint32_t end = start + first_step_offset_ms + run_ms;
    uint32_t lcg = 12345;
    while (true) {
        lcg = lcg * 1103515245u + 12345u;
        now += deadline + ((lcg >> 16) & 1u);   // 0 or 1 ms of jitter
        if (static_cast<int32_t>(now - end) >= 0) break;
        r.wakes++;
        if (rig.tick_stepped(now, deadline)) r.steps++; else r.wakes_without_step++;
        if (deadline == 0) r.zero_returns++;
    }
    return r;
}

}  // namespace

TEST(LabelScrollTiming, RateIsExactAt40PxPerSecond) {
    for (u8g2gl_scroll_mode_t mode : {U8G2GL_LONG_SCROLL, U8G2GL_LONG_SCROLL_CIRCULAR}) {
        TimingRig rig(mode, 40, 1000);
        RateResult r = run_at_deadlines(rig, 5000, 1000, 20000);
        EXPECT_NEAR(r.steps, 800, 1);
        EXPECT_EQ(r.zero_returns, 0);
        EXPECT_EQ(r.wakes_without_step, 0);   // every wake at a deadline stepped
    }
}

TEST(LabelScrollTiming, RateIsExactAt30PxPerSecond) {
    // 1000 / 30 truncates to 33 ms, which is 30.3 px/s: 606 steps in 20 s.
    for (u8g2gl_scroll_mode_t mode : {U8G2GL_LONG_SCROLL, U8G2GL_LONG_SCROLL_CIRCULAR}) {
        TimingRig rig(mode, 30, 1000);
        RateResult r = run_at_deadlines(rig, 5000, 1000, 20000);
        EXPECT_NEAR(r.steps, 600, 1);
        EXPECT_EQ(r.zero_returns, 0);
        EXPECT_EQ(r.wakes_without_step, 0);
    }
}

TEST(LabelScrollTiming, RateHoldsAcrossTheUint32Wrap) {
    // Start 10 s before UINT32_MAX so the initial delay ends just before the wrap
    // and the 20 s run crosses it.
    TimingRig rig(U8G2GL_LONG_SCROLL_CIRCULAR, 40, 1000);
    RateResult r = run_at_deadlines(rig, UINT32_MAX - 10000u, 1000, 20000);
    EXPECT_NEAR(r.steps, 800, 1);
    EXPECT_EQ(r.zero_returns, 0);
    EXPECT_EQ(r.wakes_without_step, 0);
}

TEST(LabelScrollTiming, StartingAtMillisecondZeroStillScrolls) {
    // A timestamp of 0 is a real time. It used to double as "not started".
    TimingRig rig(U8G2GL_LONG_SCROLL_CIRCULAR, 40, 0);
    uint32_t deadline = 0;
    EXPECT_FALSE(rig.tick_stepped(0, deadline));
    EXPECT_EQ(deadline, 1u);
    EXPECT_TRUE(rig.tick_stepped(1, deadline));
    EXPECT_EQ(deadline, 25u);
}

TEST(LabelScrollTiming, StepIsDueAtTheDeadlineNotAfterIt) {
    TimingRig rig(U8G2GL_LONG_SCROLL_CIRCULAR, 40, 1000);
    uint32_t deadline = 0;
    EXPECT_FALSE(rig.tick_stepped(0, deadline));
    EXPECT_EQ(deadline, 1000u);                 // first step due at t=1000

    // One ms early: nothing happens, and the answer is 1, not 0.
    EXPECT_FALSE(rig.tick_stepped(999, deadline));
    EXPECT_EQ(deadline, 1u);
    EXPECT_EQ(rig.offset(), 0);

    // Exactly due: steps (the old test was strictly greater, so this was a miss).
    EXPECT_TRUE(rig.tick_stepped(1000, deadline));
    EXPECT_EQ(rig.offset(), 1);
    EXPECT_EQ(deadline, 25u);

    // The same edge on a later step.
    EXPECT_FALSE(rig.tick_stepped(1024, deadline));
    EXPECT_EQ(deadline, 1u);
    EXPECT_TRUE(rig.tick_stepped(1025, deadline));
    EXPECT_EQ(rig.offset(), 2);
}

TEST(LabelScrollTiming, LateWakeKeepsTheScheduleAndDoesNotDriftItBack) {
    TimingRig rig(U8G2GL_LONG_SCROLL_CIRCULAR, 40, 1000);
    uint32_t deadline = 0;
    rig.tick_stepped(0, deadline);
    // 10 ms late (less than one 25 ms interval) is not a stall.
    EXPECT_TRUE(rig.tick_stepped(1010, deadline));
    EXPECT_EQ(deadline, 15u);                   // next step still due at 1025
    EXPECT_TRUE(rig.tick_stepped(1025, deadline));
    EXPECT_EQ(deadline, 25u);                   // 1050
}

TEST(LabelScrollTiming, StallTakesOneStepThenResumesWithoutABurst) {
    TimingRig rig(U8G2GL_LONG_SCROLL_CIRCULAR, 40, 1000);
    uint32_t deadline = 0;
    rig.tick_stepped(0, deadline);
    EXPECT_TRUE(rig.tick_stepped(1000, deadline));    // offset 1
    EXPECT_EQ(rig.offset(), 1);

    // The loop is blocked for a second. The next call takes exactly one step...
    EXPECT_TRUE(rig.tick_stepped(2025, deadline));
    EXPECT_EQ(rig.offset(), 2);
    EXPECT_NE(deadline, 0u);
    EXPECT_EQ(deadline, 25u);                   // ...and the schedule restarts from now
    // A second call in the same millisecond finds nothing due.
    EXPECT_FALSE(rig.tick_stepped(2025, deadline));
    EXPECT_EQ(rig.offset(), 2);

    // Then the rate resumes: 40 steps in the next second, one per call.
    int steps = 0;
    for (uint32_t t = 2026; t < 3025; ++t) {
        if (rig.tick_stepped(t, deadline)) steps++;
    }
    EXPECT_EQ(steps, 39);                       // 2050 ... 3025 exclusive
    EXPECT_EQ(rig.offset(), 2 + 39);
}

TEST(LabelScrollTiming, BounceDwellLastsExactlyStaticDwellAndDirectionFlips) {
    // message 60, widget 50: scroll_max = 10.
    TimingRig rig(U8G2GL_LONG_SCROLL, 40, 100, 60, 50);
    rig.label.set_static_dwell_ms(2000);

    uint32_t deadline = 0;
    rig.tick_stepped(0, deadline);              // initial delay: due at 100
    EXPECT_EQ(deadline, 100u);

    // Ten steps reach the far edge (due 100, 125, ... 325); the tenth dwells.
    uint32_t now = 100;
    for (int i = 0; i < 9; ++i) {
        ASSERT_TRUE(rig.tick_stepped(now, deadline));
        now += deadline;
    }
    EXPECT_EQ(now, 325u);
    ASSERT_TRUE(rig.tick_stepped(now, deadline));
    EXPECT_EQ(rig.offset(), 10);
    EXPECT_EQ(deadline, 2000u);                 // the dwell, to the millisecond

    // One ms before the dwell ends: held, and asking for 1 ms.
    EXPECT_FALSE(rig.tick_stepped(now + 1999, deadline));
    EXPECT_EQ(deadline, 1u);
    EXPECT_EQ(rig.offset(), 10);

    // Dwell over: the direction has flipped, so the offset now falls.
    EXPECT_TRUE(rig.tick_stepped(now + 2000, deadline));
    EXPECT_EQ(rig.offset(), 9);
    EXPECT_EQ(deadline, 25u);
}

TEST(LabelScrollTiming, ZeroDwellStillNeverReturnsZero) {
    TimingRig rig(U8G2GL_LONG_SCROLL, 40, 0, 52, 50);   // scroll_max = 2
    rig.label.set_static_dwell_ms(0);

    uint32_t deadline = 0;
    rig.tick_stepped(0, deadline);
    uint32_t now = 1;
    for (int i = 0; i < 40; ++i) {
        rig.tick_stepped(now, deadline);
        ASSERT_NE(deadline, 0u);
        now += deadline;
    }
}

TEST(LabelScrollTiming, RenderAnimationUpdateAndTickCannotBothStepOneDueTime) {
    TimingRig rig(U8G2GL_LONG_SCROLL_CIRCULAR, 40, 1000);
    uint32_t deadline = 0;
    rig.tick_stepped(0, deadline);

    // The blocked-loop path steps once at t=1000...
    rig.label.render_animation_update(rig.display, 1000);
    EXPECT_EQ(rig.offset(), 1);
    // ...and neither it nor ui_handler()'s tick may take the same due time again.
    rig.label.render_animation_update(rig.display, 1000);
    EXPECT_FALSE(rig.tick_stepped(1000, deadline));
    EXPECT_EQ(rig.offset(), 1);
    EXPECT_EQ(deadline, 25u);
}

// --- A resized label re-measures ---

namespace {

// Renders, runs past the initial delay starting from `t0`, renders again, and
// reports whether the marquee has moved off its origin (drawn at x = -1).
bool marquee_moved(u8g2gl_label& label, U8G2& display, uint32_t t0) {
    label.render(display);
    label.tick(t0);
    label.tick(t0 + 3001);
    label.render(display);
    return display.last_draw_utf8_x == 65535;
}

}  // namespace

TEST(LabelResize, NarrowingALabelThatFitStartsItScrolling) {
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.set_coords(0, 0, 60, 16);
    label.set_text("sixty px of text");
    U8G2 display;
    display.utf8_width_val = 60;

    EXPECT_FALSE(marquee_moved(label, display, 0));

    label.set_coords(0, 0, 50, 16);   // the repro
    EXPECT_TRUE(marquee_moved(label, display, 10000));
}

TEST(LabelResize, WideningAScrollingLabelEnoughToFitStopsIt) {
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.set_coords(0, 0, 50, 16);
    label.set_text("sixty px of text");
    U8G2 display;
    display.utf8_width_val = 60;
    EXPECT_TRUE(marquee_moved(label, display, 0));

    label.set_width(60);
    // A stale needs_scroll_ would keep the marquee stepping through every due
    // time below, so the drawn x would drift off its resting position.
    label.render(display);
    const int rest_x = display.last_draw_utf8_x;
    for (uint32_t t : {10000u, 13001u, 20000u, 40000u}) {
        label.tick(t);
        label.render(display);
        EXPECT_EQ(display.last_draw_utf8_x, rest_x) << "at t=" << t;
    }
    EXPECT_LT(rest_x, 32768);   // a non-negative x, not a wrapped scroll offset
}

TEST(LabelResize, APureMoveDoesNotResetTheScroll) {
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.set_coords(0, 0, 50, 16);
    label.set_text("sixty px of text");
    U8G2 display;
    display.utf8_width_val = 60;
    ASSERT_TRUE(marquee_moved(label, display, 0));

    label.set_coords(0, 3, 50, 16);   // y only; size unchanged
    label.render(display);
    EXPECT_EQ(display.last_draw_utf8_x, 65535);   // marquee still advanced
}

TEST(LabelResize, ASizeChangeMarksTheLabelDirty) {
    u8g2gl_label label;
    label.set_coords(0, 0, 50, 16);
    label.clear_dirty();
    label.set_height(20);
    EXPECT_TRUE(label.is_dirty());
}

TEST(LabelResize, ABoundWidthChangeRemeasures) {
    u8g2gl_subject_int width;
    width.set(60);
    u8g2gl_scroll_label label;
    label.set_long_mode(U8G2GL_LONG_SCROLL);
    label.set_coords(0, 0, 60, 16);
    label.set_text("sixty px of text");
    ASSERT_TRUE(label.bind_width(&width));
    U8G2 display;
    display.utf8_width_val = 60;
    EXPECT_FALSE(marquee_moved(label, display, 0));

    width.set(50);
    EXPECT_TRUE(marquee_moved(label, display, 10000));
}
