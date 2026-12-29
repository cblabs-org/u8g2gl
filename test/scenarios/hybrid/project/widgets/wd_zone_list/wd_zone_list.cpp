// wd_zone_list.cpp: how <wd_zone_list> lays out and pages its zones.
#include "wd_zone_list.hpp"

/** A zone row's fields, as <data name="zones"> declares them. */
static constexpr uint8_t kName = 0;
static constexpr uint8_t kTemp = 1;

/** One style per alignment, in the enum's order: constants, so they stay in flash. */
static constexpr u8g2gl_style kAligned[] = {
    u8g2gl_style().with_align(U8G2GL_ALIGN_LEFT),
    u8g2gl_style().with_align(U8G2GL_ALIGN_CENTER),
    u8g2gl_style().with_align(U8G2GL_ALIGN_RIGHT),
};

void wd_zone_list::begin() {
    staged_ = 0;
}

bool wd_zone_list::add_zone(const char* name, const char* temp) {
    if (staged_ >= rows_.capacity()) {
        return false;
    }
    rows_.set_string(staged_, kName, name != nullptr ? name : "");
    rows_.set_string(staged_, kTemp, temp != nullptr ? temp : "");
    ++staged_;
    return true;
}

void wd_zone_list::commit() {
    count_ = staged_;
    first_ = 0;
    show();
}

void wd_zone_list::attach_rows(uint8_t data_index, const u8g2gl_rows& rows) {
    if (data_index != 0) {
        return;
    }
    rows_ = rows;
    staged_ = 0;
    count_ = 0;
    first_ = 0;
}

bool wd_zone_list::add_column(int32_t width, u8g2gl_align_t align) {
    if (column_count_ >= kColumns) {
        return false;
    }
    columns_[column_count_++] = {static_cast<int16_t>(width < 0 ? 0 : width), align};
    return true;
}

// Init's last call: every slot is configured, so the columns and the zones
// can be applied.
void wd_zone_list::on_view_ready() {
    ready_ = true;
    lay_out();
    show();
}

// The header's dwell has ended: the next three zones, or the first again.
bool wd_zone_list::on_child_event(u8g2gl_obj* source, u8g2gl_trigger_t event) {
    if (source != label_1 || event != U8G2GL_TRIGGER_SCROLL_CYCLE) {
        return false;
    }
    if (count_ > kSlots) {
        first_ += kSlots;
        if (first_ >= count_) {
            first_ = 0;
        }
        show();
    }
    return true;
}

u8g2gl_label* wd_zone_list::slot(size_t row, size_t col) const {
    u8g2gl_label* const slots[kSlots][kColumns] = {
        {label_2, label_3},
        {label_4, label_5},
        {label_6, label_7},
    };
    return row < kSlots && col < kColumns ? slots[row][col] : nullptr;
}

// Each slot's labels side by side in the instance's columns, from the
// widget's left edge; with no columns, the view's own layout stands.
void wd_zone_list::lay_out() {
    for (size_t row = 0; row < kSlots; ++row) {
        int16_t x = get_x();
        for (size_t col = 0; col < column_count_; ++col) {
            u8g2gl_label* label = slot(row, col);
            if (label == nullptr) {
                continue;
            }
            label->set_x(x);
            label->set_width(columns_[col].width);
            label->apply_style(kAligned[columns_[col].align]);
            x = static_cast<int16_t>(x + columns_[col].width);
        }
    }
}

// The zones from first_ in the slots; a slot past the last zone is hidden.
void wd_zone_list::show() {
    if (!ready_) {
        return;
    }
    for (size_t row = 0; row < kSlots; ++row) {
        const size_t zone = first_ + row;
        const bool shown = zone < count_;
        for (size_t col = 0; col < kColumns; ++col) {
            u8g2gl_label* label = slot(row, col);
            if (label == nullptr) {
                continue;
            }
            label->set_hidden(!shown);
            if (shown) {
                label->set_text(rows_.get_string(zone, col == 0 ? kName : kTemp));
                label->refresh_text();  // the row is rewritten in place
            }
        }
    }
}
