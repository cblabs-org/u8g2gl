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
 * Purpose: Pins that the per-object binding cap is enforced when it is 256 or
 *          more. The count once lived in a uint8_t, which wrapped at 256, so a
 *          wide cap was silently never reached.
 *
 * Description: Built against a runtime compiled with
 *              U8G2GL_MAX_BINDINGS_PER_OBJ=300 and a built-in pool of 320
 *              slots, the pool these bindings are made in, since nothing sets
 *              one (§16). A subject holds at most 255
 *              observers, so the bindings are spread over two subjects. One
 *              object binds until the runtime refuses; exactly the cap must
 *              succeed.
 */
#include <gtest/gtest.h>
#include "u8g2gl/u8g2gl_config.h"
#include "u8g2gl/u8g2gl_obj.h"

static_assert(U8G2GL_MAX_BINDINGS_PER_OBJ == 300, "built for a cap of 300");
static_assert(U8G2GL_BUILTIN_BINDING_SLOTS > U8G2GL_MAX_BINDINGS_PER_OBJ, "the pool must outlast the cap");

namespace {

// Two subjects of 200 observers each: room for more bindings than the cap, so
// the cap, not a subject, is what stops the loop.
u8g2gl_subject_int_n<200> first;
u8g2gl_subject_int_n<200> second;

}  // namespace

TEST(BindingWideCap, TheCapIsEnforcedAbove255) {
    u8g2gl_obj obj;
    int granted = 0;
    while (granted <= U8G2GL_MAX_BINDINGS_PER_OBJ) {
        auto& subject = (granted % 2 == 0) ? first : second;
        if (!obj.bind_flag_if_eq(&subject, 0, U8G2GL_FLAG_HIDDEN)) {
            break;
        }
        ++granted;
    }
    EXPECT_EQ(granted, U8G2GL_MAX_BINDINGS_PER_OBJ);
}
