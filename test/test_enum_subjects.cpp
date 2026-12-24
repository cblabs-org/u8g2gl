/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_enum_subjects.cpp
 *
 * Purpose: Proves an enum subject works as design_spec §8.1 promises, on the
 *          generated code the CLI's `enum-project` fixture commits: it is an
 *          int subject holding its value's index, booting on its written value
 *          or its first; its typed setter takes the generated enum; a flag
 *          bound with a ref_value naming a value follows it, as does anything
 *          an int subject binds, a glyph's bind_index among them; and it
 *          costs exactly what an int subject costs, with no runtime type of
 *          its own.
 *
 * Description: Builds the fixture's committed generated units with the
 *              runtime compiled against real U8G2, so a frame shows each
 *              change. ui_init() runs once for the program; each test that
 *              sets a subject puts it back. The CLI suite fails if
 *              regenerating the fixture changes a byte.
 */
#include <gtest/gtest.h>

#include <type_traits>

#include <U8g2lib.h>

#include "ui.hpp"
#include "widgets/glyph/u8g2gl_glyph.h"
#include "widgets/label/u8g2gl_label.h"
#include "widgets/progress_bar/u8g2gl_progress_bar.h"

namespace {

constexpr int kDisplayWidth = 128;
constexpr int kDisplayHeight = 64;

// A device-pixel rectangle, inclusive of x and y, exclusive of x+w and y+h.
struct rect {
    int x;
    int y;
    int w;
    int h;
};

// The rain note's and the sky glyph's boxes, as screen_home.xml places them.
constexpr rect kRainNote = {0, 0, 60, 12};
constexpr rect kSky = {64, 44, 20, 20};

// A real U8G2 C++ object over a full frame buffer, with no hardware behind it,
// as test_hybrid_widgets.cpp builds it.
class real_display {
public:
    real_display() {
        // --- Step 1: The body of u8g2_Setup_ssd1306_128x64_noname_f() ---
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

    // Lit pixels inside a rectangle; the buffer is vertical_top_lsb.
    int lit(rect r) {
        const uint8_t* buf = display_.getBufferPtr();
        int count = 0;
        for (int y = r.y; y < r.y + r.h && y < kDisplayHeight; ++y) {
            for (int x = r.x; x < r.x + r.w && x < kDisplayWidth; ++x) {
                count += ((buf[(y / 8) * kDisplayWidth + x] >> (y % 8)) & 1) != 0 ? 1 : 0;
            }
        }
        return count;
    }

private:
    U8G2 display_;
};

// ensure_ui_initialised
// Runs the generated ui_init() exactly once: it binds subjects into pools
// sized for one run.
void ensure_ui_initialised() {
    static bool done = false;
    if (!done) {
        ui_init();
        done = true;
    }
}

}  // namespace

// --- The generated type: an int subject, and an enum over int32_t ---

TEST(EnumSubject, IsAnIntSubjectAndItsEnumIsInt32Based) {
    static_assert(std::is_base_of<u8g2gl_subject_int_base, decltype(ui_subject_weather)>::value,
                  "an enum subject is an int subject");
    static_assert(std::is_same<std::underlying_type<ui_weather_t>::type, int32_t>::value,
                  "its enum holds what the subject holds");
    static_assert(sizeof(ui_subject_mode) == sizeof(u8g2gl_subject_int_n<1>),
                  "it costs exactly what an int subject with as many observers costs");
    EXPECT_EQ(UI_WEATHER_NONE, 0);
    EXPECT_EQ(UI_WEATHER_CLEAR, 1);
    EXPECT_EQ(UI_WEATHER_PARTLY_CLOUDY, 2);
    EXPECT_EQ(UI_WEATHER_RAIN, 3);
}

TEST(EnumSubject, BootsOnItsWrittenValueOrItsFirst) {
    ensure_ui_initialised();
    EXPECT_EQ(ui_subject_weather.get(), UI_WEATHER_CLEAR);
    EXPECT_EQ(ui_subject_mode.get(), UI_MODE_OFF) << "no value written: the first";
}

// --- Setting it: the typed setter, and what is bound to it ---

TEST(EnumSubject, SettingAValueMovesAFlagBoundByAValueName) {
    ensure_ui_initialised();
    EXPECT_TRUE(ui_home_rain_note.is_hidden()) << "clear: not rain";

    ui_set_weather(UI_WEATHER_RAIN);
    EXPECT_EQ(ui_subject_weather.get(), 3);
    EXPECT_FALSE(ui_home_rain_note.is_hidden()) << "ref_value=\"rain\" compares index 3";
    EXPECT_TRUE(ui_home_dry_note.is_hidden()) << "an index ref_value: past partly_cloudy";

    real_display shown;
    ui_screen_home.desc->render_fn(shown.display());
    EXPECT_GT(shown.lit(kRainNote), 0) << "the frame shows the note";

    ui_set_weather(UI_WEATHER_CLEAR);
    EXPECT_TRUE(ui_home_rain_note.is_hidden());
    EXPECT_FALSE(ui_home_dry_note.is_hidden());
    real_display hidden;
    ui_screen_home.desc->render_fn(hidden.display());
    EXPECT_EQ(hidden.lit(kRainNote), 0);
}

TEST(EnumSubject, ASecondEnumFollowsItsOwnValueNames) {
    ensure_ui_initialised();
    EXPECT_TRUE(ui_home_mode_note.is_hidden()) << "off";
    ui_set_mode(UI_MODE_ON);
    EXPECT_FALSE(ui_home_mode_note.is_hidden());
    ui_set_mode(UI_MODE_OFF);
    EXPECT_TRUE(ui_home_mode_note.is_hidden());
}

TEST(EnumSubject, BindsWhereverAnIntSubjectDoesAsItsIndex) {
    ensure_ui_initialised();
    ui_set_weather(UI_WEATHER_PARTLY_CLOUDY);
    EXPECT_EQ(ui_home_level.get_target_value(), 2);
    ui_set_weather(UI_WEATHER_CLEAR);
    EXPECT_EQ(ui_home_level.get_target_value(), 1);
}

TEST(EnumSubject, AGlyphBoundByIndexDrawsTheValuesGlyph) {
    ensure_ui_initialised();
    // " ☀☁☂": one glyph per value, in order.
    EXPECT_EQ(ui_home_sky.get_index(), UI_WEATHER_CLEAR);
    EXPECT_EQ(ui_home_sky.drawn_glyph(), 0x2600);

    ui_set_weather(UI_WEATHER_RAIN);
    EXPECT_EQ(ui_home_sky.drawn_glyph(), 0x2602);
    real_display rain;
    ui_screen_home.desc->render_fn(rain.display());
    EXPECT_GT(rain.lit(kSky), 0);

    ui_set_weather(UI_WEATHER_NONE);
    EXPECT_EQ(ui_home_sky.drawn_glyph(), 0) << "none is the table's space";
    real_display none;
    ui_screen_home.desc->render_fn(none.display());
    EXPECT_EQ(none.lit(kSky), 0);

    ui_set_weather(UI_WEATHER_CLEAR);
}
