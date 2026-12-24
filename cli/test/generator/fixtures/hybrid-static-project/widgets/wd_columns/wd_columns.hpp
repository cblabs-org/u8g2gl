/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_columns/wd_columns.hpp
 * Purpose: The class of the layout + C++ widget <wd_columns>, which takes
 *          static children (design_spec §6.5): its <view> in wd_columns.xml
 *          is three labels, and this class keeps the columns an instance
 *          writes and lays the labels out from them. It is the fixture for
 *          `<element>` on a layout + C++ widget.
 * Description: init calls add_column() once per <column>, in document order,
 *              after the setters and before on_view_ready(). The labels are
 *              configured from their own XML in the same init step, after
 *              this class's calls, so the layout is applied in
 *              on_view_ready(), once everything is configured: each label at
 *              its column's x (the widget's left edge, then each earlier
 *              column's width and the gap) and width, with its column's
 *              alignment; a label with no column is hidden. The class
 *              records the order init reached it in (the view attached, its
 *              setter, its columns, on_view_ready()) and the columns it held
 *              when its view was ready, so the C++ suite can prove the
 *              columns are usable from on_view_ready() on.
 *
 * Exported Classes:
 * - wd_columns: Three cells side by side, laid out from the instance's columns
 *
 *     Its prop:
 *     - set_gap():              Pixels between one column and the next
 *
 *     Static child API (§6.5):
 *     - add_column():           One column, left to right
 *
 *     What it saw, for the C++ suite:
 *     - column_count():         The columns it holds
 *     - init_order():           The init calls it received, in order
 *     - columns_when_ready():   The columns it held when its view was ready
 *     - cell():                 One of its labels, read-only
 */
#ifndef WD_COLUMNS_HPP
#define WD_COLUMNS_HPP

#include <cstddef>
#include <cstdint>

#include "../../generated/wd_columns_view.hpp"

/**
 * @brief Three cells side by side, laid out from the instance's columns.
 */
class wd_columns : public wd_columns_view {
public:
    /** The columns it can hold: one per label in its view. */
    static constexpr size_t kMaxColumns = 3;

    // --- Its prop ---

    /**
     * @brief The setter of the `gap` prop: pixels between one column and the
     *        next, applied when the view is ready.
     * @param gap Pixels; a negative value is taken as 0.
     */
    void set_gap(int32_t gap);

    // --- Static child API (§6.5) ---

    /**
     * @brief Add one column, right of the last; called once per <column>.
     * @param width Its width in pixels; a negative value is taken as 0.
     * @param align How its label aligns its text.
     * @return false when it already holds kMaxColumns.
     */
    bool add_column(int32_t width, u8g2gl_align_t align);

    void on_view_ready() override;

    // --- What it saw, for the C++ suite ---

    /** @brief The columns it holds. */
    size_t column_count() const { return count_; }

    /**
     * @brief The init calls it received, in order: `V` the view was attached
     *        when its setter ran, `S` the setter, `C` a column, `Y`
     *        on_view_ready().
     */
    const char* init_order() const { return order_; }

    /** @brief The columns on_view_ready() saw, or 0 before it has run. */
    size_t columns_when_ready() const { return columns_when_ready_; }

    /**
     * @brief One of its labels, read-only.
     * @param index 0 to 2, left to right as the view writes them.
     * @return The label, or nullptr past the last or before the view is attached.
     */
    const u8g2gl_label* cell(size_t index) const;

private:
    /** One column as add_column() received it. */
    struct column {
        int16_t width;
        u8g2gl_align_t align;
    };

    // wd_columns::record
    // Appends one init call to order_, bounded; the first after `Y` starts
    // over, columns included.
    void record(char call);

    // wd_columns::cell_at
    // A label by its position in the view, or nullptr.
    u8g2gl_label* cell_at(size_t index) const;

    column columns_[kMaxColumns] = {};
    size_t count_ = 0;
    int16_t gap_ = 0;  // The manifest's default, which init does not restate.
    size_t columns_when_ready_ = 0;
    char order_[12] = {};
    uint8_t order_len_ = 0;
};

#endif  // WD_COLUMNS_HPP
