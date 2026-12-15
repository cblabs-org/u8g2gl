/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_bound_container_editor.cpp
 *
 * Purpose: Proves the editor target places a position binding nested inside
 *          containers bound on the same axis as firmware does (§7.2): the
 *          scene marks such a binding's origin with the container whose
 *          current corner it reads, and the host reads it when it binds, after
 *          the outer bindings have moved that container. The designer's canvas
 *          (wasm/bridge.cpp) binds the same way, so its frame matches the
 *          device's (test_bound_container_fixture.cpp).
 *
 * Description: The CLI's bound-container-project fixture: its committed editor
 *              target (expected_editor/), built by the editor host against the
 *              editor runtime. On the `nested` screen every binding is to
 *              panel_x (s): `outer` at s, `tag` at 2s, `middle` at 2s, `leaf`
 *              at 3s (depth 2), `holder` at 2s + 20 and `deep` at 3s + 20.
 */
#include <gtest/gtest.h>

#include "editor_host.h"
#include "u8g2gl/u8g2gl_editor.h"

extern const u8g2gl_editor_registry& ui_editor_registry();

namespace {

// The nested screen's object indices, as the firmware unit's.
constexpr size_t kOuter = 0;
constexpr size_t kTag = 1;
constexpr size_t kMiddle = 2;
constexpr size_t kLeaf = 3;
constexpr size_t kHolder = 4;
constexpr size_t kDeep = 5;

// build
// A host with the fixture's nested screen built, panel_x at `s`.
void build(editor_host& host, int32_t s) {
    ASSERT_TRUE(host.load(U8G2GL_BOUND_CONTAINER_SCENE_PATH)) << host.error();
    ASSERT_TRUE(host.set_int("panel_x", s)) << host.error();
    ASSERT_TRUE(host.build("nested")) << host.error();
}

// expect_nested_at
// Every object of the nested screen where panel_x = `s` puts it.
void expect_nested_at(const editor_host& host, int16_t s) {
    EXPECT_EQ(host.object(kOuter)->get_x(), s);
    EXPECT_EQ(host.object(kTag)->get_x(), 2 * s) << "depth 1";
    EXPECT_EQ(host.object(kMiddle)->get_x(), 2 * s);
    EXPECT_EQ(host.object(kLeaf)->get_x(), 3 * s) << "depth 2";
    EXPECT_EQ(host.object(kHolder)->get_x(), 2 * s + 20);
    EXPECT_EQ(host.object(kDeep)->get_x(), 3 * s + 20) << "under a literal container";
}

}  // namespace

TEST(BoundContainerEditor, ANestedBoundChildIsPlacedFromItsMovedContainerAtBuild) {
    editor_host host(ui_editor_registry());
    build(host, 4);
    expect_nested_at(host, 4);
    host.teardown();
}

TEST(BoundContainerEditor, ANestedBoundChildIsPlacedFromItsMovedContainerAtAnotherValue) {
    // Built afresh at 9, as the canvas rebuilds; a value changed after the
    // build is the bridge's to scope (its sample data opens the tree), and
    // the canvas test covers it (designer/e2e/bound-container.spec.ts).
    editor_host host(ui_editor_registry());
    build(host, 9);
    expect_nested_at(host, 9);
    host.teardown();
}
