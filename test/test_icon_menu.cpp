/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_icon_menu.cpp
 *
 * Purpose: Holds the icon menu and the page dots to every look, to where a
 *          slide is at each moment, and to sending no frame once it has ended.
 *
 * Description: Compiled against real U8G2. The looks are kept as text in
 *              icon_menu/pictures.txt; run this test with
 *              U8G2GL_WRITE_PICTURES=1 to write them again, then read the change.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <algorithm>
#include <cstdint>
#include <cstdlib>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>

#include "binding/u8g2gl_subject.h"
#include "core/u8g2gl_core.h"
#include "core/u8g2gl_tree.h"
#include "input/u8g2gl_input.h"
#include "styled.h"
#include "widgets/icon_menu/u8g2gl_icon_menu.h"
#include "widgets/label/u8g2gl_label.h"
#include "widgets/page_dots/u8g2gl_page_dots.h"

// Three images of 8x8: a full square, a ring and a bar. Template arguments, so
// not static (C++11).
extern const uint8_t test_icon_square[];
extern const uint8_t test_icon_ring[];
extern const uint8_t test_icon_bar[];
const uint8_t test_icon_square[] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
const uint8_t test_icon_ring[] = {0xFF, 0x81, 0x81, 0x81, 0x81, 0x81, 0x81, 0xFF};
const uint8_t test_icon_bar[] = {0x18, 0x18, 0x18, 0x18, 0x18, 0x18, 0x18, 0x18};

// These tests bind by hand, so the program supplies the pool, before any test
// runs; the runtime has none (§16).
[[maybe_unused]] static const bool s_binding_pool_set = U8G2GL_SET_BINDING_POOL(16);

namespace {

using three_images = u8g2gl_images_of<8, 8, test_icon_square, test_icon_ring, test_icon_bar>;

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

// Two elements in one ring, so that a press starts and finishes adjusting.
class two_in_ring {
public:
    two_in_ring(u8g2gl_obj& first, u8g2gl_obj& second) : objs_{&first, &second} {
        desc_.objs = objs_;
        desc_.parents = parents_;
        desc_.obj_count = 2;
        desc_.input = &input_;
        u8g2gl_set_active_screen(&screen_);
    }
    ~two_in_ring() { u8g2gl_set_active_screen(nullptr); }
    two_in_ring(const two_in_ring&) = delete;
    two_in_ring& operator=(const two_in_ring&) = delete;

private:
    u8g2gl_obj* const objs_[2];
    const uint8_t parents_[2] = {U8G2GL_NO_PARENT, U8G2GL_NO_PARENT};
    const u8g2gl_focus_stop ring_[2] = {{nullptr, 0}, {nullptr, 1}};
    const u8g2gl_screen_input input_{ring_, 2, false};
    u8g2gl_screen_desc desc_{};
    u8g2gl_screen screen_{desc_};
};


constexpr char kOptions[] = "Home|Alarm|Sound|Wi-Fi|Setup|About";
// In Open Iconic's "all" fonts: 184, 123, 277, 281, 129 and 188.
constexpr char kGlyphs[] = "\302\270{\304\225\304\231\302\201\302\274";

// A menu with three images, drawn by hand where a test needs one.
struct image_menu : styled<u8g2gl_icon_menu> {
    explicit image_menu(const char* options = "One|Two|Three") {
        set_coords(0, 0, 64, 32);
        set_font(u8g2_font_5x8_tf);
        set_options(options);
        set_images(three_images::value);
    }
};

// A menu of six icons from a font.
struct glyph_menu : styled<u8g2gl_icon_menu> {
    glyph_menu(int w, int h, const uint8_t* icons, const uint8_t* font) {
        set_coords(0, 0, static_cast<int16_t>(w), static_cast<int16_t>(h));
        set_font(font);
        set_options(kOptions);
        set_glyphs(kGlyphs);
        set_icon_font(icons);
        set_radius(4);
    }
};

// dots_picture
// A row of dots alone.
picture_t dots_picture(int w, int h, uint16_t count, int32_t value) {
    real_display display;
    u8g2gl_page_dots dots;
    dots.set_coords(0, 0, static_cast<int16_t>(w), static_cast<int16_t>(h));
    dots.set_count(count);
    dots.set_value(value);
    return display.picture(dots, w, h);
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

// all_pictures
// Every look, each under a line that names it.
std::string all_pictures() {
    std::ostringstream out;
    real_display display;
    const auto add = [&](const std::string& name, const picture_t& picture) {
        out << name << text_of(picture) << "\n";
    };

    // --- Step 1: At rest, and while choosing ---
    glyph_menu large(128, 64, u8g2_font_open_iconic_all_4x_t, u8g2_font_6x10_tf);
    glyph_menu small(128, 32, u8g2_font_open_iconic_all_2x_t, u8g2_font_5x8_tf);
    large.set_dots(true);
    large.set_value(4);  // The gear, whose character cannot be typed.
    large.tick(0);
    small.tick(0);
    add("32-pixel icons, a caption and dots", display.picture(large, 128, 64));
    add("16-pixel icons, at the first", display.picture(small, 128, 32));
    {
        two_in_ring ring(large, small);
        u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_PRESS);
        add("choosing", display.picture(large, 128, 64));
    }
    image_menu images;
    images.set_value(1);
    images.tick(0);
    add("images", display.picture(images, 64, 32));

    // --- Step 2: A slide from the middle image to the last ---
    images.set_animate_duration_ms(100);
    images.set_value(2);
    images.tick(1000);
    for (const uint32_t ms : {0u, 25u, 50u, 75u, 100u}) {
        images.tick(1000 + ms);
        add("sliding, " + std::to_string(ms) + " ms of 100", display.picture(images, 64, 32));
    }

    // --- Step 3: Page dots ---
    for (const int h : {3, 5, 7, 9}) {
        for (const int count : {1, 3, 6, 12, 40}) {
            add("dots, " + std::to_string(count) + " in 80x" + std::to_string(h),
                dots_picture(80, h, static_cast<uint16_t>(count), count / 2));
        }
    }
    return out.str();
}

}  // namespace

// --- Every look ---

TEST(IconMenu, EveryLookIsAsItWasAgreed) {
    const std::string path = U8G2GL_ICON_MENU_PICTURES;
    const std::string drawn = all_pictures();
    if (std::getenv("U8G2GL_WRITE_PICTURES") != nullptr) {
        std::ofstream(path) << drawn;
    }
    std::ifstream file(path);
    std::stringstream expected;
    expected << file.rdbuf();
    EXPECT_EQ(drawn, expected.str());
}

TEST(IconMenu, XorDrawsEachPixelOnce) {
    real_display display;
    glyph_menu menu(128, 64, u8g2_font_open_iconic_all_4x_t, u8g2_font_6x10_tf);
    menu.set_dots(true);
    menu.set_value(2);
    const picture_t normal = display.picture(menu, 128, 64);
    menu.set_draw_color(U8G2GL_COLOR_XOR);
    EXPECT_EQ(text_of(display.picture(menu, 128, 64)), text_of(normal));
}

// --- Its icons ---

TEST(IconMenu, StartsWithNothingAndNoSlide) {
    const u8g2gl_icon_menu menu;
    EXPECT_EQ(menu.get_icon_gap(), 8);
    EXPECT_EQ(menu.get_animate_duration_ms(), 0);
    EXPECT_FALSE(menu.get_dots());
    EXPECT_EQ(menu.get_option_count(), 0);
}

TEST(IconMenu, WithoutOptionsItDrawsNothing) {
    real_display display;
    image_menu menu(nullptr);
    menu.set_dots(true);
    EXPECT_EQ(lit(display.picture(menu, 64, 32)), 0);
}

TEST(IconMenu, WithoutIconsItDrawsOnlyTheCaption) {
    real_display display;
    styled<u8g2gl_icon_menu> menu;
    menu.set_coords(0, 0, 64, 32);
    menu.set_font(u8g2_font_5x8_tf);
    menu.set_options("One|Two");
    const int caption = lit(display.picture(menu, 64, 32));
    EXPECT_GT(caption, 0);
    menu.set_glyphs("ab");  // With no font to draw them in.
    menu.set_icon_font(nullptr);
    EXPECT_LT(lit(display.picture(menu, 64, 32)), 64 * 4);
    menu.set_glyphs(nullptr);
    EXPECT_EQ(lit(display.picture(menu, 64, 32)), caption);
}

TEST(IconMenu, AnOptionWithNoIconLeavesItsPlaceEmpty) {
    real_display display;
    image_menu menu("1|2|3|4");
    menu.set_value(3);
    const picture_t last = display.picture(menu, 64, 32);
    for (int y = 3; y < 11; ++y) {
        EXPECT_EQ(last[static_cast<size_t>(y)].substr(28, 8), "........") << y;
    }
}

TEST(IconMenu, NothingPrecedesTheFirstUnlessItGoesRound) {
    real_display display;
    image_menu menu;
    const auto left = [&display, &menu] {
        const picture_t picture = display.picture(menu, 64, 32);
        int count = 0;
        for (int y = 0; y < 14; ++y) {
            count += static_cast<int>(std::count(picture[static_cast<size_t>(y)].begin(),
                                                 picture[static_cast<size_t>(y)].begin() + 24, '#'));
        }
        return count;
    };
    EXPECT_EQ(left(), 0);
    menu.set_cycle(true);
    EXPECT_EQ(left(), 16);  // The bar, once: there is no second copy further out.
}

TEST(IconMenu, OneIconAndTwentyAreDrawn) {
    real_display display;
    for (const bool cycle : {false, true}) {
        image_menu one("Only");
        one.set_cycle(cycle);
        EXPECT_EQ(display.picture(one, 64, 32)[3].substr(28, 8), "########");
        image_menu many("1|2|3|4|5|6|7|8|9|10|11|12|13|14|15|16|17|18|19|20");
        many.set_cycle(cycle);
        many.set_dots(true);
        many.set_value(19);
        many.tick(0);
        EXPECT_GT(lit(display.picture(many, 64, 32)), 0);
    }
}

TEST(IconMenu, ShowsDotsOnlyWhenAnIconCanBeOutOfSight) {
    // 8-pixel icons with 8 between them. Of three, the last is two places from
    // the first, or one the other way round.
    struct {
        bool cycle;
        int16_t width;
        bool dots;
    } const cases[] = {{false, 71, true}, {false, 72, false}, {true, 39, true}, {true, 40, false}};
    real_display display;
    for (const auto& it : cases) {
        for (const int32_t value : {0, 1, 2}) {  // The same wherever it is turned to.
            image_menu menu;
            menu.set_cycle(it.cycle);
            menu.set_coords(0, 0, it.width, 32);
            menu.set_value(value);
            menu.tick(0);
            const int without = lit(display.picture(menu, it.width, 32));
            menu.set_dots(true);
            EXPECT_EQ(lit(display.picture(menu, it.width, 32)) > without, it.dots) << it.width << " " << value;
        }
    }
}

// --- Choosing, and the slide ---

TEST(IconMenu, TurnsAndChoosesAsTheListDoes) {
    u8g2gl_subject_int_n<2> chosen(0);
    image_menu menu;
    u8g2gl_label other;
    ASSERT_TRUE(menu.bind_value(&chosen));
    two_in_ring ring(menu, other);
    u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_PRESS);
    u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_NEXT);
    u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_NEXT);
    u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_NEXT);
    EXPECT_EQ(chosen.get(), 0);
    u8g2gl_dispatch(U8G2GL_EVENT_BUTTON_PRESS);
    EXPECT_EQ(chosen.get(), 2);
    EXPECT_EQ(menu.get_value(), 2);
}

TEST(IconMenu, SlidesForItsTimeAndThenRests) {
    image_menu menu;
    menu.set_animate_duration_ms(100);
    EXPECT_EQ(menu.tick(0), U8G2GL_IDLE);
    menu.set_value(1);
    EXPECT_NE(menu.tick(1000), U8G2GL_IDLE);
    EXPECT_NE(menu.tick(1099), U8G2GL_IDLE);
    EXPECT_EQ(menu.tick(1100), U8G2GL_IDLE);
    menu.clear_dirty();
    EXPECT_EQ(menu.tick(1101), U8G2GL_IDLE);
    EXPECT_FALSE(menu.is_dirty());
}

TEST(IconMenu, StartsAtItsValueWithoutASlide) {
    real_display display;
    image_menu menu;
    image_menu still;
    menu.set_animate_duration_ms(100);
    menu.set_value(2);
    still.set_value(2);
    EXPECT_EQ(menu.tick(5), U8G2GL_IDLE);
    EXPECT_EQ(text_of(display.picture(menu, 64, 32)), text_of(display.picture(still, 64, 32)));
}

TEST(IconMenu, AMoveDuringASlideGoesOnFromWhereItIs) {
    real_display display;
    image_menu menu;
    menu.set_animate_duration_ms(100);
    menu.tick(0);
    menu.set_value(1);
    menu.tick(1000);
    menu.tick(1050);
    const picture_t before = display.picture(menu, 64, 32);
    menu.set_value(2);
    menu.tick(1050);
    const picture_t after = display.picture(menu, 64, 32);
    for (size_t y = 3; y < 11; ++y) {
        EXPECT_EQ(after[y], before[y]) << y;  // The icons; the caption has changed.
    }
}

TEST(IconMenu, GoesRoundTheShortWay) {
    real_display display;
    image_menu menu;
    menu.set_cycle(true);
    menu.set_animate_duration_ms(100);
    menu.set_value(2);
    menu.tick(0);
    menu.set_value(0);
    menu.tick(1000);
    // The bar starts in the middle and the square beside it, to the right; the
    // frame around the middle is between them.
    const picture_t picture = display.picture(menu, 64, 32);
    EXPECT_EQ(picture[5].substr(28, 24), "...##.....#.....########");
}

TEST(IconMenu, TheClockMayPassItsEndDuringASlide) {
    image_menu menu;
    menu.set_animate_duration_ms(100);
    menu.tick(0xFFFFFF00u);
    menu.set_value(1);
    EXPECT_NE(menu.tick(0xFFFFFFF0u), U8G2GL_IDLE);
    EXPECT_NE(menu.tick(0x00000010u), U8G2GL_IDLE);
    EXPECT_EQ(menu.tick(0x00000060u), U8G2GL_IDLE);
}

// --- The page dots ---

TEST(PageDots, FollowTheirSubjectAndSendNoFrameForTheSameValue) {
    u8g2gl_subject_int_n<2> page(1);
    u8g2gl_page_dots dots;
    dots.set_coords(0, 0, 40, 5);
    dots.set_count(3);
    ASSERT_TRUE(dots.bind_value(&page));
    EXPECT_EQ(dots.get_value(), 1);
    dots.clear_dirty();
    dots.set_value(1);
    dots.set_count(3);
    EXPECT_FALSE(dots.is_dirty());
    page.set(2);
    EXPECT_EQ(dots.get_value(), 2);
    EXPECT_TRUE(dots.is_dirty());
    page.set(65536 + 1);  // Not the second page: it is kept in 16 bits, and never wrapped.
    EXPECT_EQ(dots.get_value(), -1);
    EXPECT_EQ(dots.tick(0), U8G2GL_IDLE);
}

TEST(PageDots, EveryPageLooksDifferentAtEverySize) {
    for (const int h : {3, 5, 7, 9}) {
        for (int page = 1; page < 6; ++page) {
            EXPECT_NE(dots_picture(80, h, 6, page), dots_picture(80, h, 6, page - 1)) << h << " " << page;
        }
    }
}

TEST(PageDots, OutsideThePagesNoneIsFilled) {
    const int filled = lit(dots_picture(80, 5, 3, 0));
    EXPECT_LT(lit(dots_picture(80, 5, 3, -1)), filled);
    EXPECT_EQ(dots_picture(80, 5, 3, -1), dots_picture(80, 5, 3, 3));
}

TEST(PageDots, TooManyShowThoseAroundTheCurrentOne) {
    for (const int page : {0, 1, 20, 38, 39}) {
        const picture_t picture = dots_picture(40, 3, 40, page);
        EXPECT_NE(picture[0].find("###"), std::string::npos) << page;
    }
    EXPECT_EQ(lit(dots_picture(2, 5, 3, 0)), 0);
    EXPECT_EQ(lit(dots_picture(40, 2, 3, 0)), 0);
    EXPECT_EQ(lit(dots_picture(40, 5, 0, 0)), 0);
}
