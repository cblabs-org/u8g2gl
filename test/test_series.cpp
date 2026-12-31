/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_series.cpp
 *
 * Purpose: A series (u8g2gl_series.h) holds the newest readings of a stream and
 *          tells whatever draws them of every change, in the memory the budget
 *          report states for it.
 *
 * Description: Each type is driven for thousands of steps beside a plain list that
 *              does the same thing the slow way, and compared after each: values
 *              past both ends, missing readings, replacing with too few and too
 *              many, and clearing. The rest check what observers are told, and
 *              that an element bound to a series follows it and lets go.
 */
#include <gtest/gtest.h>

#include <algorithm>
#include <cstdint>
#include <limits>
#include <vector>

#include "binding/u8g2gl_series.h"
#include "core/u8g2gl_obj.h"

namespace {

// count_change
// Counts the times a series tells an observer.
//   user_data — the int to count in
void count_change(void* user_data) {
    ++*static_cast<int*>(user_data);
}

// expect_same
// Holds a series to a plain list, oldest first.
void expect_same(const u8g2gl_series_base& series, const std::vector<int32_t>& model) {
    ASSERT_EQ(series.get_count(), model.size());
    for (std::size_t i = 0; i < model.size(); ++i) {
        ASSERT_EQ(series.get(static_cast<uint16_t>(i)), model[i]) << "reading " << i;
    }
    ASSERT_EQ(series.get(static_cast<uint16_t>(model.size())), U8G2GL_NO_READING) << "past the newest";
}

// drive
// Adds, replaces and clears a series of T beside a plain list that does the same.
template<typename T, uint16_t Length>
void drive() {
    static u8g2gl_series_n<T, Length, 1> series;
    ASSERT_EQ(series.get_length(), Length);
    constexpr bool can_miss = std::numeric_limits<T>::min() != 0;
    constexpr int64_t highest = std::numeric_limits<T>::max();
    constexpr int64_t lowest = can_miss ? -highest : 0;

    std::vector<int32_t> model;
    uint32_t noise = 7;
    for (int step = 0; step < 4000; ++step) {
        // --- Step 1: One reading, of any size, and now and then a missing one ---
        noise = noise * 1664525u + 1013904223u;
        const int32_t value = step % 9 == 0 ? U8G2GL_NO_READING : static_cast<int32_t>(noise) >> (step % 28);
        series.add(value);
        if (value != U8G2GL_NO_READING) {
            model.push_back(static_cast<int32_t>(std::clamp<int64_t>(value, lowest, highest)));
        } else if (can_miss) {
            model.push_back(U8G2GL_NO_READING);
        }
        if (model.size() > Length) {
            model.erase(model.begin());
        }

        // --- Step 2: Sometimes all of them, or none ---
        if (step % 311 == 310) {
            std::vector<T> all(static_cast<std::size_t>(step) % (2u * Length + 1u));
            for (std::size_t i = 0; i < all.size(); ++i) {
                all[i] = static_cast<T>(i % 100);
            }
            series.set(all.data(), all.size());
            model.clear();
            for (std::size_t i = all.size() > Length ? all.size() - Length : 0; i < all.size(); ++i) {
                model.push_back(static_cast<int32_t>(all[i]));
            }
        }
        if (step % 997 == 996) {
            series.clear();
            model.clear();
        }
        expect_same(series, model);
        if (testing::Test::HasFatalFailure()) {
            return;
        }
    }
}

// Shows a series' newest reading, as a C++ widget would: the shape the
// customising guide teaches.
class newest_reading : public u8g2gl_obj {
public:
    bool bind_series(u8g2gl_series_base* series) {
        series_ = series;
        return series != nullptr && add_value_binding(series->changes(), U8G2GL_SUBJECT_INT, &newest_reading::on_series);
    }
    void render(U8G2&) override {}
    int32_t shown = U8G2GL_NO_READING;
    int told = 0;

private:
    static void on_series(void* binding) {
        auto* self = static_cast<newest_reading*>(binding_object(binding));
        const uint16_t count = self->series_->get_count();
        self->shown = count == 0 ? U8G2GL_NO_READING : self->series_->get(static_cast<uint16_t>(count - 1));
        ++self->told;
    }
    u8g2gl_series_base* series_ = nullptr;
};

}  // namespace

TEST(Series, MatchesAPlainListInt8) { drive<int8_t, 96>(); }
TEST(Series, MatchesAPlainListUint8) { drive<uint8_t, 128>(); }
TEST(Series, MatchesAPlainListInt16) { drive<int16_t, 96>(); }
TEST(Series, MatchesAPlainListInt32) { drive<int32_t, 33>(); }
TEST(Series, MatchesAPlainListAtTheShortest) {
    drive<int8_t, 2>();
    drive<int32_t, 2>();
}

TEST(Series, HoldsTheLongest) {
    static u8g2gl_series_n<int16_t, U8G2GL_SERIES_MAX_LENGTH, 1> series;
    for (int32_t i = 0; i < 40000; ++i) {
        series.add(i % 30000);
    }
    ASSERT_EQ(series.get_count(), U8G2GL_SERIES_MAX_LENGTH);
    EXPECT_EQ(series.get(0), (40000 - U8G2GL_SERIES_MAX_LENGTH) % 30000);
    EXPECT_EQ(series.get(U8G2GL_SERIES_MAX_LENGTH - 1), 39999 % 30000);
}

TEST(Series, TellsObserversOfEveryReadingEvenTheSameOne) {
    u8g2gl_series_n<int16_t, 2, 1> series;
    int told = 0;
    ASSERT_TRUE(series.changes()->add_observer(&told, count_change));
    for (int i = 0; i < 100; ++i) {
        series.add(5);
    }
    EXPECT_EQ(told, 100);
}

TEST(Series, TellsObserversOfAReplacementOnlyWhenItDiffers) {
    u8g2gl_series_n<int16_t, 4, 1> series;
    int told = 0;
    ASSERT_TRUE(series.changes()->add_observer(&told, count_change));
    const int16_t first[] = {1, 2, 3};
    const int16_t second[] = {1, 2, 4};
    series.set(first, 3);
    EXPECT_EQ(told, 1);
    series.set(first, 3);
    EXPECT_EQ(told, 1) << "the same readings";
    series.set(second, 3);
    EXPECT_EQ(told, 2) << "as many, but different";
    series.clear();
    EXPECT_EQ(told, 3);
    series.clear();
    series.set(nullptr, 0);
    EXPECT_EQ(told, 3) << "already empty";
}

TEST(Series, AnArrayHoldsAMissingReadingAsTheLowestValue) {
    u8g2gl_series_n<int8_t, 4, 1> signed_series;
    const int8_t with_a_gap[] = {-127, INT8_MIN, 127};
    signed_series.set(with_a_gap, 3);
    expect_same(signed_series, {-127, U8G2GL_NO_READING, 127});

    u8g2gl_series_n<uint8_t, 4, 1> unsigned_series;
    const uint8_t from_nothing[] = {0, 255};
    unsigned_series.set(from_nothing, 2);
    expect_same(unsigned_series, {0, 255});
}

TEST(Series, AMissingReadingDoesNothingToAUint8Series) {
    u8g2gl_series_n<uint8_t, 4, 1> series;
    int told = 0;
    ASSERT_TRUE(series.changes()->add_observer(&told, count_change));
    series.add(U8G2GL_NO_READING);
    EXPECT_EQ(series.get_count(), 0);
    EXPECT_EQ(told, 0);
}

TEST(Series, AnElementFollowsItAndLetsGo) {
    static u8g2gl_binding_slot pool[2];
    ASSERT_TRUE(u8g2gl_set_binding_pool(pool, 2, 2));
    static u8g2gl_series_n<int16_t, 3, 1> series;
    series.add(7);
    {
        newest_reading element;
        EXPECT_FALSE(element.bind_series(nullptr));
        ASSERT_TRUE(element.bind_series(&series));
        EXPECT_EQ(element.shown, 7) << "what it holds already";
        series.add(8);
        EXPECT_EQ(element.shown, 8);
        EXPECT_EQ(element.told, 2);
    }
    series.add(9);  // The element has gone, and its observer with it.
    {
        newest_reading another;
        EXPECT_TRUE(another.bind_series(&series)) << "the one observer slot is free again";
        EXPECT_EQ(another.shown, 9);
    }
    u8g2gl_set_binding_pool(nullptr, 0, 0);
}

// The budget report states 24 bytes and the readings on a 32-bit board; the
// firmware compile checks that with the board's own compiler.
TEST(Series, WastesNothingBesideItsReadings) {
    EXPECT_EQ(sizeof(u8g2gl_series_base), sizeof(u8g2gl_subject_int_base) + sizeof(void*));
    EXPECT_EQ(sizeof(u8g2gl_series_n<int16_t, 96, 1>),
              sizeof(u8g2gl_series_base) + 96 * sizeof(int16_t) + sizeof(u8g2gl_observer));
}
