/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/buffer_data/widgets/tw_buffer_probe/tw_buffer_probe.hpp
 * Purpose: A test widget that proves `<buffer>` (design_spec §9.7) works for
 *          a class the framework knows nothing about, before any framework
 *          element uses it. It keeps each block it is handed, fills it so a
 *          test can see it is writable, and draws each block's size as a run
 *          of lit pixels, one row per buffer, so the canvas shows the size a
 *          host attached.
 *
 * Description: Two int props, `cols` and `lines`, which the manifest's `cells`
 *              buffer is sized by (their setters only record them), and a
 *              second, literal-sized `scratch` buffer. attach_buffer() records
 *              each block and its size and counts the calls.
 *
 * Exported Classes:
 * - tw_buffer_probe: the probe, extending u8g2gl_obj
 *     Configuration:
 *     - set_cols(), set_lines(): The cells buffer's factors; recorded only
 *     Inspection:
 *     - buffer_size():    The size attached at an index, or 0
 *     - buffer_bytes():   The block attached at an index, or nullptr
 *     - attach_count():   How many times attach_buffer() was called
 *     Lifecycle (overrides):
 *     - attach_buffer():  Keep the block, fill it with its index's pattern [u8g2gl_obj]
 *     - render():         One row of lit pixels per buffer, its size long [u8g2gl_obj]
 *
 * Exported Constants:
 * - TW_BUFFER_PROBE_BUFFERS: How many buffers the manifest declares
 */
#ifndef TW_BUFFER_PROBE_HPP
#define TW_BUFFER_PROBE_HPP

#include <cstddef>
#include <cstdint>
#include "core/u8g2gl_obj.h"

class U8G2;

/** @brief The buffers tw_buffer_probe's manifest declares: `cells`, then `scratch`. */
static constexpr uint8_t TW_BUFFER_PROBE_BUFFERS = 2;

/**
 * @brief A widget that records and draws the buffers it is handed (§9.7).
 */
class tw_buffer_probe : public u8g2gl_obj {
public:
    /** @brief Record the `cols` factor; the generator and host size by it. */
    void set_cols(int32_t cols);
    /** @brief Record the `lines` factor. */
    void set_lines(int32_t lines);

    /**
     * @brief The size attached at @p index.
     * @return 0 when none has been attached there, or the index is out of range.
     */
    size_t buffer_size(uint8_t index) const;

    /**
     * @brief The block attached at @p index.
     * @return nullptr when none has been attached there.
     */
    const uint8_t* buffer_bytes(uint8_t index) const;

    /** @brief How many times attach_buffer() has been called, for every index. */
    uint8_t attach_count() const;

    /**
     * @brief Keep the block and fill it with `0xA0 + buffer_index`, so a test
     *        can see the probe wrote all of it. Marks the frame dirty.
     */
    void attach_buffer(uint8_t buffer_index, uint8_t* bytes, size_t size) override;

    /**
     * @brief Draw buffer `i`'s size as a horizontal run of that many pixels on
     *        row `y + i`, clipped to the box as every render is.
     */
    void render(U8G2& display) override;

private:
    uint8_t* bytes_[TW_BUFFER_PROBE_BUFFERS] = {nullptr, nullptr};  ///< Each block, or nullptr
    size_t sizes_[TW_BUFFER_PROBE_BUFFERS] = {0, 0};               ///< Each block's length
    int32_t cols_ = 4;                                              ///< As last set
    int32_t lines_ = 2;                                             ///< As last set
    uint8_t attach_count_ = 0;                                      ///< Calls to attach_buffer()
};

#endif // TW_BUFFER_PROBE_HPP
