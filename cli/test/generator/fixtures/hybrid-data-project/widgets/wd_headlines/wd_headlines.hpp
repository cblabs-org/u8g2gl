/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: widgets/wd_headlines/wd_headlines.hpp
 * Purpose: The class of the layout + C++ widget <wd_headlines>, which takes
 *          run-time data (design_spec §6.5): its <view> in wd_headlines.xml is
 *          one label, and this class keeps the headlines an application (or
 *          the designer's sample set) fills, in the storage the generator
 *          hands it through attach_rows(), and shows one of them in that
 *          label. It is the fixture for `<data>` on a layout + C++ widget.
 * Description: The ingestion API is §9.2's: begin(), add_headline() once per
 *              row, commit(). The shown headline is a row of the storage,
 *              which the label points at, never copies; a commit that rewrites
 *              that row in place tells the label through refresh_text().
 *              The class records the order init reached it in (the view
 *              attached, its setter, its rows, on_view_ready()) and the
 *              capacity it saw when its view was ready, so the C++ suite can
 *              prove the rows are usable from on_view_ready() on.
 *
 * Exported Classes:
 * - wd_headlines: One headline at a time, from rows the application fills
 *
 *     Its prop:
 *     - set_start_index():      The headline shown first
 *
 *     Data ingestion API (§9.2):
 *     - begin():                Start a batch
 *     - add_headline():         Stage one headline
 *     - commit():               Publish the batch and show the headline
 *     - attach_rows():          (override) Keep the view over the storage
 *
 *     What it saw, for the C++ suite:
 *     - init_order():           The init calls it received, in order
 *     - capacity_when_ready():  The rows it could hold when its view was ready
 *     - line_element():         Its label, read-only
 */
#ifndef WD_HEADLINES_HPP
#define WD_HEADLINES_HPP

#include <cstddef>
#include <cstdint>

#include "binding/u8g2gl_rows.h"
#include "../../generated/wd_headlines_view.hpp"

/**
 * @brief One headline at a time, from rows the application fills.
 */
class wd_headlines : public wd_headlines_view {
public:
    // --- Its prop ---

    /**
     * @brief The setter of the `start_index` prop: the headline shown first,
     *        wrapped round the committed count.
     * @param start_index A headline's position, from 0.
     */
    void set_start_index(int32_t start_index);

    // --- Data ingestion API (§9.2) ---

    /** @brief Start a batch: the next add_headline() writes the first row. */
    void begin();

    /**
     * @brief Stage one headline in the next row.
     * @param text The headline; longer than the row's 20 characters, it is cut.
     * @return false when the storage is full, or none is attached.
     */
    bool add_headline(const char* text);

    /** @brief Publish the staged headlines and show the one at start_index. */
    void commit();

    /** @brief The committed headlines. */
    size_t headline_count() const { return count_; }
    /** @brief The rows the attached storage holds; 0 with none attached. */
    size_t capacity() const { return rows_.capacity(); }
    /** @brief The committed headline at `index`, or nullptr past the count. */
    const char* headline(size_t index) const;

    /**
     * @brief Keep the view over this instance's storage (§9.2).
     * @param data_index The <data>'s declaration index; this widget has one.
     * @param rows       The generated storage.
     */
    void attach_rows(uint8_t data_index, const u8g2gl_rows& rows) override;

    void on_view_ready() override;

    // --- What it saw, for the C++ suite ---

    /**
     * @brief The init calls it received, in order: `V` the view was attached
     *        when its setter ran, `S` the setter, `R` the rows, `Y`
     *        on_view_ready().
     */
    const char* init_order() const { return order_; }
    /** @brief The capacity on_view_ready() saw, or 0 before it has run. */
    size_t capacity_when_ready() const { return capacity_when_ready_; }
    /** @brief The `line` member: the label the headline is shown in. */
    const u8g2gl_label* line_element() const { return line; }

private:
    // wd_headlines::record
    // Appends one init call to order_, bounded; the first after `Y` starts over.
    void record(char call);

    // wd_headlines::show
    // Points the label at the headline at start_index, or at nothing.
    void show();

    u8g2gl_rows rows_{};
    size_t staged_ = 0;
    size_t count_ = 0;
    int32_t start_index_ = 0;  // The manifest's default, which init does not restate.
    size_t capacity_when_ready_ = 0;
    char order_[8] = {};
    uint8_t order_len_ = 0;
};

#endif  // WD_HEADLINES_HPP
