/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_buffer_fixture.cpp
 *
 * Purpose: Instance buffers (`<buffer>`, design_spec §9.7) end to end in a
 *          firmware build: test/buffer_data's committed generated units,
 *          compiled with its test widget's class, must hand each instance a
 *          block of the size its own props give, through attach_buffer(),
 *          after its setters and before any binding, and §18's figure must be
 *          the size the compiler allocated.
 *
 * Description: The generated screen unit is #included, as
 *              test_storage_sizeof.cpp includes its, so its `static` arrays
 *              are in scope for sizeof. The figures, 36 and 8 bytes for `wide`
 *              (cols 12 × lines 3, and the literal 8) and 8 and 8 for `plain`
 *              (the defaults 4 × 2), are the ones cli/test/generator/
 *              buffer-fixture.test.ts asserts the report states, so the two
 *              tests hold the report and the arrays to one number.
 */
#include <gtest/gtest.h>

#include <cstddef>
#include <cstdint>

// The generated unit itself, so its static arrays are visible to sizeof.
#include "ui_screen_board.cpp"

namespace {

static_assert(sizeof(ui_buffer_wide_cells) == 36, "wide's cells are not cols 12 × lines 3");
static_assert(sizeof(ui_buffer_wide_scratch) == 8, "wide's scratch is not the literal 8");
static_assert(sizeof(ui_buffer_plain_cells) == 8, "plain's cells are not the defaults 4 × 2");
static_assert(sizeof(ui_buffer_plain_scratch) == 8, "plain's scratch is not the literal 8");

class BufferFixture : public ::testing::Test {
protected:
    static void SetUpTestSuite() {
        static bool initialised = false;
        if (!initialised) {
            ui_init();
            initialised = true;
        }
    }
};

}  // namespace

TEST_F(BufferFixture, EachInstanceIsHandedItsOwnArrayOnceAtInit) {
    EXPECT_EQ(ui_board_wide.attach_count(), 2);
    EXPECT_EQ(ui_board_plain.attach_count(), 2);
    EXPECT_EQ(ui_board_wide.buffer_bytes(0), ui_buffer_wide_cells);
    EXPECT_EQ(ui_board_wide.buffer_bytes(1), ui_buffer_wide_scratch);
    EXPECT_EQ(ui_board_plain.buffer_bytes(0), ui_buffer_plain_cells);
    EXPECT_EQ(ui_board_plain.buffer_bytes(1), ui_buffer_plain_scratch);
}

TEST_F(BufferFixture, EachSizeIsTheProductOfItsInstancesFactors) {
    EXPECT_EQ(ui_board_wide.buffer_size(0), 36u);
    EXPECT_EQ(ui_board_wide.buffer_size(1), 8u);
    EXPECT_EQ(ui_board_plain.buffer_size(0), 8u);
    EXPECT_EQ(ui_board_plain.buffer_size(1), 8u);
}

TEST_F(BufferFixture, TheWidgetMayWriteEveryByteItIsHanded) {
    for (size_t i = 0; i < sizeof(ui_buffer_wide_cells); ++i) {
        ASSERT_EQ(ui_buffer_wide_cells[i], 0xA0) << i;
    }
    for (size_t i = 0; i < sizeof(ui_buffer_plain_scratch); ++i) {
        ASSERT_EQ(ui_buffer_plain_scratch[i], 0xA1) << i;
    }
}

TEST_F(BufferFixture, EveryArrayIsAlignedTo4) {
    EXPECT_EQ(reinterpret_cast<uintptr_t>(ui_buffer_wide_cells) % 4, 0u);
    EXPECT_EQ(reinterpret_cast<uintptr_t>(ui_buffer_wide_scratch) % 4, 0u);
    EXPECT_EQ(reinterpret_cast<uintptr_t>(ui_buffer_plain_cells) % 4, 0u);
    EXPECT_EQ(reinterpret_cast<uintptr_t>(ui_buffer_plain_scratch) % 4, 0u);
}

TEST(BufferBase, TheBaseObjectIgnoresABlock) {
    u8g2gl_obj obj;
    uint8_t block[4] = {1, 2, 3, 4};
    obj.attach_buffer(0, block, sizeof(block));
    // The default neither writes the block nor keeps it.
    EXPECT_EQ(block[0], 1);
    EXPECT_EQ(block[3], 4);
}
