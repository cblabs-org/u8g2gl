/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/version_guard/runtime_at_least_newer.cpp
 *
 * Purpose: Stands in for code generated against an older runtime, built
 *          against this newer one. It MUST compile: the requirement is a floor
 *          (§16), so a newer patch satisfies it, and so does a newer minor
 *          whatever the floor's patch, because the minor is compared first.
 *
 * Description: Built only by the CTest VersionGuard.NewerRuntimeAtLeastCompiles.
 *              The runtime's minor and patch are replaced with made-up ones,
 *              because a real x.0.0 has nothing below it to test; the guard
 *              reads them where it is used.
 */
#include "core/u8g2gl_version.h"

#undef U8G2GL_VERSION_MINOR
#undef U8G2GL_VERSION_PATCH
#define U8G2GL_VERSION_MINOR 2
#define U8G2GL_VERSION_PATCH 5

// A floor one patch below the runtime's.
U8G2GL_REQUIRE_RUNTIME_AT_LEAST(U8G2GL_VERSION_MAJOR, 2, 4);

// An older minor with a higher patch: the minor decides.
U8G2GL_REQUIRE_RUNTIME_AT_LEAST(U8G2GL_VERSION_MAJOR, 1, 14);

// The first release of the major, which any later one satisfies.
U8G2GL_REQUIRE_RUNTIME_AT_LEAST(U8G2GL_VERSION_MAJOR, 0, 0);

int main() {
    return 0;
}
