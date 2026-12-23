/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_buffer_bridge.cpp
 *
 * Purpose: Instance buffers (`<buffer>`, design_spec §9.7) through the editor
 *          bridge, compiled natively as test_wasm_parity compiles it, so the
 *          C++ suite holds the host's allocation to the same sizes generated
 *          init's arrays have (test_buffer_fixture.cpp). wasm/test/
 *          buffer.test.mjs checks the same in the Wasm itself.
 *
 * Description: Applies test/buffer_data's committed scene, and the same scene
 *              with a factor prop rewritten, and reads each size from the
 *              frame: the test widget draws each block's size as a run of lit
 *              pixels from the box's left edge, one row per buffer.
 */
#include <gtest/gtest.h>

#include <cstdint>
#include <fstream>
#include <sstream>
#include <string>

extern "C" {
    int applyScene(const char* scene_json_str);
    uint8_t* renderFrame(uint32_t current_ms);
    int getDisplayWidth();
    const char* getLastError();
    void teardown();
}

namespace {

// scene_text
// The committed scene, as the designer would hand it to the bridge.
std::string scene_text() {
    std::ifstream file(U8G2GL_BUFFER_SCENE_PATH);
    std::stringstream text;
    text << file.rdbuf();
    return text.str();
}

// replaced
// `text` with its first `from` replaced by `to`; the test fails if it is absent.
std::string replaced(std::string text, const std::string& from, const std::string& to) {
    const size_t at = text.find(from);
    EXPECT_NE(at, std::string::npos) << from;
    if (at != std::string::npos) {
        text.replace(at, from.size(), to);
    }
    return text;
}

// run
// How many pixels are lit on row `y` of a frame: one buffer's size.
int run(const uint8_t* frame, int y) {
    const int width = getDisplayWidth();
    int lit = 0;
    for (int x = 0; x < width; ++x) {
        lit += (frame[(y / 8) * width + x] >> (y % 8)) & 1;
    }
    return lit;
}

// frame_of
// Applies a scene and renders it once.
const uint8_t* frame_of(const std::string& scene) {
    EXPECT_TRUE(applyScene(scene.c_str())) << getLastError();
    return renderFrame(0);
}

}  // namespace

TEST(BufferBridge, EachInstanceIsSizedFromItsOwnProps) {
    const uint8_t* frame = frame_of(scene_text());
    EXPECT_EQ(run(frame, 0), 36);  // wide: cols 12 × lines 3
    EXPECT_EQ(run(frame, 1), 8);   // wide: the literal 8
    EXPECT_EQ(run(frame, 4), 8);   // plain: the defaults 4 × 2
    EXPECT_EQ(run(frame, 5), 8);
    teardown();
}

TEST(BufferBridge, AChangedFactorPropGivesTheNewSize) {
    const std::string scene = replaced(scene_text(), "\"value\": 12", "\"value\": 20");
    const uint8_t* frame = frame_of(scene);
    EXPECT_EQ(run(frame, 0), 60);  // 20 × 3
    EXPECT_EQ(run(frame, 1), 8);   // named by no changed factor
    teardown();
}

TEST(BufferBridge, ABufferOfNoBytesIsAttachedNothing) {
    const std::string scene = replaced(scene_text(), "\"value\": 3", "\"value\": 0");
    const uint8_t* frame = frame_of(scene);
    EXPECT_EQ(run(frame, 0), 0);
    EXPECT_EQ(run(frame, 1), 8);
    teardown();
}
