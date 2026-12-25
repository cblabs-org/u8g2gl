/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_binding_wide_cap.cpp
 *
 * Purpose: Pins that the per-object binding cap is enforced at its widest, 255
 *          (u8g2gl_set_binding_pool() takes a uint8_t). The count it is compared
 *          with once wrapped at 256, so a wide cap was silently never reached;
 *          this holds the widest one that can be asked for now.
 *
 * Description: Sets a pool of 320 slots with a cap of 255, so the cap, not the
 *              pool, is what is reached. A subject holds at most 255 observers,
 *              so the bindings are spread over two subjects. One object makes
 *              exactly the cap's bindings, and the next is refused, or stops
 *              with a message in a runtime compiled with U8G2GL_DEBUG.
 */
#include <gtest/gtest.h>
#include "core/u8g2gl_obj.h"

namespace {

constexpr int kWidestCap = 255;
constexpr size_t kSlots = 320;
static_assert(kSlots > kWidestCap, "the pool must outlast the cap");

u8g2gl_binding_slot s_pool[kSlots];

// Two subjects of 200 observers each: room for more bindings than the cap, so
// the cap, not a subject, is what stops the loop.
u8g2gl_subject_int_n<200> first;
u8g2gl_subject_int_n<200> second;

}  // namespace

TEST(BindingWideCap, TheWidestCapIsEnforced) {
    ASSERT_TRUE(u8g2gl_set_binding_pool(s_pool, kSlots, kWidestCap));
    u8g2gl_obj obj;
    for (int i = 0; i < kWidestCap; ++i) {
        ASSERT_TRUE(obj.bind_flag_if_eq(i % 2 == 0 ? &first : &second, 0, U8G2GL_FLAG_HIDDEN)) << "binding " << i;
    }
#ifndef U8G2GL_DEBUG
    EXPECT_FALSE(obj.bind_flag_if_eq(&second, 0, U8G2GL_FLAG_HIDDEN));
#else
    EXPECT_DEATH(obj.bind_flag_if_eq(&second, 0, U8G2GL_FLAG_HIDDEN), "per-object binding cap reached");
#endif
}
