/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: wasm/sample_clock.h
 * Purpose: The one rule both Wasm hosts use to move a time subject while a
 *          design is shown (ui_spec §11.1). A time subject's sample value is
 *          the time at t = 0, and it advances with elapsed time, as an
 *          application setting it from an RTC would. The editor bridge applies
 *          it to the live canvas and the test-run harness to the firmware
 *          target, so Run compares two frames computed by the same rule rather
 *          than by two that could drift apart.
 *
 * Description: A pure function of the sample and the elapsed milliseconds.
 *              Each host owns its own t: the bridge counts it from the first
 *              frame after a scene, screen or sample apply, the harness from
 *              boot. Like the hosts, this is editor-side plumbing and never
 *              part of firmware.
 *
 * Exported Functions:
 * - u8g2gl_sample_time_at(): A time subject's value at t, from its sample
 */
#ifndef U8G2GL_WASM_SAMPLE_CLOCK_H
#define U8G2GL_WASM_SAMPLE_CLOCK_H

#include <cstdint>

#include "u8g2gl/u8g2gl_types.h"

/**
 * @brief A time subject's value at t, given its value at t = 0.
 *
 * `sample + floor(elapsed_ms / 1000)`, in the subject's own unit (seconds), so
 * it changes once a second, on the second boundary of t. A sample of
 * U8G2GL_TIME_UNKNOWN stays unknown: the time a host does not know does not
 * become known by waiting.
 *
 * @param sample_secs The subject's value at t = 0: the sample set's value, or
 *                    the subject's initial value with no set.
 * @param elapsed_ms  t, in milliseconds.
 * @return The subject's value at t. Wraps as uint32_t arithmetic does.
 */
inline uint32_t u8g2gl_sample_time_at(uint32_t sample_secs, uint32_t elapsed_ms) {
    if (sample_secs == U8G2GL_TIME_UNKNOWN) {
        return sample_secs;
    }
    return sample_secs + elapsed_ms / 1000u;
}

#endif  // U8G2GL_WASM_SAMPLE_CLOCK_H
