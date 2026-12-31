#include <U8g2lib.h>
#include "wd_volume.hpp"

void wd_volume::set_level(int32_t level) {
    if (level < 0) level = 0;
    if (level > 10) level = 10;
    if (level == level_) return;
    level_ = level;
    mark_dirty();
}

bool wd_volume::on_adjust_input(u8g2gl_adjust_t what) {
    if (what == U8G2GL_ADJUST_START) return true;  // yes, it can be adjusted
    const int32_t before = level_;
    if (what == U8G2GL_ADJUST_UP) set_level(level_ + 1);
    if (what == U8G2GL_ADJUST_DOWN) set_level(level_ - 1);
    return level_ != before;  // true runs its value_changed events
}

void wd_volume::render(U8G2& display) {
    display.setDrawColor(1);
    display.drawFrame(get_x(), get_y(), get_width(), get_height());
    const int32_t filled = (get_width() - 4) * level_ / 10;
    if (filled > 0) {
        display.drawBox(get_x() + 2, get_y() + 2, filled, get_height() - 4);
    }
    if (is_focused() && !is_adjusting()) {  // selected, but next would leave it
        display.setDrawColor(2);
        display.drawBox(get_x(), get_y(), get_width(), get_height());
    }
}
