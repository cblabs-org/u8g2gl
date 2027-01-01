/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_wrapped_text.cpp
 *
 * Purpose: Text on several lines, by the runtime compiled against real U8G2.
 *          First where the lines break, as text; then that a wrapped label
 *          draws exactly the pixels of one plain label for each of its lines,
 *          and of a `dots` label for a last line that is cut short.
 *
 * Description: u8g2gl_next_line() on a font 6 pixels wide, where a width is a
 *              number of characters, and on made-up texts at every width; then
 *              u8g2gl_wrap_label in every alignment, with spacing and limits.
 */
#include <gtest/gtest.h>
#include <U8g2lib.h>

#include <random>
#include <string>
#include <vector>

#include "core/u8g2gl_core.h"
#include "core/u8g2gl_tree.h"
#include "styled.h"
#include "widgets/label/u8g2gl_wrap_label.h"

namespace {

constexpr int kSide = 128;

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

// lines_of
// A text's lines at a width, each as it would be drawn.
std::vector<std::string> lines_of(U8G2& display, const std::string& text, int width) {
    std::vector<std::string> lines;
    const char* at = text.c_str();
    while (at != nullptr && lines.size() < 1000) {
        const u8g2gl_text_line line = u8g2gl_next_line(display, at, width);
        lines.emplace_back(at, line.end);
        EXPECT_TRUE(line.next == nullptr || line.next > at) << "stuck in \"" << text << "\"";
        EXPECT_EQ(line.width, u8g2gl_text_drawn_width(display, lines.back().c_str()));
        at = line.next;
    }
    return lines;
}

// height_of
// The height a label gives a font: every glyph's, as the runtime sets it.
int height_of(U8G2& display, const uint8_t* font) {
    display.setFont(font);
    display.setFontRefHeightAll();
    return display.getAscent() - display.getDescent();
}

// A container that counts the changes of overflow its child reports.
class counting_box : public u8g2gl_obj {
public:
    int changes = 0;

protected:
    bool on_child_event(u8g2gl_obj*, u8g2gl_trigger_t trigger) override {
        changes += trigger == U8G2GL_TRIGGER_OVERFLOW_CHANGED ? 1 : 0;
        return false;
    }
};

// add
// Two pictures in one.
void add(picture_t& all, const picture_t& one) {
    for (int y = 0; y < kSide; ++y) {
        for (int x = 0; x < kSide; ++x) {
            if (one[y][x] == '#') all[y][x] = '#';
        }
    }
}

constexpr char kParagraph[] = "The heating is on until ten, then it goes off.";

}  // namespace

TEST(NextLine, BreaksAtSpacesAndLineBreaksAndInsideAWordOnlyWhenItMust) {
    real_display real;
    U8G2& display = real.raw();
    display.setFont(u8g2_font_6x10_tf);
    using lines_t = std::vector<std::string>;
    const struct { const char* text; int columns; lines_t lines; } cases[] = {
        {"", 5, {""}},
        {"one", 5, {"one"}},
        {"one two", 7, {"one two"}},
        {"one two", 6, {"one", "two"}},
        {"one two", 3, {"one", "two"}},
        {"a b c d", 3, {"a b", "c d"}},
        {"one    two", 5, {"one", "two"}},
        {"one   ", 3, {"one"}},
        {"a  b", 4, {"a  b"}},
        {"  in", 4, {"  in"}},
        {"abcdefgh", 3, {"abc", "def", "gh"}},
        {"a bcdefgh", 3, {"a", "bcd", "efg", "h"}},
        {"one\ntwo", 20, {"one", "two"}},
        {"one \n\n two", 20, {"one", "", " two"}},
        {"one\n", 20, {"one", ""}},
        {"abc", 0, {"abc"}},
        {"\u00e9\u00e9 \u00b0C", 2, {"\u00e9\u00e9", "\u00b0C"}},
        {"\u00e9\u00e9\u00e9", 2, {"\u00e9\u00e9", "\u00e9"}},
    };
    for (const auto& each : cases) {
        EXPECT_EQ(lines_of(display, each.text, each.columns * 6), each.lines) << '"' << each.text << "\" in " << each.columns;
    }
}

// Whatever the text and width: every line fits or is one character, nothing but
// spaces is lost, and a line that could have held its next word does.
TEST(NextLine, LosesNothingAndFillsEachLineInAnyTextAndWidth) {
    real_display real;
    U8G2& display = real.raw();
    std::mt19937 random(7);
    const char* const pieces[] = {"a", "W", "ill", "j", "\u00e9", " ", " ", "  ", "\n", "gone"};
    for (const uint8_t* font : {u8g2_font_6x10_tf, u8g2_font_ncenB08_tf, u8g2_font_helvR12_tf}) {
        display.setFont(font);
        for (int round = 0; round < 400; ++round) {
            std::string text;
            for (unsigned n = random() % 30; n > 0; --n) text += pieces[random() % 10];
            const int width = 1 + static_cast<int>(random() % 70);
            std::string kept;
            for (const std::string& line : lines_of(display, text, width)) {
                const int measured = u8g2gl_text_drawn_width(display, line.c_str());
                const bool one = line.find_first_not_of(' ') == std::string::npos ||
                                 line.find_first_not_of(' ') + (static_cast<unsigned char>(line.back()) >= 0x80 ? 2 : 1) == line.size();
                EXPECT_TRUE(measured <= width || one) << line << " in " << width;
                EXPECT_TRUE(line.empty() || line.back() != ' ');
                for (const char c : line) if (c != ' ') kept += c;
            }
            std::string all;
            for (const char c : text) if (c != ' ' && c != '\n') all += c;
            ASSERT_EQ(kept, all);
        }
    }
}

TEST(WrapLabel, DrawsEachLineAsALabelOfItsOwn) {
    real_display display;
    for (const uint8_t* font : {u8g2_font_6x10_tf, u8g2_font_ncenB08_tr, u8g2_font_helvR12_tr}) {
        for (const auto align : {U8G2GL_ALIGN_LEFT, U8G2GL_ALIGN_CENTER, U8G2GL_ALIGN_RIGHT}) {
            for (const auto valign : {U8G2GL_VALIGN_TOP, U8G2GL_VALIGN_CENTER, U8G2GL_VALIGN_BOTTOM}) {
                for (const int spacing : {-2, 0, 3}) {
                    styled<u8g2gl_wrap_label> label;
                    label.set_font(font);
                    label.set_font_mode(U8G2GL_FONT_MODE_TRANSPARENT);  // lines may overlap
                    label.set_align(align);
                    label.set_valign(valign);
                    label.set_text(kParagraph);
                    label.set_long_mode(U8G2GL_LONG_WRAP);
                    label.set_line_spacing(static_cast<int8_t>(spacing));
                    label.set_coords(5, 3, 90, 121);
                    const picture_t picture = display.picture(label);

                    const int height = height_of(display.raw(), font);
                    const auto lines = lines_of(display.raw(), kParagraph, 90);
                    const int count = static_cast<int>(lines.size());
                    ASSERT_GT(count, 2);
                    const int spare = 121 - (count * height + (count - 1) * spacing);
                    ASSERT_GE(spare, 0);
                    int y = 3 + (valign == U8G2GL_VALIGN_TOP ? 0 : valign == U8G2GL_VALIGN_CENTER ? spare / 2 : spare);
                    picture_t expected(kSide, std::string(kSide, '.'));
                    for (const std::string& line : lines) {
                        styled<u8g2gl_label> one;
                        one.set_font(font);
                        one.set_font_mode(U8G2GL_FONT_MODE_TRANSPARENT);
                        one.set_align(align);
                        one.set_text(line.c_str());
                        one.set_coords(5, static_cast<int16_t>(y), 90, static_cast<int16_t>(height));
                        add(expected, display.picture(one));
                        y += height + spacing;
                    }
                    ASSERT_EQ(text_of(expected), text_of(picture)) << "align " << align << " valign " << valign << " spacing " << spacing;
                }
            }
        }
    }
}

// The last line is what `dots` makes of the rest of its paragraph, and the lines
// above it do not move.
TEST(WrapLabel, EndsInDotsWhereTextIsLeftOver) {
    real_display display;
    const auto drawn = [&](const char* text, int h, int max_lines, u8g2gl_align_t align) {
        styled<u8g2gl_wrap_label> label;
        label.set_font(u8g2_font_ncenB08_tr);
        label.set_align(align);
        label.set_valign(U8G2GL_VALIGN_TOP);
        label.set_text(text);
        label.set_long_mode(U8G2GL_LONG_WRAP);
        label.set_max_lines(static_cast<uint8_t>(max_lines));
        label.set_coords(0, 0, 80, static_cast<int16_t>(h));
        return display.picture(label);
    };
    const int height = height_of(display.raw(), u8g2_font_ncenB08_tr);
    const u8g2gl_text_line first = u8g2gl_next_line(display.raw(), kParagraph, 80);
    for (const auto align : {U8G2GL_ALIGN_LEFT, U8G2GL_ALIGN_CENTER, U8G2GL_ALIGN_RIGHT}) {
        const std::string top(kParagraph, first.end);
        picture_t expected(kSide, std::string(kSide, '.'));
        for (const bool last : {false, true}) {
            styled<u8g2gl_label> one;
            one.set_font(u8g2_font_ncenB08_tr);
            one.set_align(align);
            one.set_text(last ? first.next : top.c_str());
            one.set_long_mode(U8G2GL_LONG_DOTS);
            one.set_coords(0, static_cast<int16_t>(last ? height : 0), 80, static_cast<int16_t>(height));
            add(expected, display.picture(one));
        }
        // Two lines by the limit, by the height, and by the smaller of the two.
        EXPECT_EQ(text_of(expected), text_of(drawn(kParagraph, 128, 2, align)));
        EXPECT_EQ(text_of(expected), text_of(drawn(kParagraph, 2 * height, 0, align)));
        EXPECT_EQ(text_of(expected), text_of(drawn(kParagraph, 3 * height - 1, 9, align)));
    }
    // A short last line whose text goes on after a line break gets its dots too,
    // and a line break that ends the text leaves nothing over.
    EXPECT_EQ(text_of(drawn("One...", 128, 0, U8G2GL_ALIGN_LEFT)), text_of(drawn("One\ntwo", 128, 1, U8G2GL_ALIGN_LEFT)));
    EXPECT_EQ(text_of(drawn("One", 128, 0, U8G2GL_ALIGN_LEFT)), text_of(drawn("One\n", 128, 1, U8G2GL_ALIGN_LEFT)));
}

TEST(WrapLabel, UnderTheOtherModesIsAPlainLabel) {
    real_display display;
    for (const auto mode : {U8G2GL_LONG_CLIP, U8G2GL_LONG_DOTS}) {
        for (const char* text : {"Short", kParagraph}) {
            styled<u8g2gl_wrap_label> label;
            styled<u8g2gl_label> plain;
            label.set_font(u8g2_font_6x10_tf);
            plain.set_font(u8g2_font_6x10_tf);
            label.set_text(text);
            plain.set_text(text);
            label.set_long_mode(mode);
            plain.set_long_mode(mode);
            label.set_max_lines(3);
            label.set_coords(3, 4, 70, 30);
            plain.set_coords(3, 4, 70, 30);
            EXPECT_EQ(text_of(display.picture(plain)), text_of(display.picture(label)));
        }
    }
}

// Boxes with no room, no size, or no text: drawn without a fault, and never
// outside the box.
TEST(WrapLabel, CopesWithABoxTooSmallAndNoText) {
    real_display display;
    for (const int w : {0, 1, 5, 200}) {
        for (const int h : {0, 1, 9, 200}) {
            for (const char* text : {static_cast<const char*>(nullptr), "", " ", "\n", kParagraph}) {
                styled<u8g2gl_wrap_label> label;
                label.set_font(u8g2_font_6x10_tf);
                label.set_text(text);
                label.set_long_mode(U8G2GL_LONG_WRAP);
                label.set_line_spacing(-100);
                label.set_coords(20, 20, static_cast<int16_t>(w), static_cast<int16_t>(h));
                const picture_t picture = display.picture(label);
                for (int y = 0; y < kSide; ++y) {
                    for (int x = 0; x < kSide; ++x) {
                        const bool inside = (w == 0 || (x >= 20 && x < 20 + w)) && (h == 0 || (y >= 20 && y < 20 + h));
                        ASSERT_TRUE(inside || picture[y][x] == '.') << w << " by " << h << " at " << x << ", " << y;
                    }
                }
            }
        }
    }
}

TEST(WrapLabel, SaysWhenTextStartsAndStopsBeingLeftOver) {
    real_display display;
    counting_box box;
    styled<u8g2gl_wrap_label> label;
    label.set_font(u8g2_font_6x10_tf);
    label.set_long_mode(U8G2GL_LONG_WRAP);
    label.set_text("One\ntwo");
    label.set_coords(0, 0, 60, 40);
    box.set_coords(0, 0, 128, 128);
    u8g2gl_obj* objs[] = {&box, &label};
    const uint8_t parents[] = {U8G2GL_NO_PARENT, 0};
    const u8g2gl_event_scope scope(objs, parents, 2);
    display.picture(label, &box);
    EXPECT_EQ(box.changes, 0);
    label.set_max_lines(1);
    display.picture(label, &box);
    EXPECT_EQ(box.changes, 1);
    display.picture(label, &box);
    EXPECT_EQ(box.changes, 1);
    label.set_max_lines(2);
    display.picture(label, &box);
    EXPECT_EQ(box.changes, 2);
}
