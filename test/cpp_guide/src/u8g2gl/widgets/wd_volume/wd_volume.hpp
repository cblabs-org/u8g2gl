#ifndef WD_VOLUME_HPP
#define WD_VOLUME_HPP

#include "core/u8g2gl_obj.h"

class wd_volume : public u8g2gl_obj {
public:
    void set_level(int32_t level);          // 0 to 10
    int32_t get_level() const { return level_; }
    void render(U8G2& display) override;
    bool on_adjust_input(u8g2gl_adjust_t what) override;

private:
    int32_t level_ = 5;  // the default in the widget file
};

#endif
