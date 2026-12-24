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
 *              schema (an equality) and one for the runtime (a floor). The
 *              runtime floor has two forms: the current one compares
 *              MAJOR.MINOR.PATCH, and the older MAJOR.MINOR one stays so code
 *              generated before it still compiles.
 *
 * Exported Constants:
 *
 *     Runtime version:
 *     - U8G2GL_VERSION_MAJOR, U8G2GL_VERSION_MINOR, U8G2GL_VERSION_PATCH
 *
 *     Supported schema:
 *     - U8G2GL_SCHEMA_VERSION_MAJOR: the schema major generated code must match
 *     - U8G2GL_SCHEMA_VERSION_MINOR: the schema minor; must also match while the major is 0
 *
 * Exported Macros:
 * - U8G2GL_REQUIRE_SCHEMA_VERSION(): compile-time refusal of a mismatched schema version
 * - U8G2GL_REQUIRE_RUNTIME_AT_LEAST(): compile-time refusal of a runtime older than
 *                                      the MAJOR.MINOR.PATCH floor the code was
 *                                      generated for (what the generator emits)
 * - U8G2GL_REQUIRE_RUNTIME_VERSION():  the older MAJOR.MINOR floor, kept for code
 *                                      generated before the PATCH-aware one
 * - U8G2GL_VERSION_STR(), U8G2GL_VERSION_STR_(): stringify a version number,
 *                                      for the refusal messages
 */
#ifndef U8G2GL_VERSION_H
#define U8G2GL_VERSION_H

// Plain integer macros rather than constexpr: CMakeLists.txt parses them with a
// regex at configure time, and a preprocessor #if can test them.

#define U8G2GL_VERSION_MAJOR 0  ///< Runtime major version
#define U8G2GL_VERSION_MINOR 28 ///< Runtime minor version
#define U8G2GL_VERSION_PATCH 3  ///< Runtime patch version

// Schemas 0.5 and 0.6 add only Palette metadata on <api> (0.5 the label,
// category and description, 0.6 the icon), which the designer reads and no
// generated file carries. Schema 0.7 adds U8G2's two mirror rotations, which
// generated code passes to the board's constructor as U8G2's own U8G2_MIRROR
// macros, and removes the pin attributes, which no generated file ever
// carried. So the runtime's behaviour is unchanged by all three. The minor
// still moves with them: while the major is 0, U8G2GL_REQUIRE_SCHEMA_VERSION()
// compares the minor exactly, and code generated for 0.7 must compile here.
#define U8G2GL_SCHEMA_VERSION_MAJOR 0  ///< Schema major this runtime implements
#define U8G2GL_SCHEMA_VERSION_MINOR 7  ///< Schema minor this runtime implements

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
 * U8G2GL_REQUIRE_SCHEMA_VERSION(0, 4);
 * @endcode
 *
 * As §16 specifies, the runtime refuses to compile against a mismatched
 * **schema** version: the major version, and **also the minor version while
 * the major is 0**. Before 1.0, breaking changes land in minor bumps (§15.4), so
 * checking only the major would let a project generated for 0.3 compile against
 * a 0.4 runtime without any error. From 1.0 on, only the major is compared.
 *
 * This guard answers "does this runtime implement the vocabulary the code was
 * written for?", which only equality can. The separate question "does this
 * runtime have the API the code calls?" is U8G2GL_REQUIRE_RUNTIME_AT_LEAST()
 * (the older MAJOR.MINOR form is U8G2GL_REQUIRE_RUNTIME_VERSION()).
 * The CLI and runtime are versioned independently
 * (.agents/rules/03-versioning.md).
 *
 * The refusal message names both versions — the one the code was generated for
 * and the one this runtime implements.
 *
 * @param major Schema major version the generated code was produced for.
 * @param minor Schema minor version the generated code was produced for.
 *              Compared only while the major is 0.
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
 * U8G2GL_REQUIRE_RUNTIME_AT_LEAST(0, 11, 1);
 * @endcode
 *
 * A **floor**, not an equality: the major must be equal, and this runtime's
 * MINOR.PATCH must be at least @p minor.@p patch. The minor is compared
 * first, so runtime 0.12.0 satisfies a floor of 0.11.5.
 *
 * The patch is compared because the runtime's PATCH goes up once per merged
 * pull request, and new API can arrive in a PATCH
 * (.agents/rules/03-versioning.md). A floor on MAJOR.MINOR alone would let
 * code generated for 0.11.1 compile against 0.11.0 and fail on a missing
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

/**
 * @brief The older floor: refuse to compile unless the runtime has the major, and at least the minor, the code was generated for.
 *
 * **Kept for code generated before U8G2GL_REQUIRE_RUNTIME_AT_LEAST() (runtime
 * 0.11.0 and earlier, CLI 0.15.1 and earlier).** That code calls this form,
 * and committed `generated/` directories must keep compiling against newer
 * runtimes. The generator no longer emits it, because it does not compare the
 * patch.
 *
 * Such code invokes this once, at namespace scope, with the runtime version
 * its generator was built beside (§16):
 *
 * @code
 * #include "core/u8g2gl_version.h"
 * U8G2GL_REQUIRE_RUNTIME_VERSION(0, 9);
 * @endcode
 *
 * Unlike the schema guard this is a **floor**, not an equality: the major must
 * be equal and this runtime's minor must be at least @p minor, at every version
 * (§16). API accretes, so a newer runtime minor still has everything the code
 * calls, and comparing the minor only while the major is 0 would ignore it from
 * 1.0 on, where new API arrives in minor releases. The patch is not compared.
 *
 * The refusal message names both versions: the floor the code was generated for
 * and the version of this runtime.
 *
 * A runtime that predates this macro cannot refuse by itself, so code generated
 * for it guards the call with `#ifndef U8G2GL_REQUIRE_RUNTIME_VERSION`, an
 * `#error` naming the floor, and an `#else` holding the call (§16).
 *
 * @param major Runtime major version the generated code requires; must equal this runtime's.
 * @param minor Lowest runtime minor version the generated code requires.
 */
#define U8G2GL_REQUIRE_RUNTIME_VERSION(major, minor)                              \
    static_assert((major) == U8G2GL_VERSION_MAJOR &&                              \
                  (minor) <= U8G2GL_VERSION_MINOR,                                \
        "U8G2GL runtime too old or mismatched: this code was generated for "      \
        "runtime major " U8G2GL_VERSION_STR(major) ", minor "                     \
        U8G2GL_VERSION_STR(minor)                                                 \
        " or later, but this runtime is "                                         \
        U8G2GL_VERSION_STR(U8G2GL_VERSION_MAJOR) "."                              \
        U8G2GL_VERSION_STR(U8G2GL_VERSION_MINOR) "."                              \
        U8G2GL_VERSION_STR(U8G2GL_VERSION_PATCH)                                  \
        ". Update the u8g2gl runtime library, or regenerate with a u8g2gl CLI "   \
        "matching the runtime.")

#endif // U8G2GL_VERSION_H
