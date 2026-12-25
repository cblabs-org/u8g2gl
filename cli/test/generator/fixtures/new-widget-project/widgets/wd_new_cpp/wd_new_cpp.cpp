/*
 * File: widgets/wd_new_cpp/wd_new_cpp.cpp
 * Purpose: wd_new_cpp's behaviour.
 */
#include <U8g2lib.h>  // for the drawing calls in render()
#include "wd_new_cpp.hpp"

uint32_t wd_new_cpp::tick(uint32_t /*now_ms*/) {
    return U8G2GL_IDLE;
}

void wd_new_cpp::render(U8G2& /*display*/) {
}
