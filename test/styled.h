/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/styled.h
 *
 * Purpose: Lets a test give one element its look a property at a time. An
 *          element has no style setters: it points at a style the generator
 *          writes as a constant. A pixel test wants to change one property and
 *          draw again, which is what the designer's preview does too: a style
 *          of the element's own, set as its look after each change.
 *
 * Description: `styled<u8g2gl_label> label;` is a u8g2gl_label with the ten
 *              setters back, each writing to that style. Everything else about
 *              the element, its virtual calls included, is the class's own.
 *
 * Exported Classes:
 * - styled:         An element with a style of its own as its look
 * - alone_in_focus: Focuses one element while it lives, with a focus style
 */
#ifndef U8G2GL_TEST_STYLED_H
#define U8G2GL_TEST_STYLED_H

#include "core/u8g2gl_core.h"
#include "core/u8g2gl_obj.h"
#include "input/u8g2gl_input.h"
#include "style/u8g2gl_style.h"

/** @brief An element of class T whose look is a style the test changes. */
template <class T>
class styled : public T {
public:
    using T::T;

    void set_font(const uint8_t* font) { look_.set_font(font); this->set_look(look_); }
    void set_draw_color(u8g2gl_color_t color) { look_.set_draw_color(color); this->set_look(look_); }
    void set_invert(bool invert) { look_.set_invert(invert); this->set_look(look_); }
    void set_padding(int16_t padding) { look_.set_padding(padding); this->set_look(look_); }
    void set_border(int16_t border) { look_.set_border(border); this->set_look(look_); }
    void set_radius(int16_t radius) { look_.set_radius(radius); this->set_look(look_); }
    void set_align(u8g2gl_align_t align) { look_.set_align(align); this->set_look(look_); }
    void set_valign(u8g2gl_valign_t valign) { look_.set_valign(valign); this->set_look(look_); }
    void set_font_mode(u8g2gl_font_mode_t mode) { look_.set_font_mode(mode); this->set_look(look_); }
    void set_bitmap_mode(u8g2gl_bitmap_mode_t mode) { look_.set_bitmap_mode(mode); this->set_look(look_); }

private:
    u8g2gl_style look_;
};

/**
 * @brief One element focused, on a screen of its own, for as long as this
 *        lives. Its focus style is found through the ring of the active screen,
 *        so focusing it needs a screen.
 */
class alone_in_focus {
public:
    /** @brief Shows the screen, whose one ring entry is `obj` with `style` (or nullptr). */
    alone_in_focus(u8g2gl_obj& obj, const u8g2gl_style* style) : objs_{&obj}, ring_{{style, 0}}, input_(ring_, 1, false) {
        desc_.objs = objs_;
        desc_.parents = parents_;
        desc_.obj_count = 1;
        desc_.input = &input_;
        u8g2gl_set_active_screen(&screen_);
    }
    /** @brief Leaves the screen, which takes the focus away. */
    ~alone_in_focus() { u8g2gl_set_active_screen(nullptr); }
    alone_in_focus(const alone_in_focus&) = delete;
    alone_in_focus& operator=(const alone_in_focus&) = delete;

private:
    u8g2gl_obj* const objs_[1];
    const uint8_t parents_[1] = {U8G2GL_NO_PARENT};
    const u8g2gl_focus_stop ring_[1];
    const u8g2gl_screen_input input_;
    u8g2gl_screen_desc desc_{};
    u8g2gl_screen screen_{desc_};
};

#endif  // U8G2GL_TEST_STYLED_H
