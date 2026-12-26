#ifndef WD_GAUGE_HPP
#define WD_GAUGE_HPP

#include "core/u8g2gl_obj.h"

class wd_gauge : public u8g2gl_obj {
public:
    void set_level(int32_t level);          // 0 to 100
    void render(U8G2& display) override;    // draws it

private:
    int32_t level_ = 0;
};

#endif
