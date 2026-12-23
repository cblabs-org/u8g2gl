/*
 * File: widgets/wd_new_hybrid/wd_new_hybrid.hpp
 * Purpose: wd_new_hybrid's class: what it does at run time with the layout in
 *          wd_new_hybrid.xml, whose named elements are its members (wd_new_hybrid_view).
 */
#ifndef WD_NEW_HYBRID_HPP
#define WD_NEW_HYBRID_HPP

#include "../../generated/wd_new_hybrid_view.hpp"

class wd_new_hybrid : public wd_new_hybrid_view {
public:
    // Runs once, when init has built every element of the <view>: use the members from here.
    void on_view_ready() override;

    // Runs every frame before drawing; returns the ms until it next needs to run, or U8G2GL_IDLE.
    uint32_t tick(uint32_t now_ms) override;
};

#endif  // WD_NEW_HYBRID_HPP
