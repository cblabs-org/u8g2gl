/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/scenarios/support/scenario_parity.h
 * Purpose: What every scenario's parity.cpp shares: render one screen of a
 *          scenario's committed generated output both ways, through its
 *          firmware render function and through the editor host building the
 *          screen from the scene description, and compare the U8G2 stub's
 *          ordered call logs (test/test_editor_parity.cpp's pattern). A
 *          scenario's own parity.cpp supplies what only it knows: its
 *          subjects' values, given to both targets, and its screens.
 *
 * Description: Header-only. The caller sets the firmware's values through the
 *              generated setters and hands over a host it has loaded and given
 *              the same values; `same_screen()` renders both and compares.
 *
 * Exported Functions:
 * - same_screen():  Render a screen both ways and compare the call logs
 * - drew_text():    Whether a stub logged drawUTF8 with exactly a text
 */
#ifndef U8G2GL_SCENARIO_PARITY_H
#define U8G2GL_SCENARIO_PARITY_H

#include <gtest/gtest.h>

#include <cstring>

#include "U8g2lib.h"
#include "call_log.h"
#include "editor_host.h"

/**
 * @brief Renders a screen through firmware and through the editor host, and
 *        compares the two stubs' call logs.
 *
 * @param render_firmware The generated `ui_screen_<name>_render`.
 * @param host            A loaded host, given the same values as firmware.
 * @param screen          The screen's name in the scene.
 * @param firmware        Receives the firmware stub, for further checks.
 * @param editor          Receives the editor stub.
 */
inline ::testing::AssertionResult same_screen(void (*render_firmware)(U8G2&), editor_host& host, const char* screen,
                                              U8G2& firmware, U8G2& editor) {
    render_firmware(firmware);
    if (!host.build(screen)) {
        return ::testing::AssertionFailure() << "the editor could not build '" << screen << "': " << host.error();
    }
    if (!host.render(editor)) {
        return ::testing::AssertionFailure() << "the editor could not render '" << screen << "': " << host.error();
    }
    return same_call_log(firmware, editor);
}

/** @brief Whether a stub logged drawUTF8 with exactly `text`. */
inline bool drew_text(const U8G2& display, const char* text) {
    for (int i = 0; i < display.call_log_count && i < U8G2::kCallLogCapacity; ++i) {
        if (std::strcmp(display.call_log[i].op, "drawUTF8") == 0 && std::strcmp(display.call_log[i].text, text) == 0) {
            return true;
        }
    }
    return false;
}

#endif  // U8G2GL_SCENARIO_PARITY_H
