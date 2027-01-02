/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_spinner.cpp
 *
 * Purpose: Holds the spinner to its two looks, to the clock, and to costing
 *          nothing while it cannot be seen, which is its whole difficulty: a
 *          hidden one is ticked like any other.
 *
 * Description: Pixel for pixel through the runtime compiled against real U8G2.
 *              To write spinner/pictures.txt again after a change that is meant,
 *              run with U8G2GL_WRITE_PICTURES=1, and look at the difference.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <algorithm>
#include <cstdlib>
#include <fstream>
#include <set>
#include <sstream>
#include <string>
#include <vector>

#include "core/u8g2gl_core.h"
#include "styled.h"
#include "widgets/spinner/u8g2gl_spinner.h"

namespace {

constexpr int kDisplayWidth = 128;

// A real U8G2 C++ object over a full frame buffer, with no hardware behind it.
class real_display {
public:
    real_display() {
        // --- Step 1: The body of u8g2_Setup_ssd1306_128x64_noname_f() ---
        // Copied from u8g2_d_setup.c rather than linked, for the reason
        // test_rbox_bound.cpp gives: that file pulls in every display driver.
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

    // Renders one element and returns its top-left `w` x `h` pixels as text,
    // '#' lit and '.' dark, one string for each row.
    std::vector<std::string> picture(u8g2gl_obj& obj, int w, int h) {
        display_.clearBuffer();
        u8g2gl_obj* const objs[] = {&obj};
        const uint8_t parents[] = {U8G2GL_NO_PARENT};
        u8g2gl_render_object(display_, objs, parents, 0);
        const uint8_t* buffer = display_.getBufferPtr();
        std::vector<std::string> rows;
        for (int y = 0; y < h; ++y) {
            std::string row;
            for (int x = 0; x < w; ++x) {
                row += ((buffer[(y / 8) * kDisplayWidth + x] >> (y % 8)) & 1) != 0 ? '#' : '.';
            }
            rows.push_back(row);
        }
        return rows;
    }

    U8G2& u8g2() { return display_; }

private:
    U8G2 display_;
};

using picture_t = std::vector<std::string>;

// text_of
// A picture as one string, a row to a line, so a failure shows it.
std::string text_of(const picture_t& rows) {
    std::string text = "\n";
    for (const std::string& row : rows) {
        text += row + "\n";
    }
    return text;
}

// lit
// How many pixels are lit.
int lit(const picture_t& picture) {
    int count = 0;
    for (const std::string& row : picture) {
        count += static_cast<int>(std::count(row.begin(), row.end(), '#'));
    }
    return count;
}

constexpr uint32_t kStepMs = 125;  // At one turn a second.

// spinner_picture
// One kind at one step, in a square of its own.
picture_t spinner_picture(const u8g2gl_spinner_type& type, int size, int step, bool exclusive = false) {
    real_display display;
    styled<u8g2gl_spinner> spinner;
    spinner.set_coords(0, 0, static_cast<int16_t>(size), static_cast<int16_t>(size));
    spinner.set_type(type);
    if (exclusive) {
        spinner.set_draw_color(U8G2GL_COLOR_XOR);
    }
    spinner.tick(static_cast<uint32_t>(step) * kStepMs);
    return display.picture(spinner, size, size);
}

// all_pictures
// Every size at two steps, and every step at one size.
std::string all_pictures() {
    std::ostringstream out;
    const struct {
        const char* name;
        const u8g2gl_spinner_type* type;
    } kinds[] = {{"dots", &u8g2gl_spinner_dots}, {"arc", &u8g2gl_spinner_arc}};
    for (const auto& kind : kinds) {
        for (const int size : {8, 9, 12, 16, 24, 32, 48}) {
            for (const int step : {0, 1}) {
                out << kind.name << ", " << size << " pixels, step " << step << text_of(spinner_picture(*kind.type, size, step)) << "\n";
            }
        }
        for (int step = 2; step < 8; ++step) {
            out << kind.name << ", 16 pixels, step " << step << text_of(spinner_picture(*kind.type, 16, step)) << "\n";
        }
    }
    return out.str();
}

uint32_t s_now_ms = 0;
int s_frames = 0;

// A spinner in a container on the active screen, driven as a sketch drives it.
class running {
public:
    running() {
        s_now_ms = 10'000;
        u8g2gl_set_tick_cb([]() { return s_now_ms; });
        box.set_coords(0, 0, 60, 60);
        spinner.set_coords(10, 10, 24, 24);
        spinner.set_type(u8g2gl_spinner_dots);
        s_self = this;
        u8g2gl_set_active_screen(&screen_);
    }
    ~running() {
        u8g2gl_set_active_screen(nullptr);
        u8g2gl_set_tick_cb(nullptr);
        s_self = nullptr;
    }
    running(const running&) = delete;
    running& operator=(const running&) = delete;

    // Runs for a while, asleep for as long as the handler says. Returns the
    // frames drawn; `calls` and `idle` say what the loop was told.
    int run(uint32_t ms) {
        s_frames = 0;
        calls = 0;
        const uint32_t start = s_now_ms;
        while (s_now_ms - start < ms) {
            const uint32_t hint = ui_handler(display_.u8g2());
            ++calls;
            idle = hint == U8G2GL_IDLE;
            const uint32_t left = ms - (s_now_ms - start);
            s_now_ms += hint < left ? std::max<uint32_t>(hint, 1) : left;
        }
        return s_frames;
    }

    u8g2gl_obj box;
    u8g2gl_spinner spinner;
    int calls = 0;
    bool idle = false;

private:
    static uint32_t tick_all(uint32_t now_ms) {
        return u8g2gl_min(s_self->box.tick(now_ms), s_self->spinner.tick(now_ms));
    }
    static void render_all(U8G2& display) {
        ++s_frames;
        for (uint8_t i = 0; i < 2; ++i) {
            u8g2gl_render_object(display, s_self->objs_, s_self->parents_, i);
        }
    }

    static running* s_self;
    real_display display_;
    u8g2gl_obj* const objs_[2] = {&box, &spinner};
    const uint8_t parents_[2] = {U8G2GL_NO_PARENT, 0};
    const u8g2gl_screen_desc desc_{objs_, parents_, 2, nullptr, nullptr, nullptr, tick_all, render_all, nullptr};
    u8g2gl_screen screen_{desc_};
};
running* running::s_self = nullptr;

// expect_stops
// That a change which puts a spinner out of sight leaves one frame to draw, and
// then nothing to do at all, and that undoing it starts the spinner again.
template <class Hide, class Show>
void expect_stops(running& it, Hide hide, Show show) {
    EXPECT_GE(it.run(2000), 16);
    EXPECT_FALSE(it.idle);
    hide();
    EXPECT_LE(it.run(60'000), 2);
    EXPECT_LE(it.calls, 3);
    EXPECT_TRUE(it.idle);
    show();
    const int again = it.run(2000);
    EXPECT_GE(again, 16);
    EXPECT_LE(again, 19);
    EXPECT_FALSE(it.idle);
}

}  // namespace

// --- How it looks ---

TEST(Spinner, LooksAsPictured) {
    const std::string drawn = all_pictures();
    const char* const path = U8G2GL_SPINNER_PICTURES;
    if (std::getenv("U8G2GL_WRITE_PICTURES") != nullptr) {
        std::ofstream(path) << drawn;
    }
    std::ifstream file(path);
    std::stringstream expected;
    expected << file.rdbuf();
    EXPECT_EQ(drawn, expected.str());
}

TEST(Spinner, EveryStepDiffersAndStaysInItsSquare) {
    for (const u8g2gl_spinner_type* type : {&u8g2gl_spinner_dots, &u8g2gl_spinner_arc}) {
        for (int size = 8; size <= 64; ++size) {
            std::set<picture_t> steps;
            for (int step = 0; step < 8; ++step) {
                real_display display;
                u8g2gl_spinner spinner;
                spinner.set_coords(20, 0, static_cast<int16_t>(size), static_cast<int16_t>(size));
                spinner.set_type(*type);
                spinner.tick(static_cast<uint32_t>(step) * kStepMs);
                const picture_t inside = spinner_picture(*type, size, step);
                // Drawn without the element's clip, nothing lands outside.
                display.u8g2().clearBuffer();
                type->draw(display.u8g2(), 20, 0, static_cast<int16_t>(size), static_cast<uint8_t>(step));
                int count = 0;
                const uint8_t* buffer = display.u8g2().getBufferPtr();
                for (int i = 0; i < kDisplayWidth * 64; ++i) {
                    count += (buffer[(i / kDisplayWidth / 8) * kDisplayWidth + i % kDisplayWidth] >> (i / kDisplayWidth % 8)) & 1;
                }
                EXPECT_EQ(count, lit(inside)) << size << " " << step;
                steps.insert(inside);
            }
            EXPECT_EQ(steps.size(), 8u) << size;
        }
    }
}

TEST(Spinner, XorDrawsEachPixelOnce) {
    for (const u8g2gl_spinner_type* type : {&u8g2gl_spinner_dots, &u8g2gl_spinner_arc}) {
        for (int size = 8; size <= 64; ++size) {
            for (int step = 0; step < 8; ++step) {
                EXPECT_EQ(spinner_picture(*type, size, step, true), spinner_picture(*type, size, step)) << size << " " << step;
            }
        }
    }
}

TEST(Spinner, FillsTheShorterSideInTheMiddle) {
    real_display display;
    styled<u8g2gl_spinner> spinner;
    spinner.set_type(u8g2gl_spinner_arc);
    spinner.set_coords(0, 0, 60, 20);
    spinner.set_padding(2);
    const picture_t wide = display.picture(spinner, 60, 20);
    const picture_t alone = spinner_picture(u8g2gl_spinner_arc, 16, 0);
    for (int row = 0; row < 16; ++row) {
        EXPECT_EQ(wide[static_cast<size_t>(row + 2)].substr(22, 16), alone[static_cast<size_t>(row)]);
    }
    EXPECT_EQ(lit(wide), lit(alone));
}

TEST(Spinner, WithNoKindOrNoRoomItDrawsNothing) {
    real_display display;
    u8g2gl_spinner spinner;
    spinner.set_coords(0, 0, 16, 16);
    EXPECT_EQ(lit(display.picture(spinner, 16, 16)), 0);
    spinner.set_type(u8g2gl_spinner_dots);
    spinner.set_coords(0, 0, 16, 7);
    EXPECT_EQ(lit(display.picture(spinner, 16, 16)), 0);
}

// --- The clock ---

TEST(Spinner, StepsAreTakenFromTheClock) {
    running it;
    EXPECT_EQ(it.spinner.get_turn_duration_ms(), 1000);
    it.run(1);
    EXPECT_EQ(it.spinner.tick(10'010), 115u);  // To the next eighth of a second.
    it.spinner.set_turn_duration_ms(4000);
    EXPECT_EQ(it.run(4000), 9);  // The change itself, and eight steps.
    // A loop that was away for three steps shows the right one at once.
    EXPECT_EQ(spinner_picture(u8g2gl_spinner_arc, 16, 11), spinner_picture(u8g2gl_spinner_arc, 16, 3));
}

TEST(Spinner, TurnsOnWhenTheClockWraps) {
    running it;
    s_now_ms = UINT32_MAX - 1000;
    const int frames = it.run(3000);
    EXPECT_GE(frames, 24);
    EXPECT_LE(frames, 27);
    EXPECT_FALSE(it.idle);
}

TEST(Spinner, OneTooFastToStepStandsStill) {
    running it;
    it.spinner.set_turn_duration_ms(7);
    EXPECT_LE(it.run(60'000), 2);
    EXPECT_TRUE(it.idle);
    it.spinner.set_turn_duration_ms(1000);
    EXPECT_GE(it.run(2000), 16);
}

// --- Out of sight ---

TEST(Spinner, CostsNothingWhileHidden) {
    running it;
    expect_stops(it, [&] { it.spinner.set_hidden(true); }, [&] { it.spinner.set_hidden(false); });
}

TEST(Spinner, CostsNothingWhileItsContainerIsHidden) {
    running it;
    expect_stops(it, [&] { it.box.set_hidden(true); }, [&] { it.box.set_hidden(false); });
}

TEST(Spinner, CostsNothingOutsideItsContainer) {
    running it;
    expect_stops(it, [&] { it.spinner.set_x(90); }, [&] { it.spinner.set_x(10); });
}

TEST(Spinner, HiddenBeforeTheFirstFrameItNeverTurns) {
    running it;
    it.spinner.set_hidden(true);
    EXPECT_EQ(it.run(60'000), 1);
    EXPECT_EQ(it.calls, 1);
}
