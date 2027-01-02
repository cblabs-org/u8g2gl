/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_label_fixture_editor.cpp
 * Purpose: The editor builds every label as the scrolling class, so its
 *          long_mode can change while the designer runs; this proves the
 *          difference never shows (design_spec §6.3). The firmware's still
 *          labels are plain u8g2gl_label objects in the same program, so the
 *          comparison is between the two classes.
 *
 * Description: Renders test/label_classes/ through the firmware units and
 *              through the editor host from the scene, comparing every U8G2
 *              call at rest and while the scrolling ones move; then changes
 *              long_mode by name on a label the firmware builds plain, and on
 *              the two hand-written widgets, of which only the one derived from
 *              the scrolling label takes it.
 */
#include <gtest/gtest.h>

#include <cstring>
#include <memory>
#include <type_traits>

#include "ui.hpp"

#include "U8g2lib.h"
#include "editor_host.h"
#include "scenario_parity.h"
#include "scenario_u8g2_fonts.h"
#include "editor/u8g2gl_editor.h"
#include "widgets/label/u8g2gl_scroll_label.h"
#include "widgets/label/u8g2gl_turned_scroll_label.h"
#include "widgets/label/u8g2gl_wrap_label.h"
#include "wd_plate.hpp"
#include "wd_tape.hpp"

static_assert(std::is_same_v<decltype(ui_labels_dotted), u8g2gl_label&>);

// The one class the editor builds is each of the classes a label may be.
static_assert(std::is_base_of_v<u8g2gl_scroll_label, u8g2gl_turned_scroll_label>);
static_assert(std::is_base_of_v<u8g2gl_wrap_label, u8g2gl_turned_scroll_label>);
static_assert(std::is_base_of_v<u8g2gl_turned_label, u8g2gl_turned_scroll_label>);

namespace {

// Object indices in the screen, its document order.
constexpr size_t kDotted = 1;
constexpr size_t kPlate = 8;
constexpr size_t kTape = 9;

// six_px_per_byte
// The width of a string in a fixed 6 px font, so every text overflows its box.
int six_px_per_byte(const char* text) {
    return 6 * static_cast<int>(std::strlen(text));
}

// sized
// A display whose font is that wide.
U8G2 sized() {
    U8G2 display;
    display.custom_utf8_width = six_px_per_byte;
    return display;
}

// loaded_host
// A host with the scene and its font, nothing built yet.
std::unique_ptr<editor_host> loaded_host() {
    auto host = std::make_unique<editor_host>(ui_editor_registry());
    EXPECT_TRUE(host->load(U8G2GL_LABEL_CLASSES_SCENE_PATH)) << host->error();
    host->provide_font("u8g2_font_6x10_tr", u8g2_font_6x10_tr);
    return host;
}

// set_mode
// A built object's long_mode, by name, as the designer sets it.
//   tag — its element
bool set_mode(u8g2gl_obj* object, const char* tag, const char* mode) {
    const u8g2gl_editor_class* cls = u8g2gl_editor_find_class(ui_editor_registry(), tag);
    u8g2gl_style look;  // unused: long_mode is the label's own property, not a style's
    u8g2gl_editor_constants constants{};
    return cls != nullptr && u8g2gl_editor_set_property(*cls, object, look, constants, "long_mode", u8g2gl_editor_text(U8G2GL_EDITOR_ENUM, mode));
}

}  // namespace

TEST(LabelFixtureEditor, DrawsWhatThePlainFirmwareLabelsDrawAtRestAndMoving) {
    ui_init();
    std::unique_ptr<editor_host> host = loaded_host();
    U8G2 firmware = sized();
    U8G2 editor = sized();
    ASSERT_TRUE(same_screen(ui_screen_labels_render, *host, "labels", firmware, editor));
    EXPECT_TRUE(drew_text(firmware, "Clipped at the edge"));
    EXPECT_TRUE(drew_text(firmware, "A headline that scrolls"));

    // Past the 3 s initial delay, the scrolling labels are part way along.
    for (const uint32_t now : {0u, 1u, 3001u, 3101u, 3201u}) {
        ui_screen_labels_tick(now);
        host->tick(now);
    }
    U8G2 firmware_later = sized();
    U8G2 editor_later = sized();
    ui_screen_labels_render(firmware_later);
    ASSERT_TRUE(host->render(editor_later)) << host->error();
    EXPECT_TRUE(same_call_log(firmware_later, editor_later));
    EXPECT_FALSE(same_call_log(firmware, firmware_later));
}

TEST(LabelFixtureEditor, ALabelTheFirmwareBuildsPlainScrollsLive) {
    std::unique_ptr<editor_host> host = loaded_host();
    ASSERT_TRUE(host->build("labels")) << host->error();
    u8g2gl_obj* dotted = host->object(kDotted);
    ASSERT_NE(dotted, nullptr);
    U8G2 display = sized();
    ASSERT_TRUE(host->render(display));
    EXPECT_EQ(dotted->tick(0), U8G2GL_IDLE);

    ASSERT_TRUE(set_mode(dotted, "u8g2gl_label", "scroll"));
    ASSERT_TRUE(host->render(display));
    EXPECT_NE(dotted->tick(1), U8G2GL_IDLE);
    // The scene kept the speed the firmware had no use for.
    EXPECT_EQ(static_cast<u8g2gl_scroll_label*>(dotted)->get_scroll_px_per_sec(), 40);

    ASSERT_TRUE(set_mode(dotted, "u8g2gl_label", "dots"));
    ASSERT_TRUE(host->render(display));
    EXPECT_EQ(dotted->tick(2), U8G2GL_IDLE);
}

TEST(LabelFixtureEditor, AHandWrittenWidgetTakesAScrollingModeOnlyOverTheScrollingLabel) {
    std::unique_ptr<editor_host> host = loaded_host();
    ASSERT_TRUE(host->build("labels")) << host->error();
    EXPECT_TRUE(set_mode(host->object(kTape), "wd_tape", "scroll_circular"));
    EXPECT_FALSE(set_mode(host->object(kPlate), "wd_plate", "scroll"));
    EXPECT_TRUE(set_mode(host->object(kPlate), "wd_plate", "clip"));
}

// A plain label wraps live, back and forth with the other modes; a class written
// over the plain one cannot, and says so.
TEST(LabelFixtureEditor, ALabelTheFirmwareBuildsPlainWrapsLive) {
    std::unique_ptr<editor_host> host = loaded_host();
    ASSERT_TRUE(host->build("labels")) << host->error();
    u8g2gl_obj* dotted = host->object(kDotted);
    for (const char* mode : {"wrap", "scroll", "wrap", "dots"}) {
        ASSERT_TRUE(set_mode(dotted, "u8g2gl_label", mode));
        U8G2 display = sized();
        ASSERT_TRUE(host->render(display));
        EXPECT_EQ(dotted->tick(1) == U8G2GL_IDLE, std::string(mode) != "scroll") << mode;
    }
    EXPECT_FALSE(set_mode(host->object(kPlate), "wd_plate", "wrap"));
}

// Neither of the two can be turned, and both say so and keep what they have.
TEST(LabelFixtureEditor, AHandWrittenWidgetIsNotTurnedUnlessItsClassCanBe) {
    std::unique_ptr<editor_host> host = loaded_host();
    ASSERT_TRUE(host->build("labels")) << host->error();
    u8g2gl_style look;
    u8g2gl_editor_constants constants{};
    for (const auto& each : {std::make_pair(kPlate, "wd_plate"), std::make_pair(kTape, "wd_tape")}) {
        const u8g2gl_editor_class* cls = u8g2gl_editor_find_class(ui_editor_registry(), each.second);
        ASSERT_NE(cls, nullptr);
        EXPECT_FALSE(u8g2gl_editor_set_property(*cls, host->object(each.first), look, constants, "rotation",
                                                u8g2gl_editor_text(U8G2GL_EDITOR_ENUM, "90")));
    }
}
