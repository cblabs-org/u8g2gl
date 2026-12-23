/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_log_print.cpp
 *
 * Purpose: u8g2gl_log's real-Arduino path (W-3 ruling 8): with ARDUINO
 *          defined and neither U8G2GL_EDITOR nor U8G2GL_HOST_TEST, the log
 *          derives from Print, so Print's own overloads (println(42)) and
 *          any code taking a Print& write to it, and its printf() is its own,
 *          bounded one. The other builds' path, without Print, is what every
 *          other log test compiles.
 *
 * Description: Built against test/log_print/Print.h, an Arduino-shaped Print,
 *              and real U8G2. Reads what was written back from the grid the
 *              real engine laid out, row by row.
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <cstdint>
#include <string>
#include <type_traits>

#include "widgets/log/u8g2gl_log.h"

#if !defined(U8G2GL_LOG_IS_PRINT)
#error "test_log_print must build the log's real-Arduino path"
#endif

static_assert(std::is_base_of<Print, u8g2gl_log>::value, "on a real Arduino build the log is a Print");

namespace {

// row
// One row of the grid as the real engine holds it, trailing spaces cut.
std::string row(const uint8_t* cells, int columns, int index) {
    std::string text(reinterpret_cast<const char*>(cells + index * columns), static_cast<size_t>(columns));
    return text.substr(0, text.find_last_not_of(' ') + 1);
}

// A sketch's helper, which takes any Print.
void report(Print& out, int value) {
    out.print("value ");
    out.println(value);
}

}  // namespace

TEST(LogPrint, PrintsOverloadsAndAnyPrintReferenceReachTheLog) {
    uint8_t cells[16 * 4];
    u8g2gl_log log;
    log.set_columns(16);
    log.set_rows(4);
    log.attach_buffer(0, cells, sizeof(cells));

    log.println(42);
    report(log, 7);
    EXPECT_EQ(row(cells, 16, 0), "42");
    EXPECT_EQ(row(cells, 16, 1), "value 7");
}

TEST(LogPrint, PrintfIsTheLogsOwnBoundedOne) {
    uint8_t cells[255];
    u8g2gl_log log;
    log.set_columns(255);
    log.set_rows(1);
    log.attach_buffer(0, cells, sizeof(cells));
    const std::string long_text(200, 'y');
    EXPECT_EQ(log.printf("%s", long_text.c_str()), static_cast<size_t>(U8G2GL_LOG_PRINTF_MAX));
    EXPECT_EQ(row(cells, 255, 0), std::string(U8G2GL_LOG_PRINTF_MAX, 'y'));
}
