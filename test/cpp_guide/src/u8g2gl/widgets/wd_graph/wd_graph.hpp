#ifndef WD_GRAPH_HPP
#define WD_GRAPH_HPP

#include "binding/u8g2gl_series.h"
#include "core/u8g2gl_obj.h"

class wd_graph : public u8g2gl_obj {
public:
    void set_highest(int32_t highest);
    bool bind_readings(u8g2gl_series_base* readings);
    void render(U8G2& display) override;

private:
    static void on_readings(void* binding);

    u8g2gl_series_base* readings_ = nullptr;
    int32_t highest_ = 100;
};

#endif
