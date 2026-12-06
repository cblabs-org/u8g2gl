/*
 * File: widgets/wd_new_hybrid/wd_new_hybrid.cpp
 * Purpose: wd_new_hybrid's behaviour.
 */
#include "wd_new_hybrid.hpp"

void wd_new_hybrid::on_view_ready() {
}

uint32_t wd_new_hybrid::tick(uint32_t /*now_ms*/) {
    return U8G2GL_IDLE;
}
