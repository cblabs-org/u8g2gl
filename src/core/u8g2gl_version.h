/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/u8g2gl_version.h
 *
 * Purpose: Lets a generated file refuse to compile against a runtime it was not
 *          generated for (§16). The generator and the runtime are built and
 *          shipped separately but consumed together, so a stale `generated/`
 *          directory would otherwise fail mysteriously — as a missing symbol, a
 *          wrong argument, or worse, not at all. This header turns that into
 *          one named compile error at the top of the generated file.
 *
 *          Also the single source of the runtime's own version. CMakeLists.txt
 *          reads these macros at configure time and refuses to configure if its
 *          `project(... VERSION)` disagrees, so the two cannot drift silently
 *          (.agents/rules/03-versioning.md).
 *
 * Description: Runtime version, the schema version this runtime implements, and
 *              the static_assert hooks a generated header invokes: one for the
 *              schema (the major) and one for the runtime (a floor on
 *              MAJOR.MINOR.PATCH).
 *
 * Exported Constants:
 *
 *     Runtime version:
 *     - U8G2GL_VERSION_MAJOR, U8G2GL_VERSION_MINOR, U8G2GL_VERSION_PATCH
 *
 *     Supported schema:
 *     - U8G2GL_SCHEMA_VERSION_MAJOR: the schema major generated code must match
 *     - U8G2GL_SCHEMA_VERSION_MINOR: the schema minor; not compared from 1.0 on
 *
 * Exported Macros:
 * - U8G2GL_REQUIRE_SCHEMA_VERSION(): compile-time refusal of a mismatched schema version
 * - U8G2GL_REQUIRE_RUNTIME_AT_LEAST(): compile-time refusal of a runtime older than
 *                                      the MAJOR.MINOR.PATCH floor the code was
 *                                      generated for (what the generator emits)
 * - U8G2GL_VERSION_STR(), U8G2GL_VERSION_STR_(): stringify a version number,
 *                                      for the refusal messages
 */
#ifndef U8G2GL_VERSION_H
#define U8G2GL_VERSION_H

// Plain integer macros rather than constexpr: CMakeLists.txt parses them with a
// regex at configure time, and a preprocessor #if can test them.

#define U8G2GL_VERSION_MAJOR 1  ///< Runtime major version
#define U8G2GL_VERSION_MINOR 2  ///< Runtime minor version
#define U8G2GL_VERSION_PATCH 3  ///< Runtime patch version

// The schema the generator writes for in the same tree. Generated code compiles
// here when its schema major is this one: see U8G2GL_REQUIRE_SCHEMA_VERSION().
#define U8G2GL_SCHEMA_VERSION_MAJOR 1  ///< Schema major this runtime implements
#define U8G2GL_SCHEMA_VERSION_MINOR 1  ///< Schema minor this runtime implements

/// @cond INTERNAL
// Two-level stringification so a macro argument is expanded before # applies:
// the refusal message then shows "0.3", not "major.minor".
#define U8G2GL_VERSION_STR_(x) #x
#define U8G2GL_VERSION_STR(x) U8G2GL_VERSION_STR_(x)
/// @endcond

/**
 * @brief Refuse to compile if generated code targets a different schema version.
 *
 * A generated header invokes this once, at namespace scope, with the schema
 * version recorded in its own header comment (§13.9):
 *
 * @code
 * #include "core/u8g2gl_version.h"
 * U8G2GL_REQUIRE_SCHEMA_VERSION(1, 0);
 * @endcode
 *
 * As §16 specifies, the runtime refuses to compile code generated for another
 * **schema** major. The minor is not compared: from 1.0 a minor version only
 * adds (§15.4), so code generated for schema 1.0 compiles with every 1.x
 * runtime. Under major 0 a minor could break, so there the minor had to match
 * as well; the condition keeps that half, so that it states the rule for every
 * schema version there has been.
 *
 * This guard answers "does this runtime implement the vocabulary the code was
 * written for?". The separate question "does this
 * runtime have the API the code calls?" is U8G2GL_REQUIRE_RUNTIME_AT_LEAST().
 * The CLI and runtime are versioned independently
 * (.agents/rules/03-versioning.md).
 *
 * The refusal message names both versions — the one the code was generated for
 * and the one this runtime implements.
 *
 * @param major Schema major version the generated code was produced for.
 * @param minor Schema minor version the generated code was produced for.
 *              Named in the message; compared only under major 0.
 */
#define U8G2GL_REQUIRE_SCHEMA_VERSION(major, minor)                               \
    static_assert((major) == U8G2GL_SCHEMA_VERSION_MAJOR &&                       \
                  ((major) != 0 || (minor) == U8G2GL_SCHEMA_VERSION_MINOR),       \
        "U8G2GL schema version mismatch: this code was generated for schema "     \
        U8G2GL_VERSION_STR(major) "." U8G2GL_VERSION_STR(minor)                   \
        ", but this runtime implements schema "                                   \
        U8G2GL_VERSION_STR(U8G2GL_SCHEMA_VERSION_MAJOR) "."                       \
        U8G2GL_VERSION_STR(U8G2GL_SCHEMA_VERSION_MINOR)                           \
        ". Regenerate with a u8g2gl CLI matching the runtime, or use a matching " \
        "runtime.")

/**
 * @brief Refuse to compile unless the runtime has the major, and at least the minor.patch, the code was generated for.
 *
 * A generated header invokes this once, at namespace scope, with the runtime
 * version the generator was built beside (§16):
 *
 * @code
 * #include "core/u8g2gl_version.h"
 * U8G2GL_REQUIRE_RUNTIME_AT_LEAST(1, 0, 0);
 * @endcode
 *
 * A **floor**, not an equality: the major must be equal, and this runtime's
 * MINOR.PATCH must be at least @p minor.@p patch. The minor is compared
 * first, so runtime 1.2.0 satisfies a floor of 1.1.5.
 *
 * The patch is compared because the runtime's PATCH goes up once per merged
 * pull request, and new API can arrive in a PATCH
 * (.agents/rules/03-versioning.md). A floor on MAJOR.MINOR alone would let
 * code generated for 1.1.1 compile against 1.1.0 and fail on a missing
 * symbol, or not at all until a later edit reached the gap, which is the
 * failure this guard exists to prevent.
 *
 * The refusal message names both versions: the floor the code was generated
 * for and the version of this runtime.
 *
 * Every runtime that lacks this macro is older than 0.11.1, the version that
 * introduced it, so generated code guards the call with
 * `#ifndef U8G2GL_REQUIRE_RUNTIME_AT_LEAST`, an `#error` naming the floor, and
 * an `#else` holding the call (§16).
 *
 * @param major Runtime major version the generated code requires; must equal this runtime's.
 * @param minor Lowest runtime minor version the generated code requires.
 * @param patch Lowest runtime patch the generated code requires, when the minor is equal.
 */
#define U8G2GL_REQUIRE_RUNTIME_AT_LEAST(major, minor, patch)                      \
    static_assert((major) == U8G2GL_VERSION_MAJOR &&                              \
                  ((minor) < U8G2GL_VERSION_MINOR ||                              \
                   ((minor) == U8G2GL_VERSION_MINOR &&                            \
                    (patch) <= U8G2GL_VERSION_PATCH)),                            \
        "U8G2GL runtime too old or mismatched: this code was generated for "      \
        "runtime " U8G2GL_VERSION_STR(major) "." U8G2GL_VERSION_STR(minor) "."    \
        U8G2GL_VERSION_STR(patch)                                                 \
        " or later within that major, but this runtime is "                       \
        U8G2GL_VERSION_STR(U8G2GL_VERSION_MAJOR) "."                              \
        U8G2GL_VERSION_STR(U8G2GL_VERSION_MINOR) "."                              \
        U8G2GL_VERSION_STR(U8G2GL_VERSION_PATCH)                                  \
        ". Update the u8g2gl runtime library, or regenerate with a u8g2gl CLI "   \
        "matching the runtime.")

#endif // U8G2GL_VERSION_H
