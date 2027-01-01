/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_turned_text.cpp
 *
 * Purpose: Labels and glyphs turned and drawn at twice their size, by the
 *          runtime compiled against real U8G2. The rule is one sentence: a
 *          turned text is the level text's pixels, turned, and a doubled one
 *          has each pixel drawn as four. So each test draws the level element,
 *          turns and doubles its picture here, and compares every pixel.
 *
 * Description: Labels in every alignment, font and look; boxes cut by the
 *              display, by a container and by a display turned in its setup;
 *              scrolling step by step; glyphs; and the odd pixel that only
 *              double size can leave.
 */
#include <gtest/gtest.h>
#include <U8g2lib.h>

#include <string>
#include <vector>

#include "core/u8g2gl_core.h"
#include "core/u8g2gl_tree.h"
#include "styled.h"
#include "widgets/glyph/u8g2gl_turned_glyph.h"
#include "widgets/label/u8g2gl_turned_label.h"
#include "widgets/label/u8g2gl_turned_scroll_label.h"

namespace {

constexpr int kSide = 128;
constexpr int kTurns[] = {0, 90, 180, 270};
constexpr int kScales[] = {1, 2};

using picture_t = std::vector<std::string>;

// A real U8G2 C++ object over a full 128 by 128 frame, with no hardware behind it.
class real_display {
public:
    explicit real_display(const u8g2_cb_t* rotation = U8G2_R0) {
        u8g2_t* u8g2 = display_.getU8g2();
        uint8_t tile_buf_height = 0;
        u8g2_SetupDisplay(u8g2, u8x8_d_sh1107_seeed_128x128, u8x8_cad_001, u8x8_byte_empty, u8x8_dummy_cb);
        uint8_t* buf = u8g2_m_16_16_f(&tile_buf_height);
        u8g2_SetupBuffer(u8g2, buf, tile_buf_height, u8g2_ll_hvline_vertical_top_lsb, rotation);
        u8g2_InitDisplay(u8g2);
        display_.clearBuffer();
    }

    U8G2& raw() { return display_; }

    // One element drawn, alone or in a container, over a clear or a lit frame.
    picture_t picture(u8g2gl_obj& obj, u8g2gl_obj* container = nullptr, bool lit = false) {
        display_.clearBuffer();
        if (lit) {
            display_.setDrawColor(1);
            display_.drawBox(0, 0, kSide, kSide);
        }
        if (container != nullptr) {
            u8g2gl_obj* const objs[] = {container, &obj};
            const uint8_t parents[] = {U8G2GL_NO_PARENT, 0};
            u8g2gl_render_object(display_, objs, parents, 1);
        } else {
            u8g2gl_obj* const objs[] = {&obj};
            const uint8_t parents[] = {U8G2GL_NO_PARENT};
            u8g2gl_render_object(display_, objs, parents, 0);
        }
        const uint8_t* buffer = display_.getBufferPtr();
        picture_t rows(kSide, std::string(kSide, '.'));
        for (int y = 0; y < kSide; ++y) {
            for (int x = 0; x < kSide; ++x) {
                if (((buffer[(y / 8) * kSide + x] >> (y % 8)) & 1) != 0) rows[y][x] = '#';
            }
        }
        return rows;
    }

private:
    U8G2 display_;
};

std::string text_of(const picture_t& rows, int w = kSide, int h = kSide) {
    std::string text = "\n";
    for (int y = 0; y < h; ++y) text += rows[y].substr(0, w) + "\n";
    return text;
}

// turned
// The top left `along` by `across` of a level picture, doubled and turned, in a
// box at `x`, `y`; the rest of the frame is `around`.
picture_t turned(const picture_t& level, int along, int across, int degrees, int scale, int x, int y, char around = '.') {
    picture_t rows(kSide, std::string(kSide, around));
    const int length = along * scale;
    const int depth = across * scale;
    for (int c = 0; c < depth; ++c) {
        for (int a = 0; a < length; ++a) {
            const int px = x + (degrees == 0 ? a : degrees == 90 ? depth - 1 - c : degrees == 180 ? length - 1 - a : c);
            const int py = y + (degrees == 0 ? c : degrees == 90 ? a : degrees == 180 ? depth - 1 - c : length - 1 - a);
            if (px >= 0 && py >= 0 && px < kSide && py < kSide) rows[py][px] = level[c / scale][a / scale];
        }
    }
    return rows;
}

// place
// Puts an element in a box that shows its text `along` by `across` drawn pixels.
void place(u8g2gl_obj& obj, int along, int across, int degrees, int scale, int x, int y) {
    const bool upright = degrees % 180 != 0;
    obj.set_coords(static_cast<int16_t>(x), static_cast<int16_t>(y),
                   static_cast<int16_t>((upright ? across : along) * scale),
                   static_cast<int16_t>((upright ? along : across) * scale));
}

const uint8_t* const kFonts[] = {u8g2_font_6x10_tf, u8g2_font_ncenB08_tr, u8g2_font_helvR12_tr};

}  // namespace

TEST(TurnedLabel, IsTheLevelLabelTurnedInEveryAlignmentFontAndMode) {
    real_display display;
    int drawn = 0;
    for (const uint8_t* font : kFonts) {
        for (const char* text : {"gjpqy Ag", "j", "Long enough to be cut"}) {
            for (const auto mode : {U8G2GL_LONG_CLIP, U8G2GL_LONG_DOTS}) {
                for (const auto align : {U8G2GL_ALIGN_LEFT, U8G2GL_ALIGN_CENTER, U8G2GL_ALIGN_RIGHT}) {
                    for (const auto valign : {U8G2GL_VALIGN_TOP, U8G2GL_VALIGN_CENTER, U8G2GL_VALIGN_BOTTOM}) {
                        for (const int across : {9, 20, 27}) {
                            styled<u8g2gl_label> level;
                            level.set_font(font);
                            level.set_align(align);
                            level.set_valign(valign);
                            level.set_text(text);
                            level.set_long_mode(mode);
                            level.set_coords(0, 0, 53, static_cast<int16_t>(across));
                            const picture_t flat = display.picture(level);
                            for (const int degrees : kTurns) {
                                for (const int scale : kScales) {
                                    styled<u8g2gl_turned_label> label;
                                    label.set_font(font);
                                    label.set_align(align);
                                    label.set_valign(valign);
                                    label.set_text(text);
                                    label.set_long_mode(mode);
                                    label.set_rotation(static_cast<int16_t>(degrees));
                                    label.set_scale(static_cast<uint8_t>(scale));
                                    place(label, 53, across, degrees, scale, 7, 5);
                                    // A box shorter than its text: half an odd spare row is half a
                                    // doubled pixel, which the level label has no way to show.
                                    display.raw().setFont(font);
                                    display.raw().setFontRefHeightAll();
                                    const int spare = across - (display.raw().getAscent() - display.raw().getDescent());
                                    if (scale == 2 && ((valign == U8G2GL_VALIGN_CENTER && spare % 2 != 0) ||
                                                       align == U8G2GL_ALIGN_CENTER)) {
                                        continue;
                                    }
                                    ASSERT_EQ(text_of(turned(flat, 53, across, degrees, scale, 7, 5)),
                                              text_of(display.picture(label)))
                                        << text << " at " << degrees << ", scale " << scale << ", align " << int(align)
                                        << ", valign " << int(valign) << ", mode " << int(mode) << ", across " << across;
                                    ++drawn;
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    EXPECT_GT(drawn, 2000);
}

// Each pixel as four, at every angle, in ten fonts more: fixed and variable
// widths, deep descenders, large digits, and icons that fill their cell.
TEST(TurnedLabel, DoublesEveryFontPixelForPixel) {
    const struct { const uint8_t* font; const char* text; } fonts[] = {
        {u8g2_font_4x6_tr, "gjpqy"},         {u8g2_font_5x7_tr, "gjpqy"},
        {u8g2_font_7x13_tr, "gjpqy"},        {u8g2_font_9x15_tr, "gjpq"},
        {u8g2_font_helvB10_tr, "gjpq"},      {u8g2_font_ncenR14_tr, "gjp"},
        {u8g2_font_profont12_tr, "gjpqy"},   {u8g2_font_logisoso16_tr, "g7j"},
        {u8g2_font_luBS14_tr, "gjp"},        {u8g2_font_open_iconic_weather_2x_t, "@AB"},
    };
    real_display display;
    for (const auto& each : fonts) {
        styled<u8g2gl_label> level;
        level.set_font(each.font);
        level.set_text(each.text);
        level.set_valign(U8G2GL_VALIGN_TOP);
        level.set_coords(0, 0, 60, 30);
        const picture_t flat = display.picture(level);
        EXPECT_NE(text_of(flat).find('#'), std::string::npos) << each.text;
        for (const int degrees : kTurns) {
            styled<u8g2gl_turned_label> label;
            label.set_font(each.font);
            label.set_text(each.text);
            label.set_valign(U8G2GL_VALIGN_TOP);
            label.set_rotation(static_cast<int16_t>(degrees));
            label.set_scale(2);
            place(label, 60, 30, degrees, 2, 3, 2);
            ASSERT_EQ(text_of(turned(flat, 60, 30, degrees, 2, 3, 2)), text_of(display.picture(label)))
                << each.text << " at " << degrees;
        }
    }
}

// At twice the size a centred text is centred to the screen pixel, not to the
// doubled one, so it may sit where no doubled level label can.
TEST(TurnedLabel, IsCentredToThePixelAtTwiceTheSize) {
    real_display display;
    for (const int degrees : kTurns) {
        for (int along = 60; along < 70; ++along) {
            styled<u8g2gl_turned_label> label;
            label.set_font(u8g2_font_6x10_tf);
            label.set_align(U8G2GL_ALIGN_CENTER);
            label.set_text("HHH");
            label.set_scale(2);
            label.set_rotation(static_cast<int16_t>(degrees));
            const bool upright = degrees % 180 != 0;
            label.set_coords(3, 4, static_cast<int16_t>(upright ? 30 : along), static_cast<int16_t>(upright ? along : 30));
            const picture_t rows = display.picture(label);
            int first = kSide;
            int last = -1;
            for (int y = 0; y < kSide; ++y) {
                for (int x = 0; x < kSide; ++x) {
                    if (rows[y][x] != '#') continue;
                    const int at = upright ? y - 4 : x - 3;
                    first = at < first ? at : first;
                    last = at > last ? at : last;
                }
            }
            // The odd spare pixel goes after the text, which at 180 and 270 is before it.
            const int before = degrees >= 180 ? along - 1 - last : first;
            const int after = degrees >= 180 ? first : along - 1 - last;
            ASSERT_GE(last, first);
            EXPECT_GE(after - before, 0) << along << " at " << degrees;
            EXPECT_LE(after - before, 1) << along << " at " << degrees;
        }
    }
}

// Solid text paints its background, xor inverts what is there, and an inverted
// box is filled first: each needs every pixel drawn exactly once.
TEST(TurnedLabel, KeepsEveryLookOverADarkAndALitFrame) {
    real_display display;
    for (const bool lit : {false, true}) {
        for (const int color : {0, 1, 2}) {
            for (const auto mode : {U8G2GL_FONT_MODE_SOLID, U8G2GL_FONT_MODE_TRANSPARENT}) {
                for (const bool invert : {false, true}) {
                    u8g2gl_style style;
                    style.set_font(u8g2_font_helvR12_tr);
                    style.set_draw_color(static_cast<u8g2gl_color_t>(color));
                    style.set_font_mode(mode);
                    style.set_invert(invert);
                    u8g2gl_label level;
                    level.set_look(style);
                    level.set_text("gjAg");
                    level.set_coords(0, 0, 40, 21);
                    const picture_t flat = display.picture(level, nullptr, lit);
                    for (const int degrees : kTurns) {
                        for (const int scale : kScales) {
                            u8g2gl_turned_label label;
                            label.set_look(style);
                            label.set_text("gjAg");
                            label.set_rotation(static_cast<int16_t>(degrees));
                            label.set_scale(static_cast<uint8_t>(scale));
                            place(label, 40, 21, degrees, scale, 10, 11);
                            ASSERT_EQ(text_of(turned(flat, 40, 21, degrees, scale, 10, 11, lit ? '#' : '.')),
                                      text_of(display.picture(label, nullptr, lit)))
                                << "color " << color << ", solid " << int(mode) << ", invert " << invert << ", lit " << lit
                                << ", at " << degrees << ", scale " << scale;
                        }
                    }
                }
            }
        }
    }
}

// Cut by a container, by the display's edge, and by both, it shows exactly the
// part of itself that is inside.
TEST(TurnedLabel, IsCutByItsContainerAndTheDisplay) {
    real_display display;
    for (const int degrees : kTurns) {
        for (const int scale : kScales) {
            for (const int at : {-13, -12, 20, 95, 96}) {
                styled<u8g2gl_label> level;
                level.set_font(u8g2_font_6x10_tf);
                level.set_text("gjAgW");
                level.set_coords(0, 0, 30, 12);
                const picture_t flat = display.picture(level);
                u8g2gl_obj container;
                container.set_coords(static_cast<int16_t>(at + 5), static_cast<int16_t>(at + 3), 13, 15);
                styled<u8g2gl_turned_label> label;
                label.set_font(u8g2_font_6x10_tf);
                label.set_text("gjAgW");
                label.set_rotation(static_cast<int16_t>(degrees));
                label.set_scale(static_cast<uint8_t>(scale));
                place(label, 30, 12, degrees, scale, at, at);
                const picture_t whole = turned(flat, 30, 12, degrees, scale, at, at);
                ASSERT_EQ(text_of(whole), text_of(display.picture(label))) << at << " at " << degrees << ", " << scale;
                picture_t part(kSide, std::string(kSide, '.'));
                for (int y = at + 3; y < at + 18; ++y) {
                    for (int x = at + 5; x < at + 18; ++x) {
                        if (x >= 0 && y >= 0 && x < kSide && y < kSide) part[y][x] = whole[y][x];
                    }
                }
                ASSERT_EQ(text_of(part), text_of(display.picture(label, &container))) << at << " at " << degrees;
            }
        }
    }
}

// A display turned or mirrored in its setup does so in the callback the scope
// stands in for, so both must happen.
TEST(TurnedLabel, TurnsOnADisplayThatIsItselfTurned) {
    const struct { const u8g2_cb_t* rotation; const char* name; } setups[] = {
        {U8G2_R1, "R1"}, {U8G2_R2, "R2"}, {U8G2_R3, "R3"}, {U8G2_MIRROR, "mirror"}, {U8G2_MIRROR_VERTICAL, "mirror vertical"}};
    for (const auto& setup : setups) {
        real_display display(setup.rotation);
        for (const int degrees : kTurns) {
            for (const int scale : kScales) {
                // The same pixels, drawn one at a time by U8G2 itself on that display.
                real_display flat_display;
                styled<u8g2gl_label> level;
                level.set_font(u8g2_font_6x10_tf);
                level.set_text("gjAg");
                level.set_coords(0, 0, 30, 12);
                const picture_t expected = turned(flat_display.picture(level), 30, 12, degrees, scale, 9, 14);
                real_display by_pixel(setup.rotation);
                by_pixel.raw().clearBuffer();
                by_pixel.raw().setDrawColor(1);
                for (int y = 0; y < kSide; ++y) {
                    for (int x = 0; x < kSide; ++x) {
                        if (expected[y][x] == '#') {
                            by_pixel.raw().drawPixel(static_cast<u8g2_uint_t>(x), static_cast<u8g2_uint_t>(y));
                        }
                    }
                }
                styled<u8g2gl_turned_label> label;
                label.set_font(u8g2_font_6x10_tf);
                label.set_text("gjAg");
                label.set_rotation(static_cast<int16_t>(degrees));
                label.set_scale(static_cast<uint8_t>(scale));
                place(label, 30, 12, degrees, scale, 9, 14);
                display.picture(label);
                const std::string want(reinterpret_cast<const char*>(by_pixel.raw().getBufferPtr()), kSide * kSide / 8);
                const std::string got(reinterpret_cast<const char*>(display.raw().getBufferPtr()), kSide * kSide / 8);
                EXPECT_TRUE(want == got) << setup.name << " at " << degrees << ", scale " << scale;
            }
        }
    }
}

TEST(TurnedLabel, LeavesU8g2AsItWas) {
    real_display display;
    const u8g2_t* u8g2 = display.raw().getU8g2();
    const u8g2_cb_t* callbacks = u8g2->cb;
    styled<u8g2gl_turned_label> label;
    label.set_font(u8g2_font_6x10_tf);
    label.set_text("A");
    label.set_rotation(90);
    label.set_coords(5, 5, 12, 30);
    display.picture(label);
    EXPECT_EQ(u8g2->cb, callbacks);
    EXPECT_EQ(u8g2->user_x0, 0);
    EXPECT_EQ(u8g2->user_y0, 0);
    EXPECT_EQ(u8g2->user_x1, kSide);
    EXPECT_EQ(u8g2->user_y1, kSide);
}

TEST(TurnedLabel, OverflowsByTheBoxsExtentAlongTheText) {
    real_display display;
    styled<u8g2gl_turned_label> label;
    label.set_font(u8g2_font_6x10_tf);
    label.set_text("Twelve chars");  // 72 pixels, less the last column's gap
    label.set_long_mode(U8G2GL_LONG_DOTS);
    label.set_coords(0, 0, 12, 80);
    label.set_rotation(90);
    const picture_t fits = display.picture(label);
    label.set_long_mode(U8G2GL_LONG_CLIP);
    EXPECT_EQ(text_of(fits), text_of(display.picture(label)));
    label.set_long_mode(U8G2GL_LONG_DOTS);
    label.set_rotation(0);
    EXPECT_NE(text_of(fits), text_of(display.picture(label)));
}

TEST(TurnedLabel, TakesOnlyQuarterTurnsAndTwoSizes) {
    u8g2gl_turned_label label;
    const int turns[][2] = {{0, 0}, {89, 0}, {90, 90}, {270, 270}, {359, 270}, {360, 0}, {450, 90}, {-1, 270}, {-90, 270}, {-91, 180}, {-360, 0}, {-361, 270}};
    for (const auto& turn : turns) {
        label.set_rotation(static_cast<int16_t>(turn[0]));
        EXPECT_EQ(label.get_rotation(), turn[1]) << turn[0];
    }
    for (const int scale : {0, 1, 2, 3}) {
        label.set_scale(static_cast<uint8_t>(scale));
        EXPECT_EQ(label.get_scale(), scale == 2 ? 2 : 1);
    }
}

// Both marquees, a step at a time over several turns of each, and the same
// delays: at twice the size the same box holds half the text, so its level
// counterpart is compared whenever the offset is a whole doubled pixel.
TEST(TurnedScrollLabel, MovesAsTheLevelOneDoes) {
    real_display display;
    for (const auto mode : {U8G2GL_LONG_SCROLL, U8G2GL_LONG_SCROLL_CIRCULAR}) {
        for (const int degrees : kTurns) {
            styled<u8g2gl_scroll_label> level;
            styled<u8g2gl_turned_scroll_label> label;
            for (u8g2gl_scroll_label* each : {static_cast<u8g2gl_scroll_label*>(&level), static_cast<u8g2gl_scroll_label*>(&label)}) {
                each->set_text("gjpqy Ag");
                each->set_long_mode(mode);
                each->set_scroll_px_per_sec(50);
                each->set_initial_delay_ms(10);
                each->set_static_dwell_ms(10);
            }
            level.set_font(u8g2_font_6x10_tf);
            label.set_font(u8g2_font_6x10_tf);
            label.set_rotation(static_cast<int16_t>(degrees));
            level.set_coords(0, 0, 31, 13);
            place(label, 31, 13, degrees, 1, 7, 5);
            uint32_t now = 1;
            for (int step = 0; step < 260; ++step) {
                ASSERT_EQ(text_of(turned(display.picture(level), 31, 13, degrees, 1, 7, 5)), text_of(display.picture(label)))
                    << "step " << step << " at " << degrees << ", mode " << int(mode);
                const uint32_t delay = level.tick(now);
                ASSERT_EQ(delay, label.tick(now)) << step;
                now += delay;
            }
        }
    }
}

TEST(TurnedScrollLabel, MovesOneScreenPixelAtATimeAtTwiceTheSize) {
    real_display display;
    for (const int degrees : kTurns) {
        styled<u8g2gl_turned_scroll_label> label;
        label.set_font(u8g2_font_6x10_tf);
        label.set_text("gjpqy Ag");  // 47 drawn pixels: 94 on the screen
        label.set_long_mode(U8G2GL_LONG_SCROLL);
        label.set_initial_delay_ms(0);
        label.set_static_dwell_ms(1);
        label.set_scale(2);
        label.set_rotation(static_cast<int16_t>(degrees));
        place(label, 30, 12, degrees, 2, 8, 8);
        const bool upright = degrees % 180 != 0;
        const bool back = degrees >= 180;
        picture_t before = display.picture(label);
        uint32_t now = 1;
        int moves = 0;
        for (int step = 0; step < 34; ++step) {
            now += label.tick(now);
            const picture_t after = display.picture(label);
            if (after == before) continue;
            ++moves;
            // Everything but the line that came in is the picture before, one pixel on.
            for (int a = 0; a < 59; ++a) {
                for (int c = 0; c < 24; ++c) {
                    const int to = back ? a + 1 : a;
                    const int from = back ? a : a + 1;
                    ASSERT_EQ(upright ? after[8 + to][8 + c] : after[8 + c][8 + to],
                              upright ? before[8 + from][8 + c] : before[8 + c][8 + from])
                        << "move " << moves << " at " << degrees;
                }
            }
            before = after;
        }
        EXPECT_EQ(moves, 33);  // One short of the far end, where it turns back
    }
}

// Starts as the class it derives from, in every mode: the editor builds this
// class for every label, turned or not.
TEST(TurnedScrollLabel, NotTurnedIsTheScrollLabel) {
    real_display display;
    for (const auto align : {U8G2GL_ALIGN_LEFT, U8G2GL_ALIGN_CENTER, U8G2GL_ALIGN_RIGHT}) {
        for (const int w : {20, 47, 60}) {
            styled<u8g2gl_scroll_label> level;
            styled<u8g2gl_turned_scroll_label> label;
            for (const int mode : {0, 1, 2, 3}) {
                const auto set_up = [&](auto& each) {
                    each.set_font(u8g2_font_ncenB08_tr);
                    each.set_align(align);
                    each.set_text("gjpqy Ag");
                    each.set_coords(9, 9, static_cast<int16_t>(w), 17);
                    if (mode == 0) each.set_long_mode(U8G2GL_LONG_CLIP);
                    if (mode == 1) each.set_long_mode(U8G2GL_LONG_DOTS);
                    if (mode == 2) each.set_long_mode(U8G2GL_LONG_SCROLL);
                    if (mode == 3) each.set_long_mode(U8G2GL_LONG_SCROLL_CIRCULAR);
                };
                set_up(level);
                set_up(label);
                ASSERT_EQ(text_of(display.picture(level)), text_of(display.picture(label))) << mode << ", " << w;
            }
        }
    }
}

// Text that fits under a scrolling mode is centred unless told otherwise, and
// so is turned text.
TEST(TurnedScrollLabel, TextThatFitsIsPlacedAsTheLevelOnes) {
    real_display display;
    for (const int align : {-1, 0, 1, 2}) {
        for (const int degrees : kTurns) {
            styled<u8g2gl_scroll_label> level;
            styled<u8g2gl_turned_scroll_label> label;
            level.set_font(u8g2_font_6x10_tf);
            label.set_font(u8g2_font_6x10_tf);
            if (align >= 0) {
                level.set_align(static_cast<u8g2gl_align_t>(align));
                label.set_align(static_cast<u8g2gl_align_t>(align));
            }
            level.set_text("gj");
            label.set_text("gj");
            level.set_long_mode(U8G2GL_LONG_SCROLL);
            label.set_long_mode(U8G2GL_LONG_SCROLL);
            label.set_rotation(static_cast<int16_t>(degrees));
            level.set_coords(0, 0, 40, 15);
            place(label, 40, 15, degrees, 1, 4, 4);
            EXPECT_EQ(text_of(turned(display.picture(level), 40, 15, degrees, 1, 4, 4)), text_of(display.picture(label)))
                << align << " at " << degrees;
        }
    }
}

TEST(TurnedGlyph, IsTheLevelGlyphTurned) {
    real_display display;
    const struct { const uint8_t* font; uint16_t glyph; } glyphs[] = {
        {u8g2_font_6x10_tf, 'g'}, {u8g2_font_helvR12_tr, 'j'}, {u8g2_font_ncenB08_tr, 'W'}};
    for (const auto& each : glyphs) {
        for (const auto align : {U8G2GL_ALIGN_LEFT, U8G2GL_ALIGN_CENTER, U8G2GL_ALIGN_RIGHT}) {
            for (const auto valign : {U8G2GL_VALIGN_TOP, U8G2GL_VALIGN_BOTTOM}) {
                styled<u8g2gl_glyph> level;
                level.set_font(each.font);
                level.set_align(align);
                level.set_valign(valign);
                level.set_glyph(each.glyph);
                level.set_coords(0, 0, 23, 21);
                const picture_t flat = display.picture(level);
                for (const int degrees : kTurns) {
                    for (const int scale : kScales) {
                        if (scale == 2 && align == U8G2GL_ALIGN_CENTER) continue;  // centred to the screen pixel
                        styled<u8g2gl_turned_glyph> glyph;
                        glyph.set_font(each.font);
                        glyph.set_align(align);
                        glyph.set_valign(valign);
                        glyph.set_glyph(each.glyph);
                        glyph.set_rotation(static_cast<int16_t>(degrees));
                        glyph.set_scale(static_cast<uint8_t>(scale));
                        place(glyph, 23, 21, degrees, scale, 11, 6);
                        ASSERT_EQ(text_of(turned(flat, 23, 21, degrees, scale, 11, 6)), text_of(display.picture(glyph)))
                            << char(each.glyph) << " at " << degrees << ", scale " << scale << ", align " << int(align);
                    }
                }
            }
        }
    }
}
