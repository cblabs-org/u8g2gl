/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_hybrid_editor.cpp
 *
 * Purpose: Proves the editor target builds a layout + C++ widget as firmware
 *          init does (design_spec §6.5): the registry constructs it as its own
 *          class, the host hands it the objects its scene `view` names, each
 *          checked against the class its generated base declares, and calls
 *          on_view_ready() after the last init step, a nested widget first, with
 *          its own setter props called before it, as firmware init does. The
 *          designer's canvas runs the class this way, so its frame is the
 *          device's (test_hybrid_widgets.cpp checks the device's).
 *
 * Description: The CLI's hybrid-project fixture: its committed editor target
 *              (expected_editor/), built by the editor host against the editor
 *              runtime and the widgets' own classes. The widgets record what
 *              they saw, as in the firmware test. A scene whose members do not
 *              match the base class's must be refused, never cast.
 */
#include <gtest/gtest.h>

#include "editor_host.h"
#include "fixture_u8g2_fonts.h"
#include "editor/u8g2gl_editor.h"
#include "wd_meter.hpp"
#include "wd_pair.hpp"

#include <fstream>
#include <sstream>
#include <string>

extern const u8g2gl_editor_registry& ui_editor_registry();

namespace {

// The object indices the fixture's scene gives, as the firmware unit's.
constexpr size_t kLeft = 0;
constexpr size_t kRight = 4;
constexpr size_t kPair = 8;
constexpr size_t kPairInner = 10;

// built
// A host with the fixture's home screen built, or a failed expectation.
void build(editor_host& host, const std::string& scene_path) {
    ASSERT_TRUE(host.load(scene_path)) << host.error();
    host.provide_font("u8g2_font_6x10_mr", u8g2_font_6x10_mr);
    ASSERT_TRUE(host.build("home")) << host.error();
}

// meter
// The host's object at `index`, as the meter it was constructed as.
const wd_meter* meter(const editor_host& host, size_t index) {
    return static_cast<const wd_meter*>(host.object(index));
}

}  // namespace

TEST(HybridEditor, EachInstanceIsHandedItsOwnObjects) {
    editor_host host(ui_editor_registry());
    build(host, U8G2GL_HYBRID_SCENE_PATH);
    for (size_t at : {kLeft, kRight, kPairInner}) {
        const wd_meter* m = meter(host, at);
        EXPECT_EQ(m->caption_element(), host.object(at + 1)) << at;
        EXPECT_EQ(m->panel_element(), host.object(at + 2)) << at;
        EXPECT_EQ(m->value_element(), host.object(at + 3)) << at;
    }
    const wd_pair* pair = static_cast<const wd_pair*>(host.object(kPair));
    EXPECT_EQ(pair->title_element(), host.object(kPair + 1));
    EXPECT_EQ(static_cast<u8g2gl_obj*>(pair->inner_element()), host.object(kPairInner));
    host.teardown();
}

TEST(HybridEditor, MembersAreNullInTheConstructorAndTheViewIsReadyLastANestedOneFirst) {
    editor_host host(ui_editor_registry());
    build(host, U8G2GL_HYBRID_SCENE_PATH);
    for (size_t at : {kLeft, kRight, kPairInner}) {
        EXPECT_TRUE(meter(host, at)->members_null_at_construction()) << at;
        EXPECT_TRUE(meter(host, at)->members_set_when_ready()) << at;
    }
    EXPECT_TRUE(static_cast<const wd_pair*>(host.object(kPair))->inner_ready_first());
    host.teardown();
}

TEST(HybridEditor, ASetterPropIsCalledBeforeOnViewReadyAndSetByNameReachesTheClass) {
    editor_host host(ui_editor_registry());
    build(host, U8G2GL_HYBRID_SCENE_PATH);

    // --- Step 1: The host calls it between the attach and on_view_ready(), as init does ---
    EXPECT_EQ(meter(host, kRight)->limit_when_ready(), 50);
    EXPECT_EQ(meter(host, kPairInner)->limit_when_ready(), 75);
    EXPECT_EQ(meter(host, kLeft)->limit_when_ready(), 100) << "left at its default";

    // --- Step 2: The registry's set-by-name thunk, which a panel edit uses, calls the class's setter ---
    const u8g2gl_editor_class* cls = u8g2gl_editor_find_class(ui_editor_registry(), "wd_meter");
    ASSERT_NE(cls, nullptr);
    u8g2gl_style look;  // unused: limit is the class's own property, not a style's
    u8g2gl_editor_constants constants{};
    EXPECT_TRUE(u8g2gl_editor_set_property(*cls, host.object(kLeft), look, constants, "limit", u8g2gl_editor_int(20)));
    EXPECT_EQ(meter(host, kLeft)->get_limit(), 20);
    host.teardown();
}

TEST(HybridEditor, MembersThatAreNotTheBaseClassesAreRefusedNotCast) {
    // The left meter's members reordered: a label where its base takes the
    // panel's u8g2gl_obj, and the reverse.
    std::ifstream in(U8G2GL_HYBRID_SCENE_PATH);
    std::stringstream text;
    text << in.rdbuf();
    std::string scene = text.str();
    const std::string members = "\"members\": [\n              1,\n              2,\n              3\n            ]";
    const size_t at = scene.find(members);
    ASSERT_NE(at, std::string::npos);
    scene.replace(at, members.size(), "\"members\": [2, 1, 3]");
    const std::string path = std::string(U8G2GL_HYBRID_SCRATCH_DIR) + "/reordered_scene.json";
    std::ofstream(path) << scene;

    editor_host host(ui_editor_registry());
    ASSERT_TRUE(host.load(path)) << host.error();
    host.provide_font("u8g2_font_6x10_mr", u8g2_font_6x10_mr);
    EXPECT_FALSE(host.build("home"));
    EXPECT_NE(host.error().find("left: its view's members are not the classes its base class takes"), std::string::npos)
        << host.error();
    host.teardown();
}
