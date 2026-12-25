/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/snippet_compile/u8g2gl_generated_config.h
 * Purpose: Stands in for the capacities `u8g2gl generate` writes, which the
 *          constructor snippets include before <u8g2gl.h> (A-1 WO5x), as
 *          ui.hpp here stands in for the generated UI.
 *
 * Description: Sets no capacity, so the runtime's defaults apply. It includes
 *              what the real one does, a no-op here: each test unit includes
 *              the runtime before it includes a snippet inside a namespace.
 */
#ifndef U8G2GL_GENERATED_CONFIG_H
#define U8G2GL_GENERATED_CONFIG_H

#include "core/u8g2gl_version.h"

#endif // U8G2GL_GENERATED_CONFIG_H
