/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/list/u8g2gl_row_list.cpp
 *
 * Purpose: Implements the list a sketch fills.
 *
 * Description: The rows are written in the storage they are drawn from, so
 *              begin() to commit() belongs in one call of the sketch, with no
 *              frame drawn between
 *
 * Implements:
 * - u8g2gl_row_list: set_rows(), set_max_len(), begin(), add_row(), commit()
 * - u8g2gl_row_list: attach_rows() [u8g2gl_obj]
 * - u8g2gl_row_list: count(), option_text() [u8g2gl_choice]
 */
#include "widgets/list/u8g2gl_row_list.h"

// u8g2gl_row_list
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_row_list::u8g2gl_row_list() = default;

void u8g2gl_row_list::set_rows(uint16_t /*rows*/) {
}

void u8g2gl_row_list::set_max_len(uint8_t /*bytes*/) {
}

void u8g2gl_row_list::begin() {
    added_ = 0;
}

// u8g2gl_row_list::add_row
//   text — the row's text, or nullptr for an empty one
bool u8g2gl_row_list::add_row(const char* text) {
    if (!rows_.set_string(added_, 0, text)) {
        return false;
    }
    ++added_;
    return true;
}

void u8g2gl_row_list::commit() {
    count_ = added_;
    keep_highlight_inside();
    mark_dirty();
}

// u8g2gl_row_list::attach_rows
//   data_index — the `<data>`'s index; this list has one
//   rows       — the generated storage
void u8g2gl_row_list::attach_rows(uint8_t data_index, const u8g2gl_rows& rows) {
    if (data_index != 0) {
        return;
    }
    rows_ = rows;
    begin();
    commit();
}

// u8g2gl_row_list::count
// With no storage it is a plain list: the designer builds every list as this
// class, so that `rows` can be set while it runs.
uint16_t u8g2gl_row_list::count() const {
    return rows_.capacity() == 0 ? u8g2gl_list::count() : count_;
}

// u8g2gl_row_list::option_text
//   index  — which row
//   buffer — U8G2GL_OPTION_TEXT_SIZE bytes, for a written option
const char* u8g2gl_row_list::option_text(uint16_t index, char* buffer) const {
    return rows_.capacity() == 0 ? u8g2gl_list::option_text(index, buffer) : rows_.get_string(index, 0);
}
