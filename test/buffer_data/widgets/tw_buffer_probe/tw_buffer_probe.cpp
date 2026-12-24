/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/buffer_data/widgets/tw_buffer_probe/tw_buffer_probe.cpp
 * Purpose: The buffer probe's class (design_spec §9.7): it keeps each block it
 *          is handed and draws its size, so the C++ suite and the Wasm test
 *          can see what generated init and the editor host attached.
 *
 * Implements:
 * - tw_buffer_probe: the probe
 *     - set_cols(), set_lines()
 *     - buffer_size(), buffer_bytes(), attach_count()
 *     - attach_buffer(), render() [u8g2gl_obj]
 */
#include "tw_buffer_probe.hpp"

#include <cstring>

#include "draw/u8g2gl_draw.h"

// The factors are recorded, not acted on: the size they give is the
// generator's and the host's to compute, and arrives through attach_buffer().
void tw_buffer_probe::set_cols(int32_t cols) {
    cols_ = cols;
}

void tw_buffer_probe::set_lines(int32_t lines) {
    lines_ = lines;
}

size_t tw_buffer_probe::buffer_size(uint8_t index) const {
    return index < TW_BUFFER_PROBE_BUFFERS ? sizes_[index] : 0;
}

const uint8_t* tw_buffer_probe::buffer_bytes(uint8_t index) const {
    return index < TW_BUFFER_PROBE_BUFFERS ? bytes_[index] : nullptr;
}

uint8_t tw_buffer_probe::attach_count() const {
    return attach_count_;
}

// tw_buffer_probe::attach_buffer
// Keeps the block and writes every byte of it, so a block shorter than its
// stated size is an out-of-bounds write the sanitiser and the Wasm runtime
// would see. An index the manifest does not declare is ignored.
//   buffer_index — the <buffer>'s declaration index
//   bytes, size  — the block
void tw_buffer_probe::attach_buffer(uint8_t buffer_index, uint8_t* bytes, size_t size) {
    ++attach_count_;
    if (buffer_index >= TW_BUFFER_PROBE_BUFFERS) {
        return;
    }
    bytes_[buffer_index] = bytes;
    sizes_[buffer_index] = size;
    std::memset(bytes, 0xA0 + buffer_index, size);
    mark_dirty();
}

// tw_buffer_probe::render
// One row per buffer, its size in lit pixels from the box's left edge. The
// framework's clip keeps a size wider than the box inside it.
//   display — the U8G2 instance
void tw_buffer_probe::render(U8G2& display) {
    for (uint8_t i = 0; i < TW_BUFFER_PROBE_BUFFERS; ++i) {
        if (sizes_[i] > 0) {
            const int16_t length = sizes_[i] > 255 ? 255 : static_cast<int16_t>(sizes_[i]);
            u8g2gl_draw_hline(display, x_, static_cast<int16_t>(y_ + i), length);
        }
    }
}
