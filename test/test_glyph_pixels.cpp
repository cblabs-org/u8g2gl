/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/test_glyph_pixels.cpp
 *
 * Purpose: Proves, on real U8G2 pixels, what u8g2gl_glyph draws: a table's
 *          glyph by its index, the same pixels as that codepoint set directly;
 *          nothing for an index outside the table or for a space in it; a
 *          multi-byte character, of two bytes and of three; and the glyph
 *          placed in its box exactly as a one-character u8g2gl_label is, for
 *          every align and valign. A bound index follows its subject.
 *
 * Description: Each frame holds one object, drawn as the framework draws it
 *              (u8g2gl_render_object: the state guard and the object's clip).
 *              The placement reference is a u8g2gl_label holding the same
 *              character in the same box with the same font, align and
 *              valign, so the comparison is the runtime's promise itself
 *              rather than a re-derivation of it. Fonts are U8G2's own:
 *              u8g2_font_6x10_tf for ASCII and Latin-1 (two-byte UTF-8), and
 *              u8g2_font_unifont_t_symbols for U+2600 and on (three bytes).
 */
#include <gtest/gtest.h>

#include <U8g2lib.h>

#include <array>
#include <cstring>

#include "core/u8g2gl_core.h"
#include "widgets/glyph/u8g2gl_glyph.h"
#include "widgets/label/u8g2gl_label.h"
#include "binding/u8g2gl_subject.h"
#include "core/u8g2gl_tree.h"
#include "styled.h"

// These tests bind by hand, so the program supplies the pool, before any test
// runs; the runtime has none (§16).
[[maybe_unused]] static const bool s_binding_pool_set = U8G2GL_SET_BINDING_POOL(16);

namespace {

constexpr int kDisplayWidth = 128;
constexpr int kDisplayHeight = 64;
constexpr size_t kBufferBytes = kDisplayWidth * kDisplayHeight / 8;

using frame_t = std::array<uint8_t, kBufferBytes>;

// The box: wider and taller than either font's glyph, so every align and
// valign places it somewhere different.
constexpr int16_t kX = 10;
constexpr int16_t kY = 8;
constexpr int16_t kW = 40;
constexpr int16_t kH = 30;

// A real U8G2 C++ object over a full frame buffer, with no hardware behind it,
// as test_label_valign.cpp builds it.
class real_display {
public:
    real_display() {
        // --- Step 1: The body of u8g2_Setup_ssd1306_128x64_noname_f() ---
        u8g2_t* u8g2 = display_.getU8g2();
        uint8_t tile_buf_height = 0;
        u8g2_SetupDisplay(u8g2, u8x8_d_ssd1306_128x64_noname, u8x8_cad_001,
                          u8x8_byte_empty, u8x8_dummy_cb);
        uint8_t* buf = u8g2_m_16_8_f(&tile_buf_height);
        u8g2_SetupBuffer(u8g2, buf, tile_buf_height, u8g2_ll_hvline_vertical_top_lsb, U8G2_R0);

        // --- Step 2: Initialise and clear, as a frame does ---
        u8g2_InitDisplay(u8g2);
        display_.clearBuffer();
    }

    U8G2& display() { return display_; }

    // u8g2_m_16_8_f() returns one static buffer shared by every instance, so a
    // comparison copies each frame out before the next is drawn.
    frame_t snapshot() {
        frame_t out{};
        std::memcpy(out.data(), display_.getBufferPtr(), kBufferBytes);
        return out;
    }

private:
    U8G2 display_;
};

// lit_count
// How many pixels of a snapshot are set: a guard against comparing two blanks.
int lit_count(const frame_t& f) {
    int n = 0;
    for (uint8_t byte : f) {
        for (int bit = 0; bit < 8; ++bit) {
            n += (byte >> bit) & 1;
        }
    }
    return n;
}

// render
// One frame holding only `obj`, drawn as the framework draws it.
frame_t render(real_display& real, u8g2gl_obj& obj) {
    real.display().clearBuffer();
    u8g2gl_obj* const objs[] = {&obj};
    const uint8_t parents[] = {U8G2GL_NO_PARENT};
    u8g2gl_render_object(real.display(), objs, parents, 0);
    return real.snapshot();
}

// table_frame
// A glyph widget in the box, drawn from a table at an index.
frame_t table_frame(real_display& real, const uint8_t* font, const char* table, int32_t index) {
    styled<u8g2gl_glyph> glyph;
    glyph.set_coords(kX, kY, kW, kH);
    glyph.set_font(font);
    glyph.set_glyphs(table);
    glyph.set_index(index);
    return render(real, glyph);
}

// codepoint_frame
// A glyph widget in the box, drawn from one codepoint.
frame_t codepoint_frame(real_display& real, const uint8_t* font, uint16_t codepoint) {
    styled<u8g2gl_glyph> glyph;
    glyph.set_coords(kX, kY, kW, kH);
    glyph.set_font(font);
    glyph.set_glyph(codepoint);
    return render(real, glyph);
}

const u8g2gl_align_t kAligns[] = {U8G2GL_ALIGN_LEFT, U8G2GL_ALIGN_CENTER, U8G2GL_ALIGN_RIGHT};
const u8g2gl_valign_t kValigns[] = {U8G2GL_VALIGN_TOP, U8G2GL_VALIGN_CENTER, U8G2GL_VALIGN_BOTTOM};

}  // namespace

// --- The table ---

TEST(GlyphPixels, ATablesGlyphByIndexDrawsAsThatCodepointDoes) {
    real_display real;
    for (int32_t index = 0; index < 3; ++index) {
        const frame_t drawn = table_frame(real, u8g2_font_6x10_tf, "ABC", index);
        const frame_t reference = codepoint_frame(real, u8g2_font_6x10_tf, static_cast<uint16_t>('A' + index));
        EXPECT_GT(lit_count(drawn), 0) << "index " << index;
        EXPECT_EQ(drawn, reference) << "index " << index;
    }
    EXPECT_NE(table_frame(real, u8g2_font_6x10_tf, "ABC", 0), table_frame(real, u8g2_font_6x10_tf, "ABC", 1));
}

TEST(GlyphPixels, AnIndexOutsideTheTableDrawsNothing) {
    real_display real;
    for (int32_t index : {-1, 3, 100, INT32_MIN, INT32_MAX}) {
        EXPECT_EQ(lit_count(table_frame(real, u8g2_font_6x10_tf, "ABC", index)), 0) << "index " << index;
    }
    EXPECT_EQ(lit_count(table_frame(real, u8g2_font_6x10_tf, "", 0)), 0) << "an empty table";
}

TEST(GlyphPixels, ASpaceInTheTableDrawsNothing) {
    real_display real;
    EXPECT_EQ(lit_count(table_frame(real, u8g2_font_6x10_tf, "A C", 1)), 0);
    EXPECT_GT(lit_count(table_frame(real, u8g2_font_6x10_tf, "A C", 2)), 0) << "the character after it";
    u8g2gl_glyph glyph;
    glyph.set_glyphs("A C");
    glyph.set_index(1);
    EXPECT_EQ(glyph.drawn_glyph(), 0);
}

TEST(GlyphPixels, AMultiByteCharacterIsOneGlyphOfTheTable) {
    real_display real;
    // Two bytes: U+00E9, after a one-byte character.
    const frame_t two = table_frame(real, u8g2_font_6x10_tf, "a\xC3\xA9z", 1);
    EXPECT_GT(lit_count(two), 0);
    EXPECT_EQ(two, codepoint_frame(real, u8g2_font_6x10_tf, 0x00E9));
    EXPECT_EQ(table_frame(real, u8g2_font_6x10_tf, "a\xC3\xA9z", 2), codepoint_frame(real, u8g2_font_6x10_tf, 'z'))
        << "the index counts characters, not bytes";

    // Three bytes: U+2600..U+2602, sun, cloud, umbrella.
    const char* weather = "\xE2\x98\x80\xE2\x98\x81\xE2\x98\x82";
    for (int32_t index = 0; index < 3; ++index) {
        const frame_t drawn = table_frame(real, u8g2_font_unifont_t_symbols, weather, index);
        EXPECT_GT(lit_count(drawn), 0) << "index " << index;
        EXPECT_EQ(drawn, codepoint_frame(real, u8g2_font_unifont_t_symbols, static_cast<uint16_t>(0x2600 + index)));
    }
}

TEST(GlyphPixels, ACharacterPastSixteenBitsOrMalformedDrawsNothing) {
    u8g2gl_glyph glyph;
    glyph.set_glyphs("\xF0\x9F\x98\x80" "A");  // U+1F600, then A
    EXPECT_EQ(glyph.drawn_glyph(), 0) << "drawGlyph() takes 16 bits";
    glyph.set_index(1);
    EXPECT_EQ(glyph.drawn_glyph(), 'A') << "and the walk steps over it as one character";

    glyph.set_glyphs("\xE2\x98");  // A truncated three-byte sequence
    glyph.set_index(0);
    EXPECT_EQ(glyph.drawn_glyph(), 0);
}

TEST(GlyphPixels, WithNeitherAGlyphNorATableNothingIsDrawnAndATableWinsOverAGlyph) {
    real_display real;
    styled<u8g2gl_glyph> neither;
    neither.set_coords(kX, kY, kW, kH);
    neither.set_font(u8g2_font_6x10_tf);
    EXPECT_EQ(neither.drawn_glyph(), 0);
    EXPECT_EQ(lit_count(render(real, neither)), 0);

    styled<u8g2gl_glyph> both;
    both.set_coords(kX, kY, kW, kH);
    both.set_font(u8g2_font_6x10_tf);
    both.set_glyph('Q');
    both.set_glyphs("AB");
    both.set_index(1);
    EXPECT_EQ(render(real, both), codepoint_frame(real, u8g2_font_6x10_tf, 'B')) << "glyphs wins when set";
}

// --- Placement: as a one-character label ---

TEST(GlyphPixels, EveryAlignAndValignPlacesItAsAOneCharacterLabel) {
    real_display real;
    for (const uint8_t* font : {u8g2_font_6x10_tf, u8g2_font_unifont_t_symbols}) {
        const bool symbols = font == u8g2_font_unifont_t_symbols;
        for (u8g2gl_align_t align : kAligns) {
            for (u8g2gl_valign_t valign : kValigns) {
                styled<u8g2gl_glyph> glyph;
                glyph.set_coords(kX, kY, kW, kH);
                glyph.set_font(font);
                glyph.set_glyph(symbols ? 0x2601 : 'W');
                glyph.set_align(align);
                glyph.set_valign(valign);

                styled<u8g2gl_label> label;
                label.set_coords(kX, kY, kW, kH);
                label.set_font(font);
                label.set_text(symbols ? "\xE2\x98\x81" : "W");
                label.set_align(align);
                label.set_valign(valign);

                const frame_t drawn = render(real, glyph);
                EXPECT_GT(lit_count(drawn), 0);
                EXPECT_EQ(drawn, render(real, label))
                    << "align " << static_cast<int>(align) << ", valign " << static_cast<int>(valign);
            }
        }
    }
}

TEST(GlyphPixels, TheNineCombinationsAreNineDifferentPlaces) {
    real_display real;
    frame_t frames[9];
    int i = 0;
    for (u8g2gl_align_t align : kAligns) {
        for (u8g2gl_valign_t valign : kValigns) {
            styled<u8g2gl_glyph> glyph;
            glyph.set_coords(kX, kY, kW, kH);
            glyph.set_font(u8g2_font_6x10_tf);
            glyph.set_glyphs("W");
            glyph.set_align(align);
            glyph.set_valign(valign);
            frames[i++] = render(real, glyph);
        }
    }
    for (int a = 0; a < 9; ++a) {
        for (int b = a + 1; b < 9; ++b) {
            EXPECT_NE(frames[a], frames[b]) << a << " and " << b;
        }
    }
}

// --- The index from a subject ---

TEST(GlyphPixels, ABoundIndexFollowsItsSubject) {
    real_display real;
    u8g2gl_subject_int_n<1> weather(0);
    styled<u8g2gl_glyph> glyph;
    glyph.set_coords(kX, kY, kW, kH);
    glyph.set_font(u8g2_font_6x10_tf);
    glyph.set_glyphs("ABC");
    ASSERT_TRUE(glyph.bind_index(&weather));
    EXPECT_EQ(glyph.get_index(), 0);

    glyph.clear_dirty();
    weather.set(2);
    EXPECT_EQ(glyph.get_index(), 2);
    EXPECT_TRUE(glyph.is_dirty()) << "a new index redraws";
    EXPECT_EQ(render(real, glyph), codepoint_frame(real, u8g2_font_6x10_tf, 'C'));

    glyph.clear_dirty();
    weather.set(2);
    EXPECT_FALSE(glyph.is_dirty()) << "the same index schedules no frame";
    weather.set(5);
    EXPECT_EQ(lit_count(render(real, glyph)), 0) << "past the table";
}
