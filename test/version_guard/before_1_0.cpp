/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: test/version_guard/before_1_0.cpp
 *
 * Purpose: Stands in for a project generated for schema 0.7, the last before
 *          1.0, and built against this runtime. It MUST NOT compile: 1.0
 *          changed what 0.7 files may say, so the code has to be generated
 *          again.
 *
 * Description: Built only by the CTest
 *              VersionGuard.SchemaBeforeOneZeroFailsToCompile, which passes only
 *              if the build output contains the guard's message naming 0.7. The
 *              literal (0, 7) is written the way generated code writes it.
 */
#include "core/u8g2gl_version.h"

U8G2GL_REQUIRE_SCHEMA_VERSION(0, 7);

int main() {
    return 0;
}
