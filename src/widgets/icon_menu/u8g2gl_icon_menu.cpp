/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/icon_menu/u8g2gl_icon_menu.cpp
 *
 * Purpose: Implements the icon menu: where each icon is, the slide between two,
 *          and the current one's mark.
 *
 * Description: A slide is kept as how far the row is from where it will rest,
 *              in 256ths of an icon, because a tick does not know an icon's
 *              width. The mark is drawn by rows, so that the filled box can
 *              invert what slides under it with each pixel drawn once.
 *
 * Implements:
 * File scope:
 * - kIcon, kFrameMs: A slide's units, and its time between steps
 * - kMostMargin, kCaptionGap, kDotsHeight: What is beside an icon, in pixels
 * - corner_inset(): How far in a rounded box's row begins
 * - draw_mark():    The box or the frame around the current icon
 *
 * - u8g2gl_icon_menu: the element
 *
 *     Icons:
 *     - set_images(), set_glyphs(), set_icon_font(), set_icon_gap()
 *     - draw_image(), draw_glyph(): One icon, or its size
 *
 *     Look:
 *     - set_dots(), set_animate_duration_ms()
 *
 *     Lifecycle:
 *     - tick(), render() [u8g2gl_obj]
 */
#include "widgets/icon_menu/u8g2gl_icon_menu.h"
#include "core/u8g2gl_coord.h"
#include "core/u8g2gl_core.h"
#include "draw/u8g2gl_draw.h"
#include "widgets/label/u8g2gl_label.h"
#include "widgets/page_dots/u8g2gl_page_dots.h"

// U8G2's header is `U8g2lib.h` in every distribution — the Arduino library, the
// pinned submodule (extern/u8g2/cppsrc/, checked by the root CMakeLists.txt) and
// the host test stub (test/stubs/) all spell it that way. The quoted fallback
// covers a build that puts U8G2 only on the quoted search path.
#if __has_include(<U8g2lib.h>)
#include <U8g2lib.h>
#elif __has_include("U8g2lib.h")
#include "U8g2lib.h"
#endif

namespace {

constexpr int32_t kIcon = 256;        // one icon, in the units of a slide
constexpr uint32_t kFrameMs = 16;     // from one step of a slide to the next
constexpr int16_t kMostMargin = 3;    // from an icon to the edge of its mark
constexpr int16_t kCaptionGap = 2;    // from the mark to the caption
constexpr int16_t kDotsHeight = 5;

// corner_inset
// How far in from the side a rounded box begins, on one of its rows.
//   row    — the row, from the nearer of the top and bottom edges
//   radius — the corner's radius
int16_t corner_inset(int16_t row, int16_t radius) {
    if (row >= radius) {
        return 0;
    }
    const int32_t up = radius - row;
    int16_t inset = 0;
    while (inset < radius && (radius - inset) * (radius - inset) + up * up > radius * radius + radius) {
        ++inset;
    }
    return inset;
}

// draw_mark
// The box around the current icon, each pixel drawn once.
//   display — U8G2 display driver instance, its draw colour set
//   box     — its edges
//   radius  — its corners' radius
//   filled  — the whole box, or only its outline
void draw_mark(U8G2& display, const u8g2gl_rect& box, int16_t radius, bool filled) {
    const int16_t most = static_cast<int16_t>((box.w < box.h ? box.w : box.h) / 2);
    const int16_t round = radius < most ? radius : most;
    for (int16_t row = 0; row < box.h; ++row) {
        const int16_t edge = row < box.h - 1 - row ? row : static_cast<int16_t>(box.h - 1 - row);
        const int16_t inset = corner_inset(edge, round);
        const int16_t left = static_cast<int16_t>(box.x + inset);
        const int16_t length = static_cast<int16_t>(box.w - 2 * inset);
        const int16_t y = static_cast<int16_t>(box.y + row);
        if (filled || edge == 0) {
            u8g2gl_draw_hline(display, left, y, length);
            continue;
        }
        // As far as the row above it began, so that the outline has no gap.
        const int16_t step = static_cast<int16_t>(corner_inset(static_cast<int16_t>(edge - 1), round) - inset);
        const int16_t run = step > 1 ? step : 1;
        u8g2gl_draw_hline(display, left, y, run);
        u8g2gl_draw_hline(display, static_cast<int16_t>(left + length - run), y, run);
    }
}

}  // namespace

// u8g2gl_icon_menu
// Out of line, so an element is set up by a call and not by a copy of its
// start values in flash.
u8g2gl_icon_menu::u8g2gl_icon_menu() = default;

// u8g2gl_icon_menu::set_images
// Names draw_image(), which is what links it.
//   images — the images, one for each option
void u8g2gl_icon_menu::set_images(const u8g2gl_images& images) {
    icons_ = &images;
    draw_icon_ = &u8g2gl_icon_menu::draw_image;
    mark_dirty();
}

// u8g2gl_icon_menu::set_glyphs
// Names draw_glyph(), which is what links it.
//   glyphs — UTF-8 characters, one for each option, or nullptr
void u8g2gl_icon_menu::set_glyphs(const char* glyphs) {
    icons_ = glyphs;
    draw_icon_ = glyphs != nullptr ? &u8g2gl_icon_menu::draw_glyph : nullptr;
    mark_dirty();
}

// u8g2gl_icon_menu::set_icon_font
//   font — U8G2 font data, or nullptr
void u8g2gl_icon_menu::set_icon_font(const uint8_t* font) {
    icon_font_ = font;
    mark_dirty();
}

// u8g2gl_icon_menu::set_icon_gap
//   pixels — the space between two icons
void u8g2gl_icon_menu::set_icon_gap(uint8_t pixels) {
    icon_gap_ = pixels;
    mark_dirty();
}

// u8g2gl_icon_menu::set_dots
// Names the function that draws them, which is what links it.
//   on — whether they are shown
void u8g2gl_icon_menu::set_dots(bool on) {
    draw_dots_ = on ? &u8g2gl_draw_page_dots : nullptr;
    mark_dirty();
}

// u8g2gl_icon_menu::set_animate_duration_ms
//   ms — how long a slide takes, or 0 for none
void u8g2gl_icon_menu::set_animate_duration_ms(uint16_t ms) {
    duration_ms_ = ms;
}

// u8g2gl_icon_menu::draw_image
//   display — U8G2 display driver instance, its draw colour and bitmap mode set
//   menu    — whose images
//   index   — which, or below 0 for their size
//   cell    — where it goes; its size is set for an index below 0
void u8g2gl_icon_menu::draw_image(U8G2& display, const u8g2gl_icon_menu& menu, int32_t index, u8g2gl_rect& cell) {
    const auto& images = *static_cast<const u8g2gl_images*>(menu.icons_);
    if (index < 0) {
        cell.w = static_cast<int16_t>(images.width);
        cell.h = static_cast<int16_t>(images.height);
    } else if (index < images.count) {
        display.drawXBMP(u8g2gl_coord_pos(cell.x), u8g2gl_coord_pos(cell.y), images.width, images.height,
                         images.bits[index]);
    }
}

// u8g2gl_icon_menu::draw_glyph
// Every icon has the font's largest cell, and is centred across it.
//   display — U8G2 display driver instance, its draw colour and font mode set
//   menu    — whose characters
//   index   — which, or below 0 for their size
//   cell    — where it goes; its size is set for an index below 0
void u8g2gl_icon_menu::draw_glyph(U8G2& display, const u8g2gl_icon_menu& menu, int32_t index, u8g2gl_rect& cell) {
    // --- Step 1: The font, and the size of its cell ---
    if (menu.icon_font_ == nullptr) {
        return;
    }
    display.setFont(menu.icon_font_);
    if (index < 0) {
        cell.w = static_cast<int16_t>(display.getMaxCharWidth());
        cell.h = static_cast<int16_t>(display.getMaxCharHeight());
        return;
    }

    // --- Step 2: Walk to the character: each byte that continues one is passed ---
    const char* from = static_cast<const char*>(menu.icons_);
    while (*from != '\0' && index > 0) {
        ++from;
        if ((*from & 0xC0) != 0x80) {
            --index;
        }
    }
    char icon[5] = {};
    for (uint8_t i = 0; i < 4 && from[i] != '\0' && (i == 0 || (from[i] & 0xC0) == 0x80); ++i) {
        icon[i] = from[i];
    }
    if (icon[0] == '\0') {
        return;
    }

    // --- Step 3: Draw it. Text is placed by the top of a capital, a cell by its own ---
    const int across = u8g2gl_text_centred_offset(cell.w, u8g2gl_text_drawn_width(display, icon),
                                                  u8g2gl_text_left_bearing(display, icon));
    const int down = cell.h + display.getU8g2()->font_info.y_offset - display.getAscent();
    display.drawUTF8(u8g2gl_coord_pos(cell.x + across), u8g2gl_coord_pos(cell.y + down), icon);
}

// u8g2gl_icon_menu::tick
//   now_ms — current system millisecond timestamp
uint32_t u8g2gl_icon_menu::tick(uint32_t now_ms) {
    // --- Step 1: Another icon: slide from wherever the row is now ---
    const int32_t current = shown();
    if (current != at_) {
        if (at_ >= 0) {
            int32_t off = (at_ - current) * kIcon + offset_;
            const int32_t round = count() * kIcon;
            if (get_cycle()) {  // The nearer way round.
                if (off > round / 2) {
                    off -= round;
                } else if (off < -round / 2) {
                    off += round;
                }
            }
            from_ = static_cast<int16_t>(off > INT16_MAX ? INT16_MAX : (off < -INT16_MAX ? -INT16_MAX : off));
            started_ms_ = static_cast<uint16_t>(now_ms);
        }
        at_ = current;
    }
    if (from_ == 0) {
        return U8G2GL_IDLE;
    }

    // --- Step 2: Where it is now, slowing to a stop ---
    const uint16_t gone = static_cast<uint16_t>(now_ms - started_ms_);
    mark_dirty();
    if (gone >= duration_ms_) {
        from_ = 0;
        offset_ = 0;
        return U8G2GL_IDLE;
    }
    const int32_t left = kIcon - static_cast<int32_t>(gone * static_cast<uint32_t>(kIcon) / duration_ms_);
    offset_ = static_cast<int16_t>(from_ * (left * left / kIcon) / kIcon);
    return kFrameMs;
}

// u8g2gl_icon_menu::render
//   display — U8G2 display driver instance
void u8g2gl_icon_menu::render(U8G2& display) {
    // --- Step 1: Apply the resolved style and the inverted look (§12.2) ---
    // While it is being moved through, focus shows as the filled mark and not by
    // inverting the whole menu, unless its style asks for that.
    const u8g2gl_style style = get_resolved_style();
    const bool adjusting = is_adjusting() && !is_disabled();
    const uint8_t color = adjusting && !style.invert ? static_cast<uint8_t>(style.draw_color)
                                                     : begin_inverted_box(display, style);
    const int32_t icons = count();
    const u8g2gl_rect inner = {static_cast<int16_t>(x_ + style.padding), static_cast<int16_t>(y_ + style.padding),
                               static_cast<int16_t>(w_ - 2 * style.padding),
                               static_cast<int16_t>(h_ - 2 * style.padding)};
    if (icons == 0 || inner.w <= 0 || inner.h <= 0) {
        return;
    }
    u8g2gl_nested_clip clip(display, inner);
    if (!clip.drawable()) {
        return;
    }
    display.setDrawColor(color);
    display.setFontMode(static_cast<uint8_t>(style.font_mode));
    display.setBitmapMode(1);  // So an icon that slides past the mark's edge leaves it whole.
    const int32_t current = shown();
    const int16_t margin = icon_gap_ / 2 > kMostMargin ? kMostMargin : static_cast<int16_t>(icon_gap_ / 2);
    u8g2gl_rect cell = {0, 0, 0, 0};
    bool all_in_view = false;

    if (draw_icon_ != nullptr) {
        // --- Step 2: Every icon in view, each at the nearer way round ---
        draw_icon_(display, *this, -1, cell);
        const int16_t middle = static_cast<int16_t>(inner.x + (inner.w - cell.w) / 2);
        const int32_t pitch = cell.w + icon_gap_;
        const int32_t reach = inner.w / 2 / pitch + 2;
        const int32_t nearest = offset_ / kIcon;
        // Whichever is the current one, so the dots don't come and go as it turns.
        const int32_t furthest = get_cycle() ? icons / 2 : icons - 1;
        all_in_view = 2 * furthest * pitch + cell.w <= inner.w;
        cell.y = static_cast<int16_t>(inner.y + margin);
        for (int32_t away = nearest - reach; away <= nearest + reach; ++away) {
            int32_t index = current + away;
            const int32_t off = away * kIcon - offset_;  // from the middle, in 256ths of an icon
            if (get_cycle()) {
                if (2 * off > icons * kIcon || 2 * off <= -icons * kIcon) {
                    continue;  // It is nearer on the other side.
                }
                index = (index % icons + icons) % icons;
            }
            if (index >= 0 && index < icons) {
                cell.x = static_cast<int16_t>(middle + off * pitch / kIcon);
                draw_icon_(display, *this, index, cell);
            }
        }

        // --- Step 3: The mark, which inverts what is under it while choosing ---
        const u8g2gl_rect mark = {static_cast<int16_t>(middle - margin), inner.y,
                                  static_cast<int16_t>(cell.w + 2 * margin),
                                  static_cast<int16_t>(cell.h + 2 * margin)};
        if (adjusting) {
            display.setDrawColor(2);
        }
        draw_mark(display, mark, style.get_radius(), adjusting);
        display.setDrawColor(color);
    }

    // --- Step 4: The caption, which has changed already while the icons slide ---
    if (style.font != nullptr) {
        display.setFont(style.font);
    }
    char buffer[U8G2GL_OPTION_TEXT_SIZE];
    const char* text = option_text(static_cast<uint16_t>(current), buffer);
    const int across = u8g2gl_text_centred_offset(inner.w, u8g2gl_text_drawn_width(display, text),
                                                  u8g2gl_text_left_bearing(display, text));
    display.drawUTF8(u8g2gl_coord_pos(inner.x + across),
                     u8g2gl_coord_pos(inner.y + cell.h + 2 * margin + kCaptionGap), text);

    // --- Step 5: The dots, when there is more than can be seen ---
    if (draw_dots_ != nullptr && !all_in_view) {
        draw_dots_(display,
                   {inner.x, static_cast<int16_t>(inner.y + inner.h - kDotsHeight), inner.w, kDotsHeight},
                   static_cast<uint16_t>(icons), current);
    }
}
