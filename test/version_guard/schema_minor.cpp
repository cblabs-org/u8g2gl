/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/version_guard/schema_minor.cpp
 *
 * Purpose: From 1.0 the schema's minor does not decide. A runtime that
 *          implements schema 1.3 must compile code generated for 1.0, which is
 *          the promise in docs/reference/compatibility.md, and the schema guard
 *          lets code for a later minor through too: whether the runtime has
 *          what that code calls is the runtime floor's question (§16).
 *
 * Description: Built only by the CTest VersionGuard.SchemaMinorIsNotCompared.
 *              No later schema exists yet, so the runtime's own minor is
 *              replaced with a made-up one; the guard reads it where it is used.
 */
#include "core/u8g2gl_version.h"

static_assert(U8G2GL_SCHEMA_VERSION_MAJOR == 1, "this case is about minors of schema 1");

#undef U8G2GL_SCHEMA_VERSION_MINOR
#define U8G2GL_SCHEMA_VERSION_MINOR 3

// Older code, the same, and newer code.
U8G2GL_REQUIRE_SCHEMA_VERSION(1, 0);
U8G2GL_REQUIRE_SCHEMA_VERSION(1, 3);
U8G2GL_REQUIRE_SCHEMA_VERSION(1, 4);

int main() {
    return 0;
}
