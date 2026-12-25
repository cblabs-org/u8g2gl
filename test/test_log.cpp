/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_log.cpp
 *
 * Purpose: u8g2gl_log against the stub: what reaches U8G2's log
 *          engine, byte for byte, and when the widget asks for a frame. The
 *          stub's engine writes each byte to the block in turn, as a tape, so
 *          a case reads back exactly what the widget wrote; the real engine's
 *          wrapping and scrolling are test_log_real_u8g2.cpp's.
 *
 * Description: Each case attaches its own block, as generated init does, and
 *              reads the tape from it. Covers: the buffer contract (§9.7),
 *              dropped writes before it, print/println/printf, clear(),
 *              bind_line's newline-before rule and its first value (ruling
 *              9), the dirty flag, and render()'s one drawLog call at the box
 *              origin in the widget's font, with no page-mode call ([D-2]).
 */
#include <gtest/gtest.h>

#include <cstdint>
#include <climits>
#include <cstring>
#include <string>

#include "U8g2lib.h"
#include "binding/u8g2gl_subject.h"
#include "core/u8g2gl_core.h"
#include "widgets/log/u8g2gl_log.h"
#include "styled.h"

// These tests bind by hand, so the program supplies the pool, before any test
// runs; the runtime has none (§16).
[[maybe_unused]] static const bool s_binding_pool_set = U8G2GL_SET_BINDING_POOL(16);

namespace {

const uint8_t kFont[4] = {1, 2, 3, 4};

// A log of `columns` × `rows`, attached to `cells` as generated init attaches it.
template <size_t N>
void attach(u8g2gl_log& log, uint8_t (&cells)[N], int32_t columns, int32_t rows) {
    log.set_columns(columns);
    log.set_rows(rows);
    log.attach_buffer(0, cells, N);
}

// tape
// What the stub engine has recorded: the block up to its trailing spaces.
template <size_t N>
std::string tape(const uint8_t (&cells)[N]) {
    std::string text(reinterpret_cast<const char*>(cells), N);
    return text.substr(0, text.find_last_not_of(' ') + 1);
}

}  // namespace

// --- The buffer contract (§9.7) ---

TEST(Log, DefaultsAreTheManifests) {
    u8g2gl_log log;
    EXPECT_EQ(log.get_columns(), 21);
    EXPECT_EQ(log.get_rows(), 8);
    EXPECT_FALSE(log.is_attached());
}

TEST(Log, ColumnsAndRowsAreHeldToTheEnginesRange) {
    u8g2gl_log log;
    log.set_columns(0);
    log.set_rows(-3);
    EXPECT_EQ(log.get_columns(), 1);
    EXPECT_EQ(log.get_rows(), 1);
    log.set_columns(300);
    log.set_rows(256);
    EXPECT_EQ(log.get_columns(), 255);
    EXPECT_EQ(log.get_rows(), 255);
}

TEST(Log, WritesBeforeTheBufferAreDropped) {
    u8g2gl_log log;
    EXPECT_EQ(log.write(static_cast<uint8_t>('x')), 0u);
    EXPECT_EQ(log.print("lost"), 0u);
    EXPECT_FALSE(log.is_dirty());
}

TEST(Log, TheBufferLaysTheGridOutAndClearsIt) {
    uint8_t cells[12];
    std::memset(cells, 'Z', sizeof(cells));
    u8g2gl_log log;
    attach(log, cells, 4, 3);
    EXPECT_TRUE(log.is_attached());
    EXPECT_EQ(log.get_columns(), 4);
    EXPECT_EQ(log.get_rows(), 3);
    EXPECT_EQ(tape(cells), "");
    EXPECT_TRUE(log.is_dirty());
}

TEST(Log, AShortBlockKeepsTheColumnsAndTheWholeRowsThatFit) {
    uint8_t cells[10];
    u8g2gl_log log;
    attach(log, cells, 4, 3);
    EXPECT_EQ(log.get_columns(), 4);
    EXPECT_EQ(log.get_rows(), 2);
}

TEST(Log, ABlockTooShortForOneRowIsNotUsed) {
    uint8_t cells[3];
    u8g2gl_log log;
    attach(log, cells, 4, 3);
    EXPECT_FALSE(log.is_attached());
    EXPECT_EQ(log.write(static_cast<uint8_t>('x')), 0u);
}

TEST(Log, AnotherBuffersIndexIsNotTheLogs) {
    uint8_t cells[12];
    u8g2gl_log log;
    log.attach_buffer(1, cells, sizeof(cells));
    EXPECT_FALSE(log.is_attached());
}

TEST(Log, AChangeAfterTheBufferLeavesTheGridAsItIs) {
    uint8_t cells[12];
    u8g2gl_log log;
    attach(log, cells, 4, 3);
    log.set_columns(12);
    EXPECT_EQ(log.get_columns(), 4);
}

TEST(Log, ASecondBlockStartsTheLogAfresh) {
    uint8_t first[12];
    uint8_t second[40];
    u8g2gl_log log;
    attach(log, first, 4, 3);
    log.print("ab");
    log.set_columns(10);
    log.set_rows(4);
    log.attach_buffer(0, second, sizeof(second));
    EXPECT_EQ(log.get_columns(), 10);
    EXPECT_EQ(log.get_rows(), 4);
    log.print("cd");
    EXPECT_EQ(tape(second), "cd");
}

// --- Writing ---

TEST(Log, PrintWritesTextAndNumbersAndMarksDirty) {
    uint8_t cells[64];
    u8g2gl_log log;
    attach(log, cells, 16, 4);
    log.clear_dirty();
    EXPECT_EQ(log.print("ok "), 3u);
    EXPECT_TRUE(log.is_dirty());
    log.print(-42);
    log.print(' ');
    log.print(7u);
    log.print(' ');
    log.print(123456789L);
    EXPECT_EQ(tape(cells), "ok -42 7 123456789");
}

// `long` is 64 bits on most hosts, and every value of it is written in full.
TEST(Log, PrintWritesTheWidestLongs) {
    uint8_t cells[128];
    u8g2gl_log log;
    attach(log, cells, 64, 2);
    log.print(LONG_MIN);
    log.print(' ');
    log.print(ULONG_MAX);
    EXPECT_EQ(tape(cells), std::to_string(LONG_MIN) + " " + std::to_string(ULONG_MAX));
}

TEST(Log, PrintlnEndsTheLineWithANewline) {
    uint8_t cells[64];
    u8g2gl_log log;
    attach(log, cells, 16, 4);
    EXPECT_EQ(log.println("WiFi ok"), 8u);
    log.println(3);
    EXPECT_EQ(tape(cells), "WiFi ok\n3\n");
}

TEST(Log, PrintfFormatsIntoABoundedBuffer) {
    uint8_t cells[255];
    u8g2gl_log log;
    attach(log, cells, 255, 1);
    EXPECT_EQ(log.printf("%s=%d", "rssi", -67), 8u);
    EXPECT_EQ(tape(cells), "rssi=-67");

    uint8_t wide[255];
    u8g2gl_log cut;
    attach(cut, wide, 255, 1);
    const std::string long_text(200, 'x');
    EXPECT_EQ(cut.printf("%s", long_text.c_str()), static_cast<size_t>(U8G2GL_LOG_PRINTF_MAX));
    EXPECT_EQ(tape(wide), std::string(U8G2GL_LOG_PRINTF_MAX, 'x'));
}

TEST(Log, ClearIsTheEnginesFormFeed) {
    uint8_t cells[32];
    u8g2gl_log log;
    attach(log, cells, 8, 4);
    log.print("a");
    log.clear_dirty();
    log.clear();
    EXPECT_TRUE(log.is_dirty());
    EXPECT_EQ(tape(cells), "a\f");
}

// --- bind_line (rulings 4 and 9) ---

TEST(Log, BindLineDoesNotLogTheValueAtBindTime) {
    uint8_t cells[64];
    u8g2gl_subject_string status;
    status.set("booting");
    u8g2gl_log log;
    attach(log, cells, 16, 4);
    ASSERT_TRUE(log.bind_line(&status));
    EXPECT_EQ(tape(cells), "");
}

TEST(Log, EachChangeIsALineWithItsNewlineFirst) {
    uint8_t cells[64];
    u8g2gl_subject_string status;
    u8g2gl_log log;
    attach(log, cells, 16, 4);
    ASSERT_TRUE(log.bind_line(&status));
    log.clear_dirty();
    status.set("WiFi ok");
    EXPECT_TRUE(log.is_dirty());
    status.set("NTP ok");
    status.set("MQTT FAIL");
    EXPECT_EQ(tape(cells), "WiFi ok\nNTP ok\nMQTT FAIL");
}

TEST(Log, TheSameValueAgainAddsNoLineButNotifyDoes) {
    uint8_t cells[64];
    u8g2gl_subject_string status;
    u8g2gl_log log;
    attach(log, cells, 16, 4);
    ASSERT_TRUE(log.bind_line(&status));
    status.set("retry");
    status.set("retry");
    EXPECT_EQ(tape(cells), "retry");
    status.notify();
    EXPECT_EQ(tape(cells), "retry\nretry");
}

TEST(Log, ALineAfterPrintedTextStartsBelowIt) {
    uint8_t cells[64];
    u8g2gl_subject_string status;
    u8g2gl_log log;
    attach(log, cells, 16, 4);
    ASSERT_TRUE(log.bind_line(&status));
    log.print("boot");
    status.set("ok");
    EXPECT_EQ(tape(cells), "boot\nok");
}

TEST(Log, TheFirstLineAfterClearHasNoNewline) {
    uint8_t cells[64];
    u8g2gl_subject_string status;
    u8g2gl_log log;
    attach(log, cells, 16, 4);
    ASSERT_TRUE(log.bind_line(&status));
    status.set("one");
    log.clear();
    status.set("two");
    EXPECT_EQ(tape(cells), "one\ftwo");
}

TEST(Log, AnEmptyValueIsAnEmptyLine) {
    uint8_t cells[64];
    u8g2gl_subject_string status;
    status.set("x");
    u8g2gl_log log;
    attach(log, cells, 16, 4);
    ASSERT_TRUE(log.bind_line(&status));
    status.set("");
    status.set("after");
    EXPECT_EQ(tape(cells), "\nafter");
}

TEST(Log, BindLineRefusesNoSubject) {
    u8g2gl_log log;
    EXPECT_FALSE(log.bind_line(nullptr));
}

// --- render ---

TEST(Log, RenderDrawsTheGridOnceAtTheBoxOriginInItsFont) {
    uint8_t cells[32];
    styled<u8g2gl_log> log;
    log.set_coords(3, 5, 60, 30);
    log.set_font(kFont);
    attach(log, cells, 8, 4);
    log.print("hi");

    U8G2 display;
    u8g2gl_obj* const objs[] = {&log};
    const uint8_t parents[] = {U8G2GL_NO_PARENT};
    u8g2gl_render_object(display, objs, parents, 0);

    EXPECT_EQ(display.draw_log_count, 1);
    EXPECT_EQ(display.last_font, kFont);
    bool found = false;
    for (int i = 0; i < display.call_log_count && i < U8G2::kCallLogCapacity; ++i) {
        const u8g2_stub_call& call = display.call_log[i];
        if (std::strcmp(call.op, "drawLog") == 0) {
            found = true;
            EXPECT_EQ(call.args[0], 3);
            EXPECT_EQ(call.args[1], 5);
            EXPECT_EQ(call.args[2], 8);
            EXPECT_EQ(call.args[3], 4);
        }
    }
    EXPECT_TRUE(found);
}

TEST(Log, AWriteDrawsNothingItOnlyAsksForAFrame) {
    // The stub has no firstPage() or nextPage(), so a call would not compile;
    // this checks a write reaches the display by no other call either.
    uint8_t cells[32];
    styled<u8g2gl_log> log;
    log.set_font(kFont);
    attach(log, cells, 8, 4);
    U8G2 display;
    (void)display.getU8g2();
    log.clear_dirty();
    log.println("no page mode");
    EXPECT_TRUE(log.is_dirty());
    EXPECT_EQ(display.call_log_count, 0);
}

TEST(Log, RenderDrawsNothingWithoutABufferOrAFont) {
    uint8_t cells[32];
    U8G2 display;
    styled<u8g2gl_log> unattached;
    unattached.set_font(kFont);
    unattached.render(display);
    u8g2gl_log fontless;
    attach(fontless, cells, 8, 4);
    fontless.render(display);
    EXPECT_EQ(display.draw_log_count, 0);
}
