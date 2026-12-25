/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_log_real_u8g2.cpp
 *
 * Purpose: u8g2gl_log's frames on real U8G2: scrolling past `rows`,
 *          `\r` rewriting a line, `\f` clearing, wrapping at `columns`, and
 *          bind_line appending so a log of N rows shows N lines. And [D-2]:
 *          a write sends nothing to the panel and leaves the frame buffer as
 *          it was, so no firstPage()/nextPage() ran; only the frame gate
 *          updates the panel.
 *
 * Description: Each frame is drawn by the runtime's own render path
 *              (u8g2gl_render_object()), then compared with a reference that
 *              U8G2 itself draws: each expected line with drawStr() at the
 *              line's top, under the state the framework sets for a render
 *              (font position top, reference height over all glyphs). The font
 *              is fixed-width, u8g2_font_5x7_mf, so a line's glyphs sit where
 *              the log's grid puts them. The runtime is the one compiled
 *              against U8G2's real headers (u8g2gl_real_u8g2).
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstdint>
#include <cstring>
#include <string>
#include <vector>

#include "binding/u8g2gl_subject.h"
#include "core/u8g2gl_core.h"
#include "widgets/log/u8g2gl_log.h"
#include "styled.h"

// These tests bind by hand, so the program supplies the pool, before any test
// runs; the runtime has none (§16).
[[maybe_unused]] static const bool s_binding_pool_set = U8G2GL_SET_BINDING_POOL(16);

namespace {

constexpr int kWidth = 128;
constexpr int kHeight = 64;
constexpr size_t kBufferBytes = kWidth * kHeight / 8;

// Every byte U8G2 sends the panel after setup: a page-mode redraw sends a
// whole frame, so a write that sends nothing ran none.
int s_bytes_sent = 0;

uint8_t counting_byte_cb(u8x8_t* u8x8, uint8_t msg, uint8_t arg_int, void* arg_ptr) {
    if (msg == U8X8_MSG_BYTE_SEND) {
        s_bytes_sent += arg_int;
    }
    return u8x8_byte_empty(u8x8, msg, arg_int, arg_ptr);
}

// A real U8G2 over a full frame buffer, set up as test_bound_child_clip's is,
// with a byte callback that counts what reaches the panel.
class real_display {
public:
    real_display() {
        u8g2_t* u8g2 = display_.getU8g2();
        uint8_t tile_buf_height = 0;
        u8g2_SetupDisplay(u8g2, u8x8_d_ssd1306_128x64_noname, u8x8_cad_001, counting_byte_cb, u8x8_dummy_cb);
        uint8_t* buf = u8g2_m_16_8_f(&tile_buf_height);
        u8g2_SetupBuffer(u8g2, buf, tile_buf_height, u8g2_ll_hvline_vertical_top_lsb, U8G2_R0);
        u8g2_InitDisplay(u8g2);
        display_.clearBuffer();
        s_bytes_sent = 0;
    }

    U8G2& display() { return display_; }

    std::vector<uint8_t> frame() {
        const uint8_t* buf = display_.getBufferPtr();
        return std::vector<uint8_t>(buf, buf + kBufferBytes);
    }

private:
    U8G2 display_;
};

// The log under test: at (2, 1) so the origin is proved, in a box large
// enough for every row.
struct log_under_test {
    styled<u8g2gl_log> log;
    std::array<uint8_t, 255> cells{};

    log_under_test(int32_t columns, int32_t rows) {
        log.set_coords(2, 1, 120, 60);
        log.set_font(u8g2_font_5x7_mf);
        log.set_columns(columns);
        log.set_rows(rows);
        log.attach_buffer(0, cells.data(), static_cast<size_t>(columns * rows));
    }
};

// rendered
// The log drawn by the runtime's render path on a cleared buffer.
std::vector<uint8_t> rendered(real_display& screen, styled<u8g2gl_log>& log) {
    screen.display().clearBuffer();
    u8g2gl_obj* const objs[] = {&log};
    const uint8_t parents[] = {U8G2GL_NO_PARENT};
    u8g2gl_render_object(screen.display(), objs, parents, 0);
    return screen.frame();
}

// reference
// `lines` drawn by U8G2 itself, line i's top at y + i × the font's height.
std::vector<uint8_t> reference(real_display& screen, const std::vector<std::string>& lines) {
    U8G2& display = screen.display();
    display.clearBuffer();
    display.setFont(u8g2_font_5x7_mf);
    display.setFontPosTop();
    display.setFontRefHeightAll();
    display.setFontDirection(0);
    display.setDrawColor(1);
    const int line_height = display.getAscent() - display.getDescent();
    // The box's top is row 1; U8G2's top position draws one row below its y.
    for (size_t i = 0; i < lines.size(); ++i) {
        display.drawStr(2, static_cast<u8g2_uint_t>(static_cast<int>(i) * line_height), lines[i].c_str());
    }
    return screen.frame();
}

int lit(const std::vector<uint8_t>& frame) {
    int count = 0;
    for (uint8_t byte : frame) {
        for (; byte != 0; byte &= static_cast<uint8_t>(byte - 1)) {
            ++count;
        }
    }
    return count;
}

}  // namespace

TEST(LogRealU8g2, TextAppearsInTheGridAtTheBoxOrigin) {
    real_display screen;
    log_under_test t(16, 3);
    t.log.print("hello");
    const auto frame = rendered(screen, t.log);
    EXPECT_GT(lit(frame), 0);
    EXPECT_EQ(frame, reference(screen, {"hello"}));
}

TEST(LogRealU8g2, WritingPastTheRowsScrollsTheOldestAway) {
    real_display screen;
    log_under_test t(16, 3);
    t.log.print("one\ntwo\nthree\nfour");
    EXPECT_EQ(rendered(screen, t.log), reference(screen, {"two", "three", "four"}));
}

TEST(LogRealU8g2, CarriageReturnRewritesTheLine) {
    real_display screen;
    log_under_test t(16, 3);
    t.log.print("loading\rLOAD");
    EXPECT_EQ(rendered(screen, t.log), reference(screen, {"LOADing"}));
}

TEST(LogRealU8g2, FormFeedClears) {
    real_display screen;
    log_under_test t(16, 3);
    t.log.print("old\nlines\fnew");
    EXPECT_EQ(rendered(screen, t.log), reference(screen, {"new"}));
    t.log.clear();
    EXPECT_EQ(lit(rendered(screen, t.log)), 0);
}

TEST(LogRealU8g2, ALongLineWrapsAtColumns) {
    real_display screen;
    log_under_test t(4, 3);
    t.log.print("abcdefghij");
    EXPECT_EQ(rendered(screen, t.log), reference(screen, {"abcd", "efgh", "ij"}));
}

TEST(LogRealU8g2, BindLineAppendsSoNRowsShowNLines) {
    real_display screen;
    log_under_test t(16, 3);
    u8g2gl_subject_string status;
    ASSERT_TRUE(t.log.bind_line(&status));
    status.set("WiFi ok");
    status.set("NTP ok");
    status.set("MQTT FAIL");
    EXPECT_EQ(rendered(screen, t.log), reference(screen, {"WiFi ok", "NTP ok", "MQTT FAIL"}));
    status.set("retry");
    EXPECT_EQ(rendered(screen, t.log), reference(screen, {"NTP ok", "MQTT FAIL", "retry"}));
}

TEST(LogRealU8g2, AWriteSendsNothingToThePanel) {
    real_display screen;
    log_under_test t(16, 3);
    u8g2gl_subject_string status;
    ASSERT_TRUE(t.log.bind_line(&status));
    const auto before = screen.frame();
    t.log.println("a line");
    t.log.printf("%d%%", 50);
    status.set("bound");
    t.log.clear();
    // Page mode would have cleared and sent the buffer: firstPage() clears it,
    // nextPage() sends it. Neither happened.
    EXPECT_EQ(s_bytes_sent, 0);
    EXPECT_EQ(screen.frame(), before);
    EXPECT_TRUE(t.log.is_dirty());
}

TEST(LogRealU8g2, RowsBelowTheBoxAreClipped) {
    real_display screen;
    log_under_test t(16, 3);
    t.log.set_coords(2, 1, 120, 7);  // one 5x7 line tall; capitals have no descender to clip
    t.log.print("TOP\nhidden");
    EXPECT_EQ(rendered(screen, t.log), reference(screen, {"TOP"}));
}
