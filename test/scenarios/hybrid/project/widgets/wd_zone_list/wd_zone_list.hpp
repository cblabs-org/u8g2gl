// wd_zone_list.hpp: the class of <wd_zone_list>, Larkspur's greenhouse zones.
// Its <view> is a header and three row slots of a name and a temperature. The
// class shows the zones it is given, three at a time, laid out in the
// instance's columns, and turns to the next three each time the header's
// dwell ends.
#ifndef WD_ZONE_LIST_HPP
#define WD_ZONE_LIST_HPP

#include <cstddef>
#include <cstdint>

#include "binding/u8g2gl_rows.h"
#include "../../generated/wd_zone_list_view.hpp"

class wd_zone_list : public wd_zone_list_view {
public:
    /** Rows of the view: three slots. */
    static constexpr size_t kSlots = 3;
    /** Columns of a slot: the name, then the temperature. */
    static constexpr size_t kColumns = 2;

    // --- Its zones (<data name="zones">): begin(), add_zone() per zone, commit() ---
    void begin();
    bool add_zone(const char* name, const char* temp);
    void commit();
    void attach_rows(uint8_t data_index, const u8g2gl_rows& rows) override;

    // --- Its columns (<column>): one call per column, left to right ---
    bool add_column(int32_t width, u8g2gl_align_t align);

    void on_view_ready() override;

    /** Turns the page when the header's dwell ends. */
    bool on_child_event(u8g2gl_obj* source, u8g2gl_trigger_t event) override;

    /** The first zone shown. */
    size_t first_shown() const { return first_; }

private:
    struct column {
        int16_t width;
        u8g2gl_align_t align;
    };

    u8g2gl_label* slot(size_t row, size_t col) const;
    void lay_out();
    void show();

    u8g2gl_rows rows_{};
    size_t staged_ = 0;
    size_t count_ = 0;
    size_t first_ = 0;
    column columns_[kColumns] = {};
    size_t column_count_ = 0;
    bool ready_ = false;
};

#endif  // WD_ZONE_LIST_HPP
