/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/feature_link/use_feature.h
 *
 * Purpose: The one function each hand-written program of the link guard
 *          supplies.
 *
 * Description: cpp_main.cpp calls it once, before the first frame.
 *
 * Exports:
 * - use_feature(): Use one part of the runtime through its public calls
 */
#ifndef U8G2GL_FEATURE_LINK_USE_FEATURE_H
#define U8G2GL_FEATURE_LINK_USE_FEATURE_H

class U8G2;
struct u8g2gl_screen;

/**
 * @brief Use one part of the runtime, as hand-written firmware would.
 *
 * @param display The display.
 * @param screen  The program's one screen, not yet active.
 */
void use_feature(U8G2& display, u8g2gl_screen& screen);

#endif // U8G2GL_FEATURE_LINK_USE_FEATURE_H
