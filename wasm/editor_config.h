/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: wasm/editor_config.h
 * Purpose: The capacities the framework editor Wasm is built with: ceilings
 *          that admit any valid project, because this one build draws the
 *          canvas for every project that has no C++ of its own. A project
 *          editor Wasm names its project's `u8g2gl_generated_config.h`
 *          directly and does not use this header.
 *
 * Description: Named in U8G2GL_GENERATED_CONFIG by the framework editor build
 *              and the native parity test. [D-21] generates a firmware's
 *              capacities from the document it compiles; this build has no one
 *              document, so it cannot take its capacities from one. It used to
 *              take the test fixture's, which refused valid projects the CLI
 *              accepts (an element with a binding and a flag condition is two
 *              bindings, past the fixture's one). The ceilings below are the
 *              validator's own limit for objects per screen ([A-3]: 254, where
 *              a `uint8_t` parent index runs out) and generous figures for the
 *              rest. They cost memory only in the browser, never on a device:
 *              the binding pool is the one array they size. Every subject
 *              capacity is the scene's, sized by the bridge at load.
 */
#ifndef U8G2GL_WASM_EDITOR_CONFIG_H
#define U8G2GL_WASM_EDITOR_CONFIG_H

// Objects on one screen: the validator's hard limit, so no valid screen is
// refused for size.
#define U8G2GL_MAX_OBJECTS_PER_SCREEN 254

// Bindings on one object: geometry, text and every flag condition together.
// No hand-authored element approaches this.
#define U8G2GL_MAX_BINDINGS_PER_OBJ 64

// Bindings across the scene: the size of the shared binding pool.
#define U8G2GL_MAX_TOTAL_BINDINGS 2048

// Named styles in the project.
#define U8G2GL_MAX_STYLES 254

#endif  // U8G2GL_WASM_EDITOR_CONFIG_H
