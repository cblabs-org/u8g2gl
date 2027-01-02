/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_sizeof_report.cpp
 *
 * Purpose: Memory footprint report and regression assertions for the base visual
 *          object and every PR-03 widget. The §18 budget is a claim about RAM on
 *          a 32-bit target, but this suite is normally run on a 64-bit host, so
 *          the report states the width it actually measured rather than letting a
 *          reader assume the two are the same. §1.3 forbids a figure the
 *          measurement cannot substantiate.
 *
 * Description: Prints sizeof for u8g2gl_obj, the 9 concrete widget classes
 *              (label, scroll_label, xbm, glyph, progress_bar, clock, switch,
 *              button, log), and the two host-declared timing objects
 *              (u8g2gl_timer, u8g2gl_wall_clock,
 *              §11.1), and u8g2gl_rows, the view a collection widget holds per
 *              `<data>` (§9.2), and asserts upper bounds that hold on any
 *              supported pointer width.
 *              u8g2gl_label and u8g2gl_scroll_label are one element, two
 *              classes: the still one is what most designs pay for.
 *              A second test measures the 32-bit target width; it runs only in a
 *              build whose pointers are 4 bytes, and skips with an explanation
 *              otherwise, so an unmeasured width is visible as a skip rather than
 *              being quietly reported as a pass.
 *              A third test reports the RAM cost of raising
 *              U8G2GL_MAX_BINDINGS_PER_OBJ 4 -> 8 (PR-3R WO7, [D-21]) against
 *              a binding pool sized by the defaults, in u8g2gl_binding_slot,
 *              the public slot type whose size is the descriptor's (§16).
 */
#include <gtest/gtest.h>
#include <cstddef>
#include <cstdint>
#include <iostream>
#include <string>

#include "core/u8g2gl_core.h"
#include "core/u8g2gl_obj.h"
#include "widgets/label/u8g2gl_label.h"
#include "widgets/label/u8g2gl_scroll_label.h"
#include "widgets/label/u8g2gl_turned_label.h"
#include "widgets/label/u8g2gl_turned_scroll_label.h"
#include "widgets/icon_menu/u8g2gl_icon_menu.h"
#include "widgets/label/u8g2gl_wrap_label.h"
#include "widgets/log/u8g2gl_log.h"
#include "widgets/xbm/u8g2gl_xbm.h"
#include "widgets/glyph/u8g2gl_glyph.h"
#include "widgets/glyph/u8g2gl_turned_glyph.h"
#include "widgets/progress_bar/u8g2gl_progress_bar.h"
#include "binding/u8g2gl_rows.h"
#include "widgets/clock/u8g2gl_clock.h"
#include "widgets/switch/u8g2gl_switch.h"
#include "widgets/button/u8g2gl_button.h"
#include "widgets/button/u8g2gl_shadow_button.h"
#include "widgets/checkbox/u8g2gl_checkbox.h"
#include "widgets/list/u8g2gl_row_list.h"
#include "widgets/radio/u8g2gl_radio.h"
#include "widgets/selector/u8g2gl_selector.h"
#include "widgets/gauge/u8g2gl_gauge.h"
#include "widgets/progress_bar/u8g2gl_range_bar.h"
#include "widgets/page_dots/u8g2gl_page_dots.h"
#include "widgets/signal/u8g2gl_signal.h"
#include "widgets/spinner/u8g2gl_spinner.h"
#include "widgets/battery/u8g2gl_battery.h"
#include "widgets/chart/u8g2gl_chart.h"
#include "widgets/chart/u8g2gl_peak_chart.h"
#include "widgets/slider/u8g2gl_slider.h"
#include "widgets/spinbox/u8g2gl_spinbox.h"
#include "core/u8g2gl_config.h"
#include "binding/u8g2gl_subject.h"
#include "timing/u8g2gl_timer.h"
#include "timing/u8g2gl_wall_clock.h"

namespace {

/// Pointer width of the build under test, in bits. Both the vptr and every
/// member pointer scale with this, and they dominate widget size — which is why
/// a 64-bit figure cannot stand in for the 32-bit target the §18 budget is about.
constexpr std::size_t kPointerBits = sizeof(void*) * 8u;

/// True when this build actually targets the 32-bit width §18's budget describes.
constexpr bool kIsThirtyTwoBit = (sizeof(void*) == 4u);

#define U8G2GL_REPORT_SIZE(type)                                                 \
    do {                                                                         \
        std::cout << "[          ] sizeof(" #type ") = " << sizeof(type)         \
                  << " bytes" << std::endl;                                      \
        ::testing::Test::RecordProperty("sizeof_" #type,                         \
                                        std::to_string(sizeof(type)));           \
    } while (0)

/// Emits the full size table and tags it with the width it was measured at.
void report_all_sizes() {
    std::cout << "[          ] === Widget Size Report (" << kPointerBits
              << "-bit pointers) ===" << std::endl;
    ::testing::Test::RecordProperty("pointer_bits", std::to_string(kPointerBits));

    U8G2GL_REPORT_SIZE(u8g2gl_obj);
    U8G2GL_REPORT_SIZE(u8g2gl_label);
    U8G2GL_REPORT_SIZE(u8g2gl_scroll_label);
    U8G2GL_REPORT_SIZE(u8g2gl_wrap_label);
    U8G2GL_REPORT_SIZE(u8g2gl_turned_label);
    U8G2GL_REPORT_SIZE(u8g2gl_turned_scroll_label);
    U8G2GL_REPORT_SIZE(u8g2gl_turned_glyph);
    U8G2GL_REPORT_SIZE(u8g2gl_xbm);
    U8G2GL_REPORT_SIZE(u8g2gl_glyph);
    U8G2GL_REPORT_SIZE(u8g2gl_progress_bar);
    U8G2GL_REPORT_SIZE(u8g2gl_range_bar);
    U8G2GL_REPORT_SIZE(u8g2gl_gauge);
    U8G2GL_REPORT_SIZE(u8g2gl_clock);
    U8G2GL_REPORT_SIZE(u8g2gl_switch);
    U8G2GL_REPORT_SIZE(u8g2gl_button);
    U8G2GL_REPORT_SIZE(u8g2gl_shadow_button);
    U8G2GL_REPORT_SIZE(u8g2gl_checkbox);
    U8G2GL_REPORT_SIZE(u8g2gl_icon_menu);
    U8G2GL_REPORT_SIZE(u8g2gl_page_dots);
    U8G2GL_REPORT_SIZE(u8g2gl_battery);
    U8G2GL_REPORT_SIZE(u8g2gl_signal);
    U8G2GL_REPORT_SIZE(u8g2gl_spinner);
    U8G2GL_REPORT_SIZE(u8g2gl_chart);
    U8G2GL_REPORT_SIZE(u8g2gl_peak_chart);
    U8G2GL_REPORT_SIZE(u8g2gl_slider);
    U8G2GL_REPORT_SIZE(u8g2gl_spinbox);
    U8G2GL_REPORT_SIZE(u8g2gl_radio);
    U8G2GL_REPORT_SIZE(u8g2gl_selector);
    U8G2GL_REPORT_SIZE(u8g2gl_list);
    U8G2GL_REPORT_SIZE(u8g2gl_row_list);
    U8G2GL_REPORT_SIZE(u8g2gl_log);
    U8G2GL_REPORT_SIZE(u8g2gl_screen);
    U8G2GL_REPORT_SIZE(u8g2gl_timer);
    U8G2GL_REPORT_SIZE(u8g2gl_wall_clock);
    U8G2GL_REPORT_SIZE(u8g2gl_rows);
    U8G2GL_REPORT_SIZE(u8g2gl_binding_slot);
}

}  // namespace

// Reports every widget's footprint at the build's own pointer width and holds it
// against ceilings sized for the widest supported width. A narrower build is
// strictly smaller, so these bounds are valid on 32-bit too — they are a
// regression guard, not the §18 target budget, which ThirtyTwoBitTarget covers.
TEST(SizeOfReport, AllWidgets) {
    report_all_sizes();

    // --- Ceilings for the widest supported pointer width (64-bit) ---
    // A scrolling label costs 16 bytes over a still one.
    EXPECT_LE(sizeof(u8g2gl_obj), 48u);
    EXPECT_LE(sizeof(u8g2gl_label), 56u);
    EXPECT_LE(sizeof(u8g2gl_scroll_label), 72u);
    // Wrapping costs a label three bytes, rounded up to a word.
    EXPECT_LE(sizeof(u8g2gl_wrap_label), sizeof(u8g2gl_label) + sizeof(void*));
    // Turning costs a label one pointer-sized step more, and a glyph nothing.
    EXPECT_LE(sizeof(u8g2gl_turned_label), sizeof(u8g2gl_label) + sizeof(void*));
    EXPECT_LE(sizeof(u8g2gl_turned_scroll_label), sizeof(u8g2gl_scroll_label) + sizeof(void*));
    EXPECT_EQ(sizeof(u8g2gl_turned_glyph), sizeof(u8g2gl_glyph));
    EXPECT_LE(sizeof(u8g2gl_xbm), 64u);
    EXPECT_LE(sizeof(u8g2gl_glyph), 56u);
    EXPECT_LE(sizeof(u8g2gl_progress_bar), 72u);
    EXPECT_LE(sizeof(u8g2gl_clock), 80u);
    EXPECT_LE(sizeof(u8g2gl_switch), 56u);
    EXPECT_LE(sizeof(u8g2gl_button), 64u);
    EXPECT_LE(sizeof(u8g2gl_checkbox), 64u);
    EXPECT_LE(sizeof(u8g2gl_icon_menu), 112u);
    EXPECT_LE(sizeof(u8g2gl_page_dots), 48u);
    EXPECT_LE(sizeof(u8g2gl_battery), 48u);
    EXPECT_LE(sizeof(u8g2gl_signal), 64u);
    EXPECT_LE(sizeof(u8g2gl_spinner), 56u);
    EXPECT_LE(sizeof(u8g2gl_chart), 88u);
    EXPECT_LE(sizeof(u8g2gl_peak_chart), 104u);
    EXPECT_LE(sizeof(u8g2gl_slider), 64u);
    EXPECT_LE(sizeof(u8g2gl_spinbox), 72u);
    EXPECT_LE(sizeof(u8g2gl_radio), 56u);
    EXPECT_LE(sizeof(u8g2gl_selector), 64u);
    EXPECT_LE(sizeof(u8g2gl_list), 64u);
    EXPECT_LE(sizeof(u8g2gl_row_list), 96u);
    // The base, U8G2's u8log_t (40 bytes here, 24 on wasm32) and five
    // bytes. Its columns × rows cells are the generated buffer's (§9.7),
    // reported by §18, not part of the widget.
    EXPECT_LE(sizeof(u8g2gl_log), 96u);
    // A pointer to its constant descriptor and three bytes of state: 8 on a
    // 32-bit target, which u8g2gl_core.h asserts.
    EXPECT_LE(sizeof(u8g2gl_screen), 16u);
    EXPECT_LE(sizeof(u8g2gl_timer), 40u);
    EXPECT_LE(sizeof(u8g2gl_wall_clock), 56u);
    // Three pointers, a pointer-sized union and four bytes: 40 with 8-byte
    // pointers.
    EXPECT_LE(sizeof(u8g2gl_binding_slot), 40u);
    // Three words: buffer, layout and capacity. The rows themselves are the
    // generated buffer's, reported by §18, not part of any widget.
    EXPECT_LE(sizeof(u8g2gl_rows), 3u * sizeof(void*));

    // --- Exact figures on a 64-bit host ---
    // Child events (on_child_event()) are a vtable slot and the clock's report
    // state lives in its repacked flag word, so no element grew. Exact, so a
    // byte added later is caught here rather than hidden under a ceiling.
    if (kPointerBits == 64) {
        EXPECT_EQ(sizeof(u8g2gl_obj), 40u);
        EXPECT_EQ(sizeof(u8g2gl_label), 56u);
        EXPECT_EQ(sizeof(u8g2gl_scroll_label), 72u);
        EXPECT_EQ(sizeof(u8g2gl_xbm), 48u);
        EXPECT_EQ(sizeof(u8g2gl_glyph), 56u);
        EXPECT_EQ(sizeof(u8g2gl_progress_bar), 56u);
        EXPECT_EQ(sizeof(u8g2gl_range_bar), 64u);
        EXPECT_EQ(sizeof(u8g2gl_gauge), 64u);
        EXPECT_EQ(sizeof(u8g2gl_clock), 64u);
        EXPECT_EQ(sizeof(u8g2gl_switch), 48u);
        EXPECT_EQ(sizeof(u8g2gl_button), 48u);
        EXPECT_EQ(sizeof(u8g2gl_checkbox), 56u);
        EXPECT_EQ(sizeof(u8g2gl_icon_menu), 112u);
        EXPECT_EQ(sizeof(u8g2gl_page_dots), 48u);
        EXPECT_EQ(sizeof(u8g2gl_battery), 48u);
        EXPECT_EQ(sizeof(u8g2gl_signal), 64u);
        EXPECT_EQ(sizeof(u8g2gl_spinner), 56u);
        EXPECT_EQ(sizeof(u8g2gl_chart), 88u);
        EXPECT_EQ(sizeof(u8g2gl_peak_chart), 104u);
        EXPECT_EQ(sizeof(u8g2gl_slider), 56u);
        EXPECT_EQ(sizeof(u8g2gl_spinbox), 72u);
        EXPECT_EQ(sizeof(u8g2gl_radio), 56u);
        EXPECT_EQ(sizeof(u8g2gl_selector), 64u);
        EXPECT_EQ(sizeof(u8g2gl_list), 64u);
        EXPECT_EQ(sizeof(u8g2gl_row_list), 96u);
        EXPECT_EQ(sizeof(u8g2gl_log), 88u);
    }
}

// Measures the width the §18 RAM budget is actually a claim about. ESP32,
// RP2040 and STM32 are all ILP32, as is the Wasm build, so the target figure is
// the 32-bit one; a 64-bit host measurement over-states it and cannot be
// substituted. Run this suite from a 32-bit or cross build to populate it —
// on a 64-bit build it skips loudly rather than passing silently.
TEST(SizeOfReport, ThirtyTwoBitTarget) {
    if (!kIsThirtyTwoBit) {
        report_all_sizes();
        GTEST_SKIP() << "Build has " << kPointerBits
                     << "-bit pointers; the 32-bit target figures in the §18 "
                        "budget were NOT measured by this run. Re-run this suite "
                        "from a 32-bit or cross-compiled build to populate them.";
    }

    report_all_sizes();

    // The ceilings asserted here are deliberately the 64-bit ones. A narrower
    // pointer can only shrink these objects, so they are guaranteed to hold —
    // and a tighter 32-bit budget has not been written because no 32-bit
    // measurement exists yet to derive one from. Inventing one would put an
    // unsubstantiated figure in the suite, which §1.3 forbids. Tighten these
    // from the first real 32-bit run; the printed table above is that run's
    // evidence.
    EXPECT_LE(sizeof(u8g2gl_obj), 48u);
    EXPECT_LE(sizeof(u8g2gl_label), 56u);
    EXPECT_LE(sizeof(u8g2gl_scroll_label), 72u);
    EXPECT_LE(sizeof(u8g2gl_xbm), 64u);
    EXPECT_LE(sizeof(u8g2gl_glyph), 56u);
    EXPECT_LE(sizeof(u8g2gl_progress_bar), 72u);
    EXPECT_LE(sizeof(u8g2gl_clock), 80u);
    EXPECT_LE(sizeof(u8g2gl_switch), 56u);
    EXPECT_LE(sizeof(u8g2gl_button), 64u);
    EXPECT_LE(sizeof(u8g2gl_checkbox), 64u);
    EXPECT_LE(sizeof(u8g2gl_icon_menu), 112u);
    EXPECT_LE(sizeof(u8g2gl_page_dots), 48u);
    EXPECT_LE(sizeof(u8g2gl_battery), 48u);
    EXPECT_LE(sizeof(u8g2gl_signal), 64u);
    EXPECT_LE(sizeof(u8g2gl_spinner), 56u);
    EXPECT_LE(sizeof(u8g2gl_chart), 88u);
    EXPECT_LE(sizeof(u8g2gl_peak_chart), 104u);
    EXPECT_LE(sizeof(u8g2gl_slider), 64u);
    EXPECT_LE(sizeof(u8g2gl_spinbox), 72u);
    EXPECT_LE(sizeof(u8g2gl_radio), 56u);
    EXPECT_LE(sizeof(u8g2gl_selector), 64u);
    EXPECT_LE(sizeof(u8g2gl_list), 64u);
    EXPECT_LE(sizeof(u8g2gl_row_list), 96u);
    EXPECT_LE(sizeof(u8g2gl_log), 96u);
    EXPECT_LE(sizeof(u8g2gl_timer), 40u);
    EXPECT_LE(sizeof(u8g2gl_wall_clock), 56u);

    // Exact figures measured on wasm32 with the managed Emscripten (the editor
    // build's width): no element grew with child events, the clock included,
    // whose 56 bytes had no padding to spare and whose report state lives in
    // its repacked flag word.
    EXPECT_EQ(sizeof(u8g2gl_obj), 24u);
    EXPECT_EQ(sizeof(u8g2gl_label), 36u);
    EXPECT_EQ(sizeof(u8g2gl_scroll_label), 52u);
    EXPECT_EQ(sizeof(u8g2gl_xbm), 28u);
    EXPECT_EQ(sizeof(u8g2gl_glyph), 36u);
    EXPECT_EQ(sizeof(u8g2gl_progress_bar), 36u);
    EXPECT_EQ(sizeof(u8g2gl_range_bar), 40u);
    EXPECT_EQ(sizeof(u8g2gl_gauge), 36u);
    EXPECT_EQ(sizeof(u8g2gl_clock), 40u);
    EXPECT_EQ(sizeof(u8g2gl_switch), 28u);
    EXPECT_EQ(sizeof(u8g2gl_button), 28u);
    EXPECT_EQ(sizeof(u8g2gl_shadow_button), 32u);
    EXPECT_EQ(sizeof(u8g2gl_checkbox), 32u);
    EXPECT_EQ(sizeof(u8g2gl_icon_menu), 68u);
    EXPECT_EQ(sizeof(u8g2gl_page_dots), 28u);
    EXPECT_EQ(sizeof(u8g2gl_battery), 28u);
    EXPECT_EQ(sizeof(u8g2gl_signal), 36u);
    EXPECT_EQ(sizeof(u8g2gl_spinner), 32u);
    EXPECT_EQ(sizeof(u8g2gl_chart), 48u);
    EXPECT_EQ(sizeof(u8g2gl_peak_chart), 56u);
    EXPECT_EQ(sizeof(u8g2gl_slider), 36u);
    EXPECT_EQ(sizeof(u8g2gl_spinbox), 40u);
    EXPECT_EQ(sizeof(u8g2gl_radio), 36u);
    EXPECT_EQ(sizeof(u8g2gl_selector), 40u);
    EXPECT_EQ(sizeof(u8g2gl_list), 40u);
    EXPECT_EQ(sizeof(u8g2gl_row_list), 56u);
    // The log's 24-byte u8log_t is U8G2's own at this width.
    EXPECT_EQ(sizeof(u8g2gl_log), 56u);
    // One binding pool slot (§16): 20 bytes, which u8g2gl_obj.cpp also asserts
    // whenever a 32-bit target compiles it. A generated pool costs this per
    // counted binding.
    EXPECT_EQ(sizeof(u8g2gl_binding_slot), 20u);
}

// Reports the RAM cost of PR-3R WO7's default change: raising
// U8G2GL_MAX_BINDINGS_PER_OBJ from 4 to 8 ([D-20], [D-21]) doubles the shared
// binding pool of hand-written code that sizes one for 32 objects (generated
// code sizes its own, §16). A slot is `u8g2gl_binding_slot`, whose size
// src/core/u8g2gl_obj.cpp static_asserts equal to the private descriptor's, so the
// figure cannot drift from the real one (a hand-kept mirror here once did,
// missing the observer callback pointer). §1.3 forbids a cost
// claim the budget cannot substantiate, so this is a measurement of the actual
// built entry size on this host, not an estimate — stated at this build's own
// pointer width, exactly as SizeOfReport.AllWidgets does above.
TEST(SizeOfReport, BindingPoolCapacityDelta) {
    constexpr std::size_t kOldBindingsPerObj = 4;  // the default before WO7
    constexpr std::size_t kNewBindingsPerObj = U8G2GL_MAX_BINDINGS_PER_OBJ;
    constexpr std::size_t kObjectsPerScreen = 32;
    constexpr std::size_t kEntrySize = sizeof(u8g2gl_binding_slot);

    const std::size_t old_bytes = kObjectsPerScreen * kOldBindingsPerObj * kEntrySize;
    const std::size_t new_bytes = kObjectsPerScreen * kNewBindingsPerObj * kEntrySize;

    std::cout << "[          ] === Binding Pool Capacity Delta (" << kPointerBits
              << "-bit pointers) ===" << std::endl;
    std::cout << "[          ] sizeof(u8g2gl_binding_desc) = " << kEntrySize
              << " bytes" << std::endl;
    std::cout << "[          ] pool @ " << kOldBindingsPerObj << "/obj: "
              << (kObjectsPerScreen * kOldBindingsPerObj) << " slots = " << old_bytes
              << " bytes" << std::endl;
    std::cout << "[          ] pool @ " << kNewBindingsPerObj << "/obj: "
              << (kObjectsPerScreen * kNewBindingsPerObj) << " slots = " << new_bytes
              << " bytes" << std::endl;
    std::cout << "[          ] delta: +" << (new_bytes - old_bytes) << " bytes on a "
              << kPointerBits << "-bit host" << std::endl;

    ::testing::Test::RecordProperty("binding_pool_entry_bytes", std::to_string(kEntrySize));
    ::testing::Test::RecordProperty("binding_pool_delta_bytes",
                                     std::to_string(new_bytes - old_bytes));
    ::testing::Test::RecordProperty("pointer_bits", std::to_string(kPointerBits));

    // This only confirms the default actually took effect; it is not a §18
    // budget ceiling.
    EXPECT_EQ(kNewBindingsPerObj, 8u);
    EXPECT_GT(new_bytes, old_bytes);
}
