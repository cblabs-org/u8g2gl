/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/compatibility/widgets/wd_probe/wd_probe.cpp
 *
 * Purpose: Uses each protected name a widget class may use, by calling it.
 *
 * Description: The drawing, the rows and the binding of wd_probe. See the
 *              header for why it exists.
 *
 * Implements:
 * - wd_probe: every function its header declares
 */
#include "wd_probe.hpp"

#include <U8g2lib.h>

#include "core/u8g2gl_core.h"
#include "draw/u8g2gl_draw.h"

static constexpr uint8_t kLabel = 0;
static constexpr uint8_t kAmount = 1;

void wd_probe::set_step(int32_t step) {
    step_ = step;
    mark_dirty();
}

// ─── A binding of its own ───────────────────────────────────────────────────

bool wd_probe::bind_level(u8g2gl_subject_int_base* subject) {
    return add_value_binding(subject, U8G2GL_SUBJECT_INT, &wd_probe::on_level_changed);
}

// wd_probe::on_level_changed
//   binding — the handle, which gives back this widget and its subject
void wd_probe::on_level_changed(void* binding) {
    auto* probe = static_cast<wd_probe*>(binding_object(binding));
    auto* subject = static_cast<u8g2gl_subject_int_base*>(binding_subject(binding));
    if (probe == nullptr || subject == nullptr) {
        return;
    }
    probe->level_ = subject->get();
    probe->mark_dirty();
    probe->offer_child_event(U8G2GL_TRIGGER_VALUE_CHANGED);
}

bool wd_probe::has_level_subject() const {
    return bound_value_subject(&wd_probe::on_level_changed) != nullptr;
}

// ─── Rows and a buffer ──────────────────────────────────────────────────────

void wd_probe::attach_rows(uint8_t data_index, const u8g2gl_rows& rows) {
    if (data_index == 0) {
        rows_ = rows;
    }
}

void wd_probe::attach_buffer(uint8_t buffer_index, uint8_t* bytes, size_t size) {
    if (buffer_index == 0) {
        buffer_ = bytes;
        buffer_size_ = size;
    }
}

void wd_probe::begin() {
    staged_ = 0;
}

bool wd_probe::add_item(const char* label, int32_t amount) {
    if (staged_ >= rows_.capacity()) {
        return false;
    }
    rows_.set_string(staged_, kLabel, label);
    rows_.set_int(staged_, kAmount, amount);
    ++staged_;
    return true;
}

void wd_probe::commit() {
    count_ = staged_;
    total_ = 0;
    for (size_t row = 0; row < count_; ++row) {
        total_ += rows_.get_int(row, kAmount);
    }
    if (buffer_size_ > 0) {
        buffer_[0] = static_cast<uint8_t>(count_);
    }
    mark_dirty();
}

const char* wd_probe::row_label(size_t row) const {
    return row < count_ ? rows_.get_string(row, kLabel) : nullptr;
}

// ─── What the framework calls ───────────────────────────────────────────────

uint32_t wd_probe::tick(uint32_t now_ms) {
    ++calls_.ticks;
    return u8g2gl_obj::tick(now_ms);
}

// wd_probe::render
// The words, or the inverted box with them, and a bar of the level's length.
//   display — the U8G2 instance
void wd_probe::render(U8G2& display) {
    // --- Step 1: The box, inverted while focused ---
    ++calls_.renders;
    const u8g2gl_style style = get_resolved_style();
    display.setDrawColor(begin_inverted_box(display, style));
    if (!draws_inverted(style)) {
        display.drawFrame(x_, y_, w_, h_);
    }

    // --- Step 2: The words ---
    char buffer[U8G2GL_BOUND_TEXT_BUFFER_SIZE];
    const char* text = bound_text(buffer, sizeof(buffer));
    if (style.font != nullptr && text != nullptr) {
        display.setFont(style.font);
        display.drawUTF8(x_ + 2, y_ + 10, text);
    }

    // --- Step 3: The bar, inside a clip of its own ---
    u8g2gl_nested_clip inside(display, {x_, y_, w_, h_});
    if (inside.drawable()) {
        u8g2gl_draw_hline(display, x_, static_cast<int16_t>(y_ + h_ - 2),
                          static_cast<int16_t>(level_ * step_ / 4));
    }
}

void wd_probe::render_animation_update(U8G2& display, uint32_t now_ms) {
    ++calls_.updates;
    u8g2gl_obj::render_animation_update(display, now_ms);
}

bool wd_probe::draws_own_outline() const {
    return true;
}

bool wd_probe::on_child_event(u8g2gl_obj* source, u8g2gl_trigger_t event) {
    return u8g2gl_obj::on_child_event(source, event);
}

bool wd_probe::on_press_input() {
    ++calls_.presses;
    return false;
}

void wd_probe::on_text_binding_changed() {
    ++calls_.texts;
    mark_dirty();
}

void wd_probe::on_size_changed() {
    ++calls_.sizes;
}

void wd_probe::on_font_changed() {
    ++calls_.fonts;
}
