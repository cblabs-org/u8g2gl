/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/compatibility/widgets/wd_probe/wd_probe.hpp
 *
 * Purpose: A widget class that uses everything one may use: each function it
 *          can override (wd_panel has the one a layout's class adds), and each
 *          protected name that docs/reference/customising-with-cpp.md lists. A
 *          runtime that drops one, renames it or changes what it takes does
 *          not compile this.
 *
 * Description: Draws its words and a bar. Holds rows and a buffer the generator
 *              sizes, and has a binding of its own. It counts the calls the
 *              framework makes, for test/test_compatibility.cpp to read.
 *
 * Exported Types:
 * - wd_probe_calls: how often the framework called each override
 *
 * Exported Classes:
 * - wd_probe: set_capacity(), set_step(), bind_level(), begin(), add_item(), commit(), level(),
 *             total(), row_label(), buffer_size(), calls(), and every override
 */
#ifndef WD_PROBE_HPP
#define WD_PROBE_HPP

#include <cstddef>
#include <cstdint>

#include "binding/u8g2gl_rows.h"
#include "core/u8g2gl_obj.h"

/** @brief How often the framework has called each override. */
struct wd_probe_calls {
    int ticks = 0;
    int renders = 0;
    int updates = 0;
    int presses = 0;
    int texts = 0;
    int sizes = 0;
    int fonts = 0;
};

/** @brief A widget that uses everything a widget class may use. */
class wd_probe : public u8g2gl_obj {
public:
    // --- Its design's names ---
    void set_capacity(int32_t) {}                      ///< @brief The `capacity` prop's: the rows bring it.
    void set_step(int32_t step);                       ///< @brief The `step` prop's setter.
    bool bind_level(u8g2gl_subject_int_base* subject);  ///< @brief The `bind_level` binding's.

    // --- Its rows (§9.2) ---
    void begin();                                      ///< @brief Start a batch.
    bool add_item(const char* label, int32_t amount);  ///< @brief One row; false when full.
    void commit();                                     ///< @brief Show the batch.

    // --- What it holds, for the test ---
    int32_t level() const { return level_; }                         ///< @brief The bound value, as last heard.
    int32_t total() const { return total_; }                         ///< @brief The committed rows' amounts, summed.
    const char* row_label(size_t row) const;                         ///< @brief One row's words.
    size_t buffer_size() const { return buffer_size_; }              ///< @brief The `scratch` buffer's bytes.
    const wd_probe_calls& calls() const { return calls_; }           ///< @brief The framework's calls.
    bool has_level_subject() const;                                  ///< @brief Whether bind_level() is bound.

    // --- Every function a widget may override ---
    uint32_t tick(uint32_t now_ms) override;
    void render(U8G2& display) override;
    void render_animation_update(U8G2& display, uint32_t now_ms) override;
    bool draws_own_outline() const override;
    void attach_rows(uint8_t data_index, const u8g2gl_rows& rows) override;
    void attach_buffer(uint8_t buffer_index, uint8_t* bytes, size_t size) override;
    bool on_child_event(u8g2gl_obj* source, u8g2gl_trigger_t event) override;
    bool on_press_input() override;

protected:
    void on_text_binding_changed() override;
    void on_size_changed() override;
    void on_font_changed() override;

private:
    // wd_probe::on_level_changed
    // The observer behind bind_level().
    static void on_level_changed(void* binding);

    u8g2gl_rows rows_{};
    uint8_t* buffer_ = nullptr;
    size_t buffer_size_ = 0;
    size_t staged_ = 0;
    size_t count_ = 0;
    int32_t level_ = 0;
    int32_t total_ = 0;
    int32_t step_ = 1;
    wd_probe_calls calls_{};
};

#endif  // WD_PROBE_HPP
