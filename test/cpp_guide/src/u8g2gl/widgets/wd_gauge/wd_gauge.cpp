#include <U8g2lib.h>  // for the drawing calls
#include "wd_gauge.hpp"

void wd_gauge::set_level(int32_t level) {
    if (level < 0) level = 0;
    if (level > 100) level = 100;
    if (level == level_) return;
    level_ = level;
    mark_dirty();  // tells ui_handler() there is something new to draw
}

void wd_gauge::render(U8G2& display) {
    display.setDrawColor(1);
    display.drawFrame(get_x(), get_y(), get_width(), get_height());
    const int32_t filled = (get_width() - 4) * level_ / 100;
    if (filled > 0) {
        display.drawBox(get_x() + 2, get_y() + 2, filled, get_height() - 4);
    }
}
