/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/list/u8g2gl_row_list.h
 *
 * Purpose: A list whose rows the sketch adds while it runs, such as the
 *          networks it found. The class a list compiles to when it reserves
 *          rows; one with written options is a plain u8g2gl_list.
 *
 * Description: The u8g2gl_row_list class: begin(), add_row() for each row and
 *              commit(), over storage the generator sized (§9.2)
 *
 * Exported Classes:
 * - u8g2gl_row_list: A u8g2gl_list filled by the sketch
 *
 *     Rows:
 *     - set_rows(), set_max_len(): Read by the generator; nothing to store
 *     - begin(), add_row(), commit(): Fill it, or fill it again
 *     - attach_rows(): Receive the generated storage [u8g2gl_obj]
 */
#ifndef U8G2GL_ROW_LIST_H
#define U8G2GL_ROW_LIST_H

#include <cstdint>
#include "binding/u8g2gl_rows.h"
#include "widgets/list/u8g2gl_list.h"

/**
 * @brief A u8g2gl_list whose rows the sketch adds.
 *
 * With storage for rows, written options are not drawn; without any, it is a
 * u8g2gl_list. Filling it again with fewer rows moves a
 * highlight past the last one onto it, and never changes the value.
 */
class u8g2gl_row_list : public u8g2gl_list {
public:
    /** @brief A list with no rows. */
    u8g2gl_row_list();

    /**
     * @brief The most rows the list holds. The generator reads it to size the
     *        storage attach_rows() hands over; there is nothing to store.
     * @param rows How many rows.
     */
    void set_rows(uint16_t rows);

    /**
     * @brief The most bytes of text a row holds, for the generator as set_rows().
     * @param bytes How many bytes, the terminator not counted.
     */
    void set_max_len(uint8_t bytes);

    /**
     * @brief Start again from no rows. The new ones are written over the old, so
     *        fill the list in one go, up to commit(), with no frame between.
     */
    void begin();

    /**
     * @brief Add one row after the last.
     * @param text Its text, copied and cut to the row's length; nullptr is "".
     * @return false when the list is full, and the row is left out.
     */
    bool add_row(const char* text);

    /** @brief Show the rows added since begin(), and mark the frame dirty. */
    void commit();

    /**
     * @brief Receive the rows' storage. It starts empty.
     * @param data_index 0: the list has one `<data>`.
     * @param rows       The view over the storage.
     */
    void attach_rows(uint8_t data_index, const u8g2gl_rows& rows) override;

protected:
    /** @brief How many rows were committed, or written options without storage. */
    uint16_t count() const override;

    /**
     * @brief One row's text, where it is stored.
     * @param index  Which row.
     * @param buffer Used only for a written option.
     */
    const char* option_text(uint16_t index, char* buffer) const override;

private:
    u8g2gl_rows rows_;     ///< The generated storage
    uint16_t added_ = 0;   ///< Rows added since begin()
    uint16_t count_ = 0;   ///< Rows shown
};

#endif  // U8G2GL_ROW_LIST_H
