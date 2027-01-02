/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/u8g2gl_orientation.h
 *
 * Purpose: Which way an element runs, for every element that can stand upright.
 *
 * Description: One enumeration, in a file of its own so that a battery does not
 *              need the slider.
 *
 * Exported Types:
 * - u8g2gl_orientation_t: Across or upright
 */
#ifndef U8G2GL_ORIENTATION_H
#define U8G2GL_ORIENTATION_H

#include <cstdint>

/**
 * @brief Which way an element runs.
 *
 * Enumerator spelling matches the manifests'
 * `emit="U8G2GL_ORIENTATION_{VALUE^^}"`.
 */
enum u8g2gl_orientation_t : uint8_t {
    U8G2GL_ORIENTATION_HORIZONTAL = 0,  ///< Lowest at the left. Default.
    U8G2GL_ORIENTATION_VERTICAL,        ///< Lowest at the bottom
};

#endif // U8G2GL_ORIENTATION_H
