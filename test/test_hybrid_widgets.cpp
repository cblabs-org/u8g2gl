/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_hybrid_widgets.cpp
 *
 * Purpose: Proves a layout + C++ widget works as design_spec §6.5 promises,
 *          on the generated code the CLI's `hybrid-project` fixture commits:
 *          its class reaches each named element of its <view> through a typed
 *          member of its generated base, never by a lookup ([D-6]); those
 *          members are null in its constructor and set, with every element
 *          configured, when on_view_ready() runs; each of two instances points
 *          at its own objects; a widget nested in another is ready first; and
 *          the class can move, resize and hide an element, with the frame
 *          showing each change. A prop of its own that declares setter= is
 *          called on the class before on_view_ready(), which sees its value.
 *          A prop bound with prop= on <bind> is bound through the generated
 *          base's own bind method, whose observer calls the prop's setter.
 *
 * Description: Builds the fixture's committed generated units with the
 *              widgets' own classes (cli/test/generator/fixtures/hybrid-project/
 *              widgets/) and the runtime compiled against real U8G2, linking
 *              U8G2's C sources and fonts, so a pixel is the one U8G2 itself
 *              sets. Each frame is drawn into a fresh 128x64 full buffer by
 *              the screen's generated render function. ui_init() runs once for
 *              the program; a test that changes the layout puts it back.
 *              The CLI suite fails if regenerating the fixture changes a byte.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include "ui.hpp"
#include "wd_meter.hpp"
#include "wd_pair.hpp"

namespace {

constexpr int kDisplayWidth = 128;
constexpr int kDisplayHeight = 64;

// The object table's indices, as ui_screen_home.cpp emits them.
constexpr uint8_t kLeftCaption = 1;
constexpr uint8_t kLeftPanel = 2;
constexpr uint8_t kLeftValue = 3;
constexpr uint8_t kRightCaption = 5;
constexpr uint8_t kRightPanel = 6;
constexpr uint8_t kRightValue = 7;
constexpr uint8_t kPairTitle = 9;
constexpr uint8_t kPairInner = 10;
constexpr uint8_t kPairInnerCaption = 11;
constexpr uint8_t kPairInnerPanel = 12;
constexpr uint8_t kPairInnerValue = 13;

// A device-pixel rectangle, inclusive of x and y, exclusive of x+w and y+h.
struct rect {
    int x;
    int y;
    int w;
    int h;
};

// A real U8G2 C++ object over a full frame buffer, with no hardware behind it,
// as test_bound_child_clip.cpp builds it. The buffer is U8G2's one static
// u8g2_m_16_8_f() array, shared by every instance, so a frame's pixels must be
// read before the next is drawn.
class real_display {
public:
    real_display() {
        // --- Step 1: The body of u8g2_Setup_ssd1306_128x64_noname_f() ---
        // Copied from u8g2_d_setup.c rather than linked: that file pulls in
        // every display driver.
        u8g2_t* u8g2 = display_.getU8g2();
        uint8_t tile_buf_height = 0;
        u8g2_SetupDisplay(u8g2, u8x8_d_ssd1306_128x64_noname, u8x8_cad_001,
                          u8x8_byte_empty, u8x8_dummy_cb);
        uint8_t* buf = u8g2_m_16_8_f(&tile_buf_height);
        u8g2_SetupBuffer(u8g2, buf, tile_buf_height, u8g2_ll_hvline_vertical_top_lsb, U8G2_R0);

        // --- Step 2: Initialise and clear, as a frame does ---
        u8g2_InitDisplay(u8g2);
        display_.clearBuffer();
    }

    U8G2& display() { return display_; }

    // The SSD1306 full buffer is vertical_top_lsb: a byte per column per
    // 8-row page, bit 0 the top row of the page.
    bool pixel(int x, int y) {
        const uint8_t* buf = display_.getBufferPtr();
        return ((buf[(y / 8) * kDisplayWidth + x] >> (y % 8)) & 1) != 0;
    }

    // Lit pixels inside a rectangle.
    int lit(rect r) {
        int count = 0;
        for (int y = r.y; y < r.y + r.h && y < kDisplayHeight; ++y) {
            for (int x = r.x; x < r.x + r.w && x < kDisplayWidth; ++x) {
                count += pixel(x, y) ? 1 : 0;
            }
        }
        return count;
    }

private:
    U8G2 display_;
};

// ensure_ui_initialised
// Runs the generated ui_init() exactly once for the whole program: it binds
// subjects into a pool sized for one run, so a second call would overfill it.
void ensure_ui_initialised() {
    static bool done = false;
    if (!done) {
        ui_init();
        done = true;
    }
}

// frame
// Draws the screen into a fresh buffer through its generated render function.
void frame(real_display& real) {
    ensure_ui_initialised();
    ui_screen_home.desc->render_fn(real.display());
}

// The left meter's value, caption and panel, in device pixels.
constexpr rect kLeftValueRect = {2, 12, 40, 10};
constexpr rect kRightValueRect = {66, 12, 40, 10};
constexpr rect kLeftCaptionDesigned = {0, 0, 30, 10};  // "Meter": five 6-px glyphs
constexpr rect kLeftCaptionSlid = {30, 0, 30, 10};
constexpr rect kPairTitleRect = {0, 28, 60, 10};
constexpr rect kPairInnerCaptionRect = {0, 38, 30, 10};

}  // namespace

// --- The members: set by init, null in the constructor ---

TEST(HybridWidget, EachInstancePointsAtItsOwnElements) {
    ensure_ui_initialised();
    u8g2gl_obj* const* objs = ui_screen_home.desc->objs;

    EXPECT_EQ(ui_home_left.caption_element(), objs[kLeftCaption]);
    EXPECT_EQ(ui_home_left.panel_element(), objs[kLeftPanel]);
    EXPECT_EQ(ui_home_left.value_element(), objs[kLeftValue]) << "a nested element is a member too";

    EXPECT_EQ(ui_home_right.caption_element(), objs[kRightCaption]);
    EXPECT_EQ(ui_home_right.panel_element(), objs[kRightPanel]);
    EXPECT_EQ(ui_home_right.value_element(), objs[kRightValue]);

    EXPECT_NE(ui_home_left.value_element(), ui_home_right.value_element());
}

TEST(HybridWidget, MembersAreNullInTheConstructorAndSetAndConfiguredWhenTheViewIsReady) {
    ensure_ui_initialised();
    for (const wd_meter* meter : {&ui_home_left, &ui_home_right, ui_home_pair.inner_element()}) {
        ASSERT_NE(meter, nullptr);
        EXPECT_TRUE(meter->members_null_at_construction());
        EXPECT_TRUE(meter->is_ready());
        EXPECT_TRUE(meter->members_set_when_ready()) << "every member set, and `value` carrying its designed text";
    }
}

// --- Its props: a setter prop is called before the view is ready ---

TEST(HybridWidget, ASetterPropIsCalledBeforeOnViewReadyWhichSeesItsValue) {
    ensure_ui_initialised();
    wd_meter* inner = ui_home_pair.inner_element();
    ASSERT_NE(inner, nullptr);

    // Written on the screen, and on the meter inside wd_pair's own <view>.
    EXPECT_EQ(ui_home_right.get_limit(), 50);
    EXPECT_EQ(ui_home_right.limit_when_ready(), 50) << "set_limit() ran before on_view_ready()";
    EXPECT_EQ(inner->get_limit(), 75);
    EXPECT_EQ(inner->limit_when_ready(), 75);

    // Left at its default, which init does not restate.
    EXPECT_EQ(ui_home_left.get_limit(), 100);
    EXPECT_EQ(ui_home_left.limit_when_ready(), 100);
}

// --- A widget nested in another ---

TEST(HybridWidget, ANestedWidgetIsAMemberOfItsOwnClassAndReadyFirst) {
    ensure_ui_initialised();
    u8g2gl_obj* const* objs = ui_screen_home.desc->objs;

    EXPECT_EQ(ui_home_pair.title_element(), objs[kPairTitle]);
    wd_meter* inner = ui_home_pair.inner_element();
    EXPECT_EQ(static_cast<u8g2gl_obj*>(inner), objs[kPairInner]);

    // The meter's own elements are the meter's, not the pair's.
    ASSERT_NE(inner, nullptr);
    EXPECT_EQ(inner->caption_element(), objs[kPairInnerCaption]);
    EXPECT_EQ(inner->panel_element(), objs[kPairInnerPanel]);
    EXPECT_EQ(inner->value_element(), objs[kPairInnerValue]);

    EXPECT_TRUE(ui_home_pair.inner_ready_first());
}

// --- The class drives its layout, and the frame shows it ---

TEST(HybridWidget, WhatTheClassDoesWhenItsViewIsReadyIsInTheFirstFrame) {
    // wd_pair hides its designed title, "Pair" at (0, 28), in on_view_ready().
    real_display real;
    frame(real);
    EXPECT_TRUE(ui_home_pair.title_element()->is_hidden());
    EXPECT_EQ(real.lit(kPairTitleRect), 0);
    EXPECT_GT(real.lit(kPairInnerCaptionRect), 0) << "the meter beneath it is drawn";
}


TEST(HybridWidget, TheClassHidesAnElementOfOneInstanceOnly) {
    real_display before;
    frame(before);
    const int left_value = before.lit(kLeftValueRect);
    ASSERT_GT(left_value, 0) << "the designed value is drawn";
    const int right_value = before.lit(kRightValueRect);
    ASSERT_GT(right_value, 0);

    ui_home_left.show_value(false);
    real_display hidden;
    frame(hidden);
    EXPECT_EQ(hidden.lit(kLeftValueRect), 0);
    EXPECT_EQ(hidden.lit(kRightValueRect), right_value) << "the other instance is untouched";
    EXPECT_TRUE(hidden.pixel(0, 17)) << "the panel's border stays";

    ui_home_left.show_value(true);
    real_display shown;
    frame(shown);
    EXPECT_EQ(shown.lit(kLeftValueRect), left_value);
}

TEST(HybridWidget, TheClassMovesAnElement) {
    real_display before;
    frame(before);
    const int caption = before.lit(kLeftCaptionDesigned);
    ASSERT_GT(caption, 0);
    ASSERT_EQ(before.lit(kLeftCaptionSlid), 0);

    ui_home_left.slide_caption(30);
    real_display slid;
    frame(slid);
    EXPECT_EQ(slid.lit(kLeftCaptionDesigned), 0);
    EXPECT_EQ(slid.lit(kLeftCaptionSlid), caption) << "the same glyphs, 30 px right";

    ui_home_left.slide_caption(0);
    real_display back;
    frame(back);
    EXPECT_EQ(back.lit(kLeftCaptionDesigned), caption);
}

TEST(HybridWidget, TheClassResizesAnElementFromOnSizeChanged) {
    // The panel's border runs down columns 0 and 59 at rows 10..23.
    real_display before;
    frame(before);
    ASSERT_TRUE(before.pixel(59, 17));
    ASSERT_FALSE(before.pixel(39, 17));

    // Narrowing the meter narrows its panel, through the class's own
    // on_size_changed(): the border's right edge moves to column 39.
    ui_home_left.set_width(40);
    EXPECT_EQ(ui_home_left.panel_element()->get_width(), 40);
    real_display narrow;
    frame(narrow);
    EXPECT_TRUE(narrow.pixel(39, 17));
    EXPECT_FALSE(narrow.pixel(59, 17));

    ui_home_left.set_width(60);
    real_display back;
    frame(back);
    EXPECT_TRUE(back.pixel(59, 17));
    EXPECT_FALSE(back.pixel(39, 17));
}

// --- Generated bindings: prop= on <bind> (design_spec §13.1) ---
// The right meter binds `level` to the int subject `reading` and `online` to
// the bool subject `link_up`. The class declares neither binding: its
// generated base, wd_meter_view, writes bind_level() and bind_online(), whose
// observers call set_level() and set_online() with the subject's value.

TEST(HybridWidget, AGeneratedBindingCallsThePropsSetterWithTheValueAtInit) {
    ensure_ui_initialised();
    EXPECT_EQ(ui_home_right.get_level(), 42) << "the subject's initial value, applied when the binding registered";
    EXPECT_EQ(ui_home_right.get_level_calls(), 1);
    EXPECT_TRUE(ui_home_right.is_online());
    EXPECT_EQ(ui_home_right.get_online_calls(), 1);

    // The left meter binds nothing: its setters are never called.
    EXPECT_EQ(ui_home_left.get_level_calls(), 0);
    EXPECT_EQ(ui_home_left.get_online_calls(), 0);
}

TEST(HybridWidget, SettingTheSubjectCallsTheSetterAgain) {
    ensure_ui_initialised();
    const int calls = ui_home_right.get_level_calls();
    ui_set_reading(-7);
    EXPECT_EQ(ui_home_right.get_level(), -7);
    EXPECT_EQ(ui_home_right.get_level_calls(), calls + 1);
    ui_set_reading(42);
    EXPECT_EQ(ui_home_right.get_level(), 42);
}

TEST(HybridWidget, ABoundBoolPropDrivesTheClassAndTheFrameShowsIt) {
    real_display before;
    frame(before);
    const int right_value = before.lit(kRightValueRect);
    ASSERT_GT(right_value, 0);

    ui_set_link_up(false);
    EXPECT_FALSE(ui_home_right.is_online());
    real_display offline;
    frame(offline);
    EXPECT_EQ(offline.lit(kRightValueRect), 0) << "set_online(false) hid the value";
    EXPECT_GT(offline.lit(kLeftValueRect), 0) << "the unbound meter is untouched";

    ui_set_link_up(true);
    real_display online;
    frame(online);
    EXPECT_EQ(online.lit(kRightValueRect), right_value);
}
