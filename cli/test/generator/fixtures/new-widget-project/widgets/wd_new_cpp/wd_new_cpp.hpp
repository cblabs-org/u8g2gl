/*
 * File: widgets/wd_new_cpp/wd_new_cpp.hpp
 * Purpose: wd_new_cpp's class: it draws wd_new_cpp and keeps its state.
 */
#ifndef WD_NEW_CPP_HPP
#define WD_NEW_CPP_HPP

#include "u8g2gl/u8g2gl_obj.h"

class wd_new_cpp : public u8g2gl_obj {
public:
    // Runs every frame before drawing; returns the ms until it next needs to run, or U8G2GL_IDLE.
    uint32_t tick(uint32_t now_ms) override;

    // Runs every frame while visible, clipped to its own box, to draw it.
    void render(U8G2& display) override;
};

#endif  // WD_NEW_CPP_HPP
