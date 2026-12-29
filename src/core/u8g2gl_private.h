/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/u8g2gl_private.h
 * Purpose: Declarations shared between the library's own translation units;
 *          not part of the public API. Anything a host must not call, but two
 *          of the library's .cpp files must, lives here rather than in a
 *          public header, so it never becomes API surface that a later release
 *          would have to keep. The `_private` suffix is what marks it: the
 *          umbrella header u8g2gl.h never includes it, and nothing outside
 *          src/ may.
 *
 * Description: Cross-module hooks between the frame (u8g2gl_core.cpp), the
 *              timers (u8g2gl_timer.cpp), input (u8g2gl_input.cpp) and drawing
 *              (u8g2gl_draw.cpp)
 *
 * Exported Functions:
 * - u8g2gl_resume_notify():   Fire the registered resume callback
 * - u8g2gl_set_timer_handler(): Give the frame the timers' handler to run
 * - u8g2gl_draw_styled_box():      A box with a style's radius
 * - u8g2gl_draw_styled_border():   A frame of any width, with a style's radius
 * - u8g2gl_activate_screen(): Switch screens, entering focus at a given position
 */
#ifndef U8G2GL_PRIVATE_H
#define U8G2GL_PRIVATE_H

/**
 * @brief Library-internal: fire the resume callback, unless inside ui_handler().
 *
 * Called by the frame when the active screen goes clean to dirty, and by the
 * timer calls that give a timer work. Inside ui_handler() it does nothing: the
 * loop is awake by definition and the returned deadline already accounts for
 * the work. Host code has no reason to call it, which is why it is declared
 * here and not in the public u8g2gl_core.h.
 */
void u8g2gl_resume_notify();

#include <cstdint>

/**
 * @brief Library-internal: give ui_handler() the function that runs due timers.
 *
 * u8g2gl_timer_init() installs u8g2gl_timer_handler() here, so the frame never
 * names the timer module, and a firmware that initialises no timer links none
 * of its code. Until it is called, ui_handler() has no timer deadline.
 *
 * @param handler Runs every due timer and returns the next deadline, as
 *                u8g2gl_timer_handler() does.
 */
void u8g2gl_set_timer_handler(uint32_t (*handler)(uint32_t now));

class U8G2;
struct u8g2gl_screen;
struct u8g2gl_style;

/**
 * @brief Library-internal: draw a box with a style's radius: a button's fill,
 *        an inverted element's fill, one layer of a border.
 *
 * Same pixels as u8g2gl_draw_box(). It differs only in reaching the rounded
 * drawing through the pointer the style carries with its radius, so a firmware
 * whose styles have no radius links none of U8G2's circle code.
 *
 * @param style  The style whose rounded drawing is used.
 * @param radius The style's radius, or a smaller one worked out from it (the
 *               inner layers of a thick border).
 */
void u8g2gl_draw_styled_box(U8G2& display, int16_t x, int16_t y, int16_t width,
                            int16_t height, bool filled, const u8g2gl_style& style, int16_t radius);

/**
 * @brief Library-internal: draw a frame @p border pixels wide, inside a box's
 *        edge. Every element's `border` is this (§10).
 *
 * Its outer corners take @p radius and its inner ones what is left of it. A
 * border of half the box's shorter side or more fills the box. Drawn in the
 * display's current colour.
 *
 * @param border Width in pixels; 0 draws nothing.
 * @param style  The style whose rounded drawing is used.
 * @param radius The style's radius, or 0 for a frame that is always square.
 */
void u8g2gl_draw_styled_border(U8G2& display, int16_t x, int16_t y, int16_t width,
                               int16_t height, uint8_t border, const u8g2gl_style& style, int16_t radius);

/**
 * @brief Library-internal: make @p screen active, entering its focus at
 *        @p focus_pos.
 *
 * The one implementation behind u8g2gl_set_active_screen() (first focusable
 * member) and the screen stack's back (the remembered position). Lives in
 * u8g2gl_core.cpp, which owns the active screen.
 *
 * @param screen    The screen to activate, or nullptr for none.
 * @param focus_pos Ring position to restore, or U8G2GL_NO_FOCUS for the first.
 */
void u8g2gl_activate_screen(u8g2gl_screen* screen, uint8_t focus_pos);

#endif // U8G2GL_PRIVATE_H
