include(GoogleTest)

# Every target here is a host test. Many define ARDUINO, because a firmware
# build does and it changes U8G2's class, but against test/real_u8g2/'s stub
# Print, which has write() only. U8G2GL_HOST_TEST says so, so code that would
# use Arduino's full Print on a real Arduino build does not here: u8g2gl_log
# derives from Print only when ARDUINO is defined and neither this nor
# U8G2GL_EDITOR is. test_log_print takes it away again, to
# compile that Arduino path against a fuller Print.
add_compile_definitions(U8G2GL_HOST_TEST)

# Every runtime the tests compile stops, with a message, on a binding with no
# pool or a subject with no free observer slot (u8g2gl_config.h). Without this a
# generated capacity that came out too small would only return false, which
# generated code does not check. -DU8G2GL_TESTS_DEBUG=OFF runs the suite against
# the runtime as firmware gets it.
if(U8G2GL_TESTS_DEBUG)
  add_compile_definitions(U8G2GL_DEBUG)
endif()

# gtest_discover_tests runs each test binary at build time to list its tests,
# and fails the build if that takes longer than its default 5 s. A cold,
# unbounded `cmake --build -j` links every test binary at once, and freshly
# linked binaries can take longer than that to start on macOS: the build then
# fails although every test passes. DISCOVERY_MODE PRE_TEST would move
# discovery to ctest time, but needs CMake 3.18 and the floor is 3.16, so the
# timeout is raised instead. Set once here; every test target registers
# through u8g2gl_discover_tests().
set(U8G2GL_GTEST_DISCOVERY_TIMEOUT 60 CACHE STRING
    "Seconds gtest_discover_tests may wait for a test binary to list its tests")

# Registers a test target's tests with ctest, as gtest_discover_tests does,
# with the timeout above.
function(u8g2gl_discover_tests target)
  gtest_discover_tests(${target} DISCOVERY_TIMEOUT ${U8G2GL_GTEST_DISCOVERY_TIMEOUT})
endfunction()

# --- Generated code with no project include path (A-1 WO3) ---
# u8g2gl_stage_project() and u8g2gl_driver_includes(): see the module. Shared
# with wasm/, which compiles fixtures the same way.
include(${PROJECT_SOURCE_DIR}/cmake/U8g2glStaging.cmake)

add_executable(test_smoke
    test_smoke.cpp
)

target_include_directories(test_smoke PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_smoke PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_smoke PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_smoke)

# Includes only the umbrella header ([D-23]): a public header missing from
# u8g2gl.h fails this build rather than a user's first sketch.
add_executable(test_umbrella
    test_umbrella.cpp
)
target_include_directories(test_umbrella PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)
target_link_libraries(test_umbrella PRIVATE
    u8g2gl
    GTest::gtest_main
)
target_compile_options(test_umbrella PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_umbrella)

add_executable(test_obj
    test_obj.cpp
)

target_include_directories(test_obj PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_obj PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_obj PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_obj)

# --- Series (design_spec §8.1): the ring, its types and who it tells ---
add_executable(test_series
    test_series.cpp
)
target_include_directories(test_series PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)
target_link_libraries(test_series PRIVATE
    u8g2gl
    GTest::gtest_main
)
target_compile_options(test_series PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_series)

# --- Collection storage (design_spec §9.2): the row view's layout and checks ---
add_executable(test_rows
    test_rows.cpp
)

target_include_directories(test_rows PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_rows PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_rows PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_rows)

add_executable(test_format
    test_format.cpp
)

target_link_libraries(test_format PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_format PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_format)

add_executable(test_style
    test_style.cpp
)

target_include_directories(test_style PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_style PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_style PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_style)

add_executable(test_core
    test_core.cpp
)

target_include_directories(test_core PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_core PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_core PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_core)

add_executable(test_label
    test_label.cpp
)

target_include_directories(test_label PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_label PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_label PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_label)

# --- The two label classes (design_spec §6.3) ---
add_executable(test_label_classes
    test_label_classes.cpp
)

target_include_directories(test_label_classes PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_label_classes PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_label_classes PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_label_classes)

# A plain label refuses a scrolling mode at compile time, naming the fix. Built
# by CTest as the version guard's cases are (below): plain_scroll must fail with
# that message, scroll_label, the fix, must compile.
foreach(_guard_case plain_scroll plain_wrap scroll_label)
    add_library(label_guard_${_guard_case} OBJECT EXCLUDE_FROM_ALL
        label_guard/${_guard_case}.cpp
    )
    target_include_directories(label_guard_${_guard_case} PRIVATE
        ${PROJECT_SOURCE_DIR}/src
        ${CMAKE_CURRENT_SOURCE_DIR}/stubs
    )
    target_compile_options(label_guard_${_guard_case} PRIVATE
        -Wall -Wextra -Wpedantic
    )
endforeach()

add_test(NAME LabelGuard.ScrollingAPlainLabelFailsNamingTheFix
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target label_guard_plain_scroll
)
set_tests_properties(LabelGuard.ScrollingAPlainLabelFailsNamingTheFix PROPERTIES
    PASS_REGULAR_EXPRESSION "a u8g2gl_label cannot scroll\\. Set long_mode=.*on this label in the design, or declare a u8g2gl_scroll_label"
)
add_test(NAME LabelGuard.WrappingAPlainLabelFailsNamingTheFix
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target label_guard_plain_wrap
)
set_tests_properties(LabelGuard.WrappingAPlainLabelFailsNamingTheFix PROPERTIES
    PASS_REGULAR_EXPRESSION "this label cannot wrap\\. Set long_mode=.*on it in the design, or declare a u8g2gl_wrap_label"
)
add_test(NAME LabelGuard.ScrollingAScrollLabelCompiles
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target label_guard_scroll_label
)

# An element keeps a pointer to the style it is given, so a style that is gone by
# the end of the line must not compile. A constant or a variable must.
foreach(_guard_case temporary_style constant_style)
    add_library(style_guard_${_guard_case} OBJECT EXCLUDE_FROM_ALL
        style_guard/${_guard_case}.cpp
    )
    target_include_directories(style_guard_${_guard_case} PRIVATE
        ${PROJECT_SOURCE_DIR}/src
        ${CMAKE_CURRENT_SOURCE_DIR}/stubs
    )
    target_compile_options(style_guard_${_guard_case} PRIVATE
        -Wall -Wextra -Wpedantic
    )
endforeach()

add_test(NAME StyleGuard.ATemporaryStyleFails
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target style_guard_temporary_style
)
set_tests_properties(StyleGuard.ATemporaryStyleFails PROPERTIES
    PASS_REGULAR_EXPRESSION "deleted (member )?function"
)
add_test(NAME StyleGuard.AConstantOrVariableStyleCompiles
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target style_guard_constant_style
)

# A program with only a plain label links no scrolling code; one with a
# scrolling label does, which proves the check can see it.
foreach(_link_case plain scroll)
    add_executable(label_link_${_link_case} label_guard/link_label.cpp)
    target_include_directories(label_link_${_link_case} PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/stubs)
    target_link_libraries(label_link_${_link_case} PRIVATE u8g2gl)
    target_compile_options(label_link_${_link_case} PRIVATE -Wall -Wextra -Wpedantic)
endforeach()
target_compile_definitions(label_link_plain PRIVATE LABEL_CLASS=u8g2gl_label)
target_compile_definitions(label_link_scroll PRIVATE LABEL_CLASS=u8g2gl_scroll_label)
add_test(NAME LabelLink.APlainLabelLinksNoScrollingCode
    COMMAND ${CMAKE_COMMAND} -DNM=${CMAKE_NM} -DPROGRAM=$<TARGET_FILE:label_link_plain> -DEXPECT=ABSENT
            -P ${CMAKE_CURRENT_SOURCE_DIR}/label_guard/check_symbols.cmake
)
add_test(NAME LabelLink.AScrollLabelLinksIt
    COMMAND ${CMAKE_COMMAND} -DNM=${CMAKE_NM} -DPROGRAM=$<TARGET_FILE:label_link_scroll> -DEXPECT=PRESENT
            -P ${CMAKE_CURRENT_SOURCE_DIR}/label_guard/check_symbols.cmake
)

add_executable(test_xbm
    test_xbm.cpp
)

target_include_directories(test_xbm PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_xbm PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_xbm PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_xbm)

add_executable(test_glyph
    test_glyph.cpp
)

target_include_directories(test_glyph PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_glyph PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_glyph PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_glyph)

add_executable(test_progress_bar
    test_progress_bar.cpp
)

target_include_directories(test_progress_bar PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_progress_bar PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_progress_bar PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_progress_bar)

add_executable(test_clock
    test_clock.cpp
)

target_include_directories(test_clock PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_clock PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_clock PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_clock)

add_executable(test_timer
    test_timer.cpp
)

target_include_directories(test_timer PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_timer PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_timer PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_timer)

add_executable(test_resume
    test_resume.cpp
)

target_include_directories(test_resume PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_resume PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_resume PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_resume)

add_executable(test_wall_clock
    test_wall_clock.cpp
)

target_include_directories(test_wall_clock PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_wall_clock PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_wall_clock PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_wall_clock)

add_executable(test_switch
    test_switch.cpp
)

target_include_directories(test_switch PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_switch PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_switch PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_switch)

add_executable(test_button
    test_button.cpp
)

target_include_directories(test_button PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_button PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_button PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_button)

add_executable(test_radius_honoured
    test_radius_honoured.cpp
)

target_include_directories(test_radius_honoured PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_radius_honoured PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_radius_honoured PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_radius_honoured)

# Its own executable: a set_radius() in the same process could hide what it checks.
add_executable(test_public_rounded
    test_public_rounded.cpp
)

target_include_directories(test_public_rounded PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_public_rounded PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_public_rounded PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_public_rounded)

add_executable(test_sizeof_report
    test_sizeof_report.cpp
)

target_include_directories(test_sizeof_report PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_sizeof_report PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_sizeof_report PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_sizeof_report)

add_executable(test_draw
    test_draw.cpp
)

target_include_directories(test_draw PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_draw PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_draw PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_draw)


# --- What U8G2GL_DEBUG changes, with it and without ---
# test_binding_pool holds who owns the binding pool (§16): binding with none, a
# pool set with u8g2gl_set_binding_pool() or U8G2GL_SET_BINDING_POOL(), and every
# refusal. It, test_binding and test_subject each run against two runtimes, so
# every ctest run checks both answers to a limit that is hit: `_debug`, where it
# stops with a message, and `_release`, what firmware gets, where the call only
# returns false.
foreach(_runtime debug release)
    add_library(u8g2gl_${_runtime} STATIC ${U8G2GL_RUNTIME_SOURCES})
    target_include_directories(u8g2gl_${_runtime} PUBLIC
        ${PROJECT_SOURCE_DIR}/src
        ${CMAKE_CURRENT_SOURCE_DIR}/stubs
    )
    # -U and -D as options: flags follow the directory's definitions on the
    # command line, so these win over U8G2GL_TESTS_DEBUG either way.
    if(_runtime STREQUAL "debug")
        target_compile_options(u8g2gl_${_runtime} PUBLIC -UU8G2GL_DEBUG -DU8G2GL_DEBUG)
    else()
        target_compile_options(u8g2gl_${_runtime} PUBLIC -UU8G2GL_DEBUG)
    endif()
    target_compile_options(u8g2gl_${_runtime} PRIVATE -Wall -Wextra -Wpedantic)

    foreach(_test test_binding_pool test_binding test_subject)
        add_executable(${_test}_${_runtime} ${_test}.cpp)
        target_link_libraries(${_test}_${_runtime} PRIVATE
            u8g2gl_${_runtime}
            GTest::gtest_main
        )
        target_compile_options(${_test}_${_runtime} PRIVATE -Wall -Wextra -Wpedantic)
        # ctest names tests by suite, so the two programs' tests need telling apart.
        gtest_discover_tests(${_test}_${_runtime}
            TEST_SUFFIX .${_runtime}
            DISCOVERY_TIMEOUT ${U8G2GL_GTEST_DISCOVERY_TIMEOUT}
        )
    endforeach()
endforeach()

# --- The per-object binding cap, at its widest ---
add_executable(test_binding_wide_cap
    test_binding_wide_cap.cpp
)

target_include_directories(test_binding_wide_cap PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_binding_wide_cap PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_binding_wide_cap PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_binding_wide_cap)

# --- Runtime version (u8g2gl_version.h, §16) ---

add_executable(test_version
    test_version.cpp
)

target_include_directories(test_version PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)

target_link_libraries(test_version PRIVATE
    u8g2gl
    GTest::gtest_main
)

target_compile_options(test_version PRIVATE
    -Wall -Wextra -Wpedantic
)

# Hand the test CMake's own idea of the version, so it can compare the header
# against it at run time as well as the configure-time check in the root file.
target_compile_definitions(test_version PRIVATE
    U8G2GL_CMAKE_VERSION_MAJOR=${PROJECT_VERSION_MAJOR}
    U8G2GL_CMAKE_VERSION_MINOR=${PROJECT_VERSION_MINOR}
    U8G2GL_CMAKE_VERSION_PATCH=${PROJECT_VERSION_PATCH}
)

u8g2gl_discover_tests(test_version)

# --- Schema version guard: proven by real compiles ---
# A refusal to compile cannot be tested from inside a program that compiled. So
# throwaway targets, excluded from the normal build, are built by CTest. Those
# that must be refused pass only if the build fails *with the guard's own
# message*, naming the versions involved. Matching the message rather than just
# a non-zero exit means an unrelated break (a bad include path, a typo) fails the
# test instead of passing it. The compiling cases are the controls that prove the
# harness itself can build.
#
#   match          — the runtime's own schema macros; must compile
#   schema_1_0     — literal (1, 0); must compile on every 1.x runtime
#   schema_minor   — a made-up schema 1.3 runtime takes code for 1.0, 1.3 and
#                    1.4: from 1.0 the minor is not compared (§16)
#   mismatch       — schema major + 1; must be refused
#   before_1_0     — literal (0, 7), the last schema before 1.0; must be refused
#
# The runtime requirement is a floor, not an equality (§16), so it has its own
# cases, written so that a version bump needs no edit here:
#
#   runtime_at_least_match — floor equal to this runtime's major.minor.patch; must compile
#   runtime_at_least_newer — floor one patch below, and one minor below with a
#                            higher patch; must compile (a floor, not equality)
#   runtime_patch_short    — floor one patch above; must be refused, naming both
#   runtime_older          — floor one minor above; must be refused, naming both
#   runtime_major          — floor major + 1; must be refused
#
# And one case for the runtime the check most exists to catch, one that predates
# U8G2GL_REQUIRE_RUNTIME_AT_LEAST. It compiles the committed generated config
# against a frozen copy of the 0.6.0 header, so what is tested is emitted text.
# Its control, version_guard_generated_config, reaches the same header the way
# the header's own advice says (§16): U8G2GL_GENERATED_CONFIG names it and
# u8g2gl_config.h includes it.

foreach(_guard_case match schema_1_0 schema_minor mismatch before_1_0)
    add_executable(version_guard_${_guard_case} EXCLUDE_FROM_ALL
        version_guard/${_guard_case}.cpp
    )
    target_include_directories(version_guard_${_guard_case} PRIVATE
        ${PROJECT_SOURCE_DIR}/src
    )
    target_compile_options(version_guard_${_guard_case} PRIVATE
        -Wall -Wextra -Wpedantic
    )
endforeach()

add_test(NAME VersionGuard.MatchingSchemaMajorCompiles
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target version_guard_match
)
add_test(NAME VersionGuard.SchemaOneZeroCompiles
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target version_guard_schema_1_0
)
add_test(NAME VersionGuard.SchemaMinorIsNotCompared
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target version_guard_schema_minor
)
add_test(NAME VersionGuard.MismatchedSchemaMajorFailsToCompile
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target version_guard_mismatch
)
set_tests_properties(VersionGuard.MismatchedSchemaMajorFailsToCompile PROPERTIES
    # mismatch.cpp passes an expression (major + 1), which the message spells
    # as written, so match the shape of the message rather than the number.
    PASS_REGULAR_EXPRESSION "U8G2GL schema version mismatch: this code was generated for schema [^,]+, but this runtime implements schema [0-9]+\\.[0-9]+"
)
add_test(NAME VersionGuard.SchemaBeforeOneZeroFailsToCompile
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target version_guard_before_1_0
)
set_tests_properties(VersionGuard.SchemaBeforeOneZeroFailsToCompile PROPERTIES
    PASS_REGULAR_EXPRESSION "U8G2GL schema version mismatch: this code was generated for schema 0\\.7, but this runtime implements schema 1\\.[0-9]+"
)
foreach(_guard_case runtime_older runtime_major runtime_at_least_match runtime_at_least_newer runtime_patch_short)
    add_executable(version_guard_${_guard_case} EXCLUDE_FROM_ALL
        version_guard/${_guard_case}.cpp
    )
    target_include_directories(version_guard_${_guard_case} PRIVATE
        ${PROJECT_SOURCE_DIR}/src
    )
    target_compile_options(version_guard_${_guard_case} PRIVATE
        -Wall -Wextra -Wpedantic
    )
endforeach()

# Two builds of one translation unit that includes the committed generated
# config. The frozen 0.6.0 runtime has no u8g2gl_config.h hook, so that build
# includes the header directly, as a generated unit does; the control defines
# U8G2GL_GENERATED_CONFIG and reaches it through the real u8g2gl_config.h.
set(_guard_generated_dir ${PROJECT_SOURCE_DIR}/test/generated_fixture/generated)
add_executable(version_guard_pre_macro EXCLUDE_FROM_ALL
    version_guard/pre_macro/include_generated_config.cpp
)
target_include_directories(version_guard_pre_macro PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/version_guard/pre_macro
    ${_guard_generated_dir}
)
add_executable(version_guard_generated_config EXCLUDE_FROM_ALL
    version_guard/pre_macro/include_generated_config.cpp
)
target_include_directories(version_guard_generated_config PRIVATE
    ${PROJECT_SOURCE_DIR}/src
)
target_compile_definitions(version_guard_generated_config PRIVATE
    U8G2GL_GENERATED_CONFIG="${_guard_generated_dir}/u8g2gl_generated_config.h"
)
foreach(_guard_case pre_macro generated_config)
    target_compile_options(version_guard_${_guard_case} PRIVATE -Wall -Wextra -Wpedantic)
endforeach()

add_test(NAME VersionGuard.OlderRuntimeFailsToCompile
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target version_guard_runtime_older
)
set_tests_properties(VersionGuard.OlderRuntimeFailsToCompile PROPERTIES
    # The floor is an expression (minor + 1), which the message spells as
    # written; the runtime's own version is exact, from this project's version.
    PASS_REGULAR_EXPRESSION "U8G2GL runtime too old or mismatched: this code was generated for runtime .+ or later within that major, but this runtime is ${PROJECT_VERSION_MAJOR}\\.${PROJECT_VERSION_MINOR}\\.${PROJECT_VERSION_PATCH}\\."
)
add_test(NAME VersionGuard.MismatchedRuntimeMajorFailsToCompile
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target version_guard_runtime_major
)
set_tests_properties(VersionGuard.MismatchedRuntimeMajorFailsToCompile PROPERTIES
    PASS_REGULAR_EXPRESSION "U8G2GL runtime too old or mismatched: this code was generated for runtime .+ or later within that major, but this runtime is ${PROJECT_VERSION_MAJOR}\\.${PROJECT_VERSION_MINOR}\\.${PROJECT_VERSION_PATCH}\\."
)
add_test(NAME VersionGuard.RuntimeAtLeastMatchCompiles
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target version_guard_runtime_at_least_match
)
add_test(NAME VersionGuard.NewerRuntimeAtLeastCompiles
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target version_guard_runtime_at_least_newer
)
add_test(NAME VersionGuard.RuntimeOnePatchShortFailsToCompile
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target version_guard_runtime_patch_short
)
set_tests_properties(VersionGuard.RuntimeOnePatchShortFailsToCompile PROPERTIES
    # The floor is an expression (patch + 1), which the message spells as
    # written; the runtime's own version is exact, from this project's version.
    PASS_REGULAR_EXPRESSION "U8G2GL runtime too old or mismatched: this code was generated for runtime .+ or later within that major, but this runtime is ${PROJECT_VERSION_MAJOR}\\.${PROJECT_VERSION_MINOR}\\.${PROJECT_VERSION_PATCH}\\."
)
add_test(NAME VersionGuard.GeneratedConfigCompiles
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target version_guard_generated_config
)
add_test(NAME VersionGuard.PreMacroRuntimeFailsByName
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target version_guard_pre_macro
)
set_tests_properties(VersionGuard.PreMacroRuntimeFailsByName PROPERTIES
    # The #error text the emitted guard carries; it must name the floor the
    # generated code needs, which is this runtime's major.minor.patch.
    PASS_REGULAR_EXPRESSION "requires u8g2gl runtime ${PROJECT_VERSION_MAJOR}\\.${PROJECT_VERSION_MINOR}\\.${PROJECT_VERSION_PATCH} or newer"
)

# --- Real U8G2 acceptance target (WO4c) ---
# Every other target compiles the runtime against test/stubs/U8g2lib.h, and a
# stub can offer an API real U8G2 lacks: getFont() did, and nothing noticed. This
# target compiles the runtime's own sources against U8G2's real headers from the
# pinned submodule (extern/u8g2, tag 2.36.18) instead, so an API or type mismatch
# is a build failure here rather than on someone's hardware.
#
#   - ARDUINO is defined because every firmware build defines it, and it changes
#     the U8G2 class (it derives from Print). test/real_u8g2/ supplies the Arduino
#     platform headers that implies — never a U8G2 declaration.
#   - U8G2's include paths are SYSTEM so its own warnings do not count; our
#     sources are still compiled with -Wall -Wextra -Wpedantic and must be clean.
#   - It is an OBJECT library: compile-only, never linked, because linking would
#     need U8G2's C sources and a hardware HAL.
#   - It is part of the normal build, so a break fails `cmake --build` outright,
#     and it is registered with CTest so the check is visible in every test run.
# U8G2GL_U8G2_DIR is set, and checked to exist, by the root CMakeLists.txt.
add_library(u8g2gl_real_u8g2 OBJECT ${U8G2GL_RUNTIME_SOURCES})
target_include_directories(u8g2gl_real_u8g2 PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(u8g2gl_real_u8g2 SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
    ${U8G2GL_U8G2_DIR}/csrc
)
target_compile_definitions(u8g2gl_real_u8g2 PRIVATE ARDUINO=10819)
target_compile_options(u8g2gl_real_u8g2 PRIVATE
    -Wall -Wextra -Wpedantic
)

add_test(NAME RealU8g2.RuntimeCompilesAgainstRealHeaders
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target u8g2gl_real_u8g2
)

# --- Large-font guard: proven by real compiles (§14.1) ---
# U8G2 compiles its fonts over 32 KB only where U8G2_USE_LARGE_FONTS is defined,
# which u8g2.h decides from the platform, but declares them everywhere. So the
# generator emits an #error for each large <builtin>, after U8G2's header. As
# with the version guard, a refusal to compile is tested by building a throwaway
# target from CTest and matching the guard's own message, which names the font,
# so an unrelated break fails the test instead of passing it.
#
#   without — the committed generated ui_fonts.cpp, against U8G2's real headers,
#             with no U8G2_USE_LARGE_FONTS: must be refused, naming the font
#   with    — the same file with -DU8G2_USE_LARGE_FONTS: must compile (the control)
#
# The "without" case must mean the same on every host. u8g2.h defines the macro
# itself when any of unix, __unix__, __arm__, __arc__, ESP8266, ESP_PLATFORM or
# __LUATOS__ is defined, and Linux compilers predefine unix and __unix__ (and,
# on 32-bit ARM, __arm__), while Apple's predefine none of them. So both cases
# undefine all seven: -U of a name never defined is harmless, and removing them
# all is what makes the test independent of which ones a host predefines. The
# control carries the same -U flags, so it also proves they break nothing else.
# Compile-only OBJECT libraries: the fonts unit is never linked here.
set(_large_font_generated_dir ${CMAKE_CURRENT_SOURCE_DIR}/large_font_guard/generated)
set(_large_font_platform_undefines
    -Uunix -U__unix__ -U__arm__ -U__arc__ -UESP8266 -UESP_PLATFORM -U__LUATOS__
)
foreach(_guard_case without with)
    add_library(large_font_guard_${_guard_case} OBJECT EXCLUDE_FROM_ALL
        ${_large_font_generated_dir}/ui_fonts.cpp
    )
    target_include_directories(large_font_guard_${_guard_case} PRIVATE
        ${PROJECT_SOURCE_DIR}/src
        ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
    )
    target_include_directories(large_font_guard_${_guard_case} SYSTEM PRIVATE
        ${U8G2GL_U8G2_DIR}/cppsrc
        ${U8G2GL_U8G2_DIR}/csrc
    )
    target_compile_definitions(large_font_guard_${_guard_case} PRIVATE ARDUINO=10819)
    target_compile_options(large_font_guard_${_guard_case} PRIVATE
        -Wall -Wextra -Wpedantic ${_large_font_platform_undefines}
    )
endforeach()
target_compile_definitions(large_font_guard_with PRIVATE U8G2_USE_LARGE_FONTS)

add_test(NAME LargeFontGuard.WithoutMacroFailsNamingTheFont
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target large_font_guard_without
)
set_tests_properties(LargeFontGuard.WithoutMacroFailsNamingTheFont PROPERTIES
    PASS_REGULAR_EXPRESSION "u8g2_font_unifont_t_gb2312 is one of U8G2's large fonts \\(over 32 KB\\)"
)
add_test(NAME LargeFontGuard.WithMacroCompiles
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target large_font_guard_with
)

# --- Real U8G2: the rounded-box radius bound, measured (PR-4R WO3) ---
# u8g2gl_coord_corner_radius() clamps to 2r <= min(w, h) because that is where
# U8G2's own drawRBox/drawRFrame stop drawing outside the box. This executable
# keeps that measurement: it links U8G2's real C sources and draws into a full
# buffer, asserting the helper's radii stay inside and one more does not.
#
#   - Its own executable, never linking `u8g2gl` or test/stubs: the stub
#     declares U8G2 too, and the two must not meet in one link. It uses only the
#     header-only u8g2gl_coord.h.
#   - The C sources are listed, not globbed: exactly what drawing into a
#     full buffer needs. u8g2_d_setup.c is left out on purpose — it holds every
#     display's setup function and would pull in every driver — so the test
#     inlines the one setup it uses. A U8G2 bump that adds a dependency fails
#     the link here, visibly.
#   - U8G2's warnings are not ours: its include path is SYSTEM and its sources
#     are built with -w, as a separate library. The test source itself is held
#     to -Wall -Wextra -Wpedantic.
enable_language(C)
set(U8G2GL_U8G2_BOUND_SOURCES
    u8g2_arc.c u8g2_box.c u8g2_buffer.c u8g2_circle.c u8g2_d_memory.c u8g2_font.c
    u8g2_hvline.c u8g2_intersection.c u8g2_kerning.c u8g2_ll_hvline.c
    u8g2_setup.c u8x8_8x8.c u8x8_byte.c u8x8_cad.c u8x8_capture.c
    u8x8_d_ssd1306_128x64_noname.c u8x8_display.c u8x8_gpio.c u8x8_setup.c
    u8x8_u16toa.c
    # The log engine (u8g2gl_log); u8log.c calls u8x8_u8toa().
    u8log.c u8log_u8g2.c u8x8_u8toa.c
)
list(TRANSFORM U8G2GL_U8G2_BOUND_SOURCES PREPEND ${U8G2GL_U8G2_DIR}/csrc/)
add_library(u8g2gl_u8g2_csrc STATIC ${U8G2GL_U8G2_BOUND_SOURCES})
target_include_directories(u8g2gl_u8g2_csrc SYSTEM PUBLIC ${U8G2GL_U8G2_DIR}/csrc)
target_compile_options(u8g2gl_u8g2_csrc PRIVATE -w)

add_executable(test_rbox_bound
    test_rbox_bound.cpp
)
target_include_directories(test_rbox_bound PRIVATE
    ${PROJECT_SOURCE_DIR}/src
)
target_compile_definitions(test_rbox_bound PRIVATE
    ARDUINO=10819
)
target_link_libraries(test_rbox_bound PRIVATE
    u8g2gl_u8g2_csrc_arduino
    GTest::gtest_main
)
target_compile_options(test_rbox_bound PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_rbox_bound)

# --- Real U8G2: drawFrame against drawRFrame at radius 0 (M-2 WO2) ---
# U8G2 alone decides whether the two set the same pixels, so this links its C
# sources and no runtime, as test_rbox_bound does.
add_executable(test_square_frame
    test_square_frame.cpp
)
target_compile_definitions(test_square_frame PRIVATE
    ARDUINO=10819
)
target_link_libraries(test_square_frame PRIVATE
    u8g2gl_u8g2_csrc_arduino
    GTest::gtest_main
)
target_compile_options(test_square_frame PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_square_frame)

# --- Real U8G2: a bound draw-call child is clipped to its container (§13.5) ---
# A drawing element inside a container is drawn inside the container's
# effective clip, as an object child is, so realisation cannot be seen
# ([D-18]). The stub only records setClipWindow(); whether a pixel is really
# kept inside is U8G2's to decide, so this executable runs the runtime against
# real U8G2: its objects come from u8g2gl_real_u8g2 (the runtime compiled
# against the real headers, above) and U8G2's C sources from
# u8g2gl_u8g2_csrc_arduino, below. Like test_rbox_bound it never links `u8g2gl` or test/stubs.
#
# U8G2's C sources are compiled a second time for it, with ARDUINO defined as
# the C++ wrapper requires: u8x8.h adds a pins[] array to u8x8_t under ARDUINO,
# so linking u8g2gl_u8g2_csrc (built without it) against the wrapper splits one
# struct into two layouts and crashes on the first call. The list is
# u8g2gl_u8g2_csrc's plus what the runtime's other draw functions call, since
# the whole runtime is linked.
# u8x8_d_sh1107.c is the 128 by 128 display test_gauge draws its largest dials on.
set(U8G2GL_U8G2_RUNTIME_SOURCES u8g2_bitmap.c u8g2_line.c u8g2_polygon.c u8x8_d_sh1107.c)
list(TRANSFORM U8G2GL_U8G2_RUNTIME_SOURCES PREPEND ${U8G2GL_U8G2_DIR}/csrc/)
add_library(u8g2gl_u8g2_csrc_arduino STATIC
    ${U8G2GL_U8G2_BOUND_SOURCES}
    ${U8G2GL_U8G2_RUNTIME_SOURCES}
)
target_include_directories(u8g2gl_u8g2_csrc_arduino PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2)
target_include_directories(u8g2gl_u8g2_csrc_arduino SYSTEM PUBLIC ${U8G2GL_U8G2_DIR}/csrc)
target_compile_definitions(u8g2gl_u8g2_csrc_arduino PUBLIC ARDUINO=10819)
target_compile_options(u8g2gl_u8g2_csrc_arduino PRIVATE -w)

add_executable(test_bound_child_clip
    test_bound_child_clip.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_bound_child_clip PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_bound_child_clip SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_bound_child_clip PRIVATE
    u8g2gl_u8g2_csrc_arduino
    GTest::gtest_main
)
target_compile_options(test_bound_child_clip PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_bound_child_clip)

# --- Real U8G2: the arc's angles, empty sweeps and thickness ---
# u8g2gl_draw_arc() converts clockwise degrees to U8G2's anticlockwise 0–255
# and refuses the sweeps U8G2 would draw as a full circle; whether the pixels
# then land where the convention says, and whether a thick arc has holes, is
# U8G2's to decide, so it is measured against the real C sources.
add_executable(test_arc_pixels
    test_arc_pixels.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_arc_pixels PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_arc_pixels SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_arc_pixels PRIVATE
    u8g2gl_u8g2_csrc_arduino
    GTest::gtest_main
)
target_compile_options(test_arc_pixels PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_arc_pixels)

# --- Real U8G2: a shape's own draw colour, inverted curves above all ---
add_executable(test_draw_color_pixels
    test_draw_color_pixels.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_draw_color_pixels PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_draw_color_pixels SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_draw_color_pixels PRIVATE
    u8g2gl_u8g2_csrc_arduino
    GTest::gtest_main
)
target_compile_options(test_draw_color_pixels PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_draw_color_pixels)

# --- Real U8G2: a polygon's fill, against an exact one ---
add_executable(test_polygon_pixels
    test_polygon_pixels.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_polygon_pixels PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_polygon_pixels SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_polygon_pixels PRIVATE
    u8g2gl_u8g2_csrc_arduino
    GTest::gtest_main
)
target_compile_options(test_polygon_pixels PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_polygon_pixels)

# --- Real U8G2: a button's shadow, corners and gap above all ---
add_executable(test_button_shadow_pixels
    test_button_shadow_pixels.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_button_shadow_pixels PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
    ${CMAKE_CURRENT_SOURCE_DIR}
)
target_include_directories(test_button_shadow_pixels SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_button_shadow_pixels PRIVATE
    u8g2gl_u8g2_csrc_arduino
    GTest::gtest_main
)
target_compile_options(test_button_shadow_pixels PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_button_shadow_pixels)

# --- Real U8G2: the arc's pixel boxes, the table the CLI's port is held to ---
# The validator measures an arc by an integer port of u8g2_draw_arc
# (cli/src/core/resolver/arc-extent.ts). This writes the real boxes for a grid
# of sweeps in the committed table's text and fails if they differ; the CLI's
# arc-extent test compares the port with the same table.
add_executable(test_arc_boxes
    test_arc_boxes.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_arc_boxes PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_arc_boxes SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_compile_definitions(test_arc_boxes PRIVATE
    U8G2GL_ARC_BOXES_PATH="${PROJECT_SOURCE_DIR}/cli/test/fixtures/u8g2-arc-boxes.json"
)
target_link_libraries(test_arc_boxes PRIVATE
    u8g2gl_u8g2_csrc_arduino
    GTest::gtest_main
)
target_compile_options(test_arc_boxes PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_arc_boxes)

# --- Real U8G2: container-edge pixel tests (§11.3, [D-18]) ---
# Guards the exclusive far-corner convention of u8g2gl_apply_clip(), wrapped
# negative origins for partially off-screen containers, and diagonal line clipping.
add_executable(test_container_edge_pixels
    test_container_edge_pixels.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_container_edge_pixels PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_container_edge_pixels SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_container_edge_pixels PRIVATE
    u8g2gl_u8g2_csrc_arduino
    GTest::gtest_main
)
target_compile_options(test_container_edge_pixels PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_container_edge_pixels)

# --- Real U8G2: an element past the panel's far edges ([D-20]) ---
# Only its on-panel part is drawn, and nothing is written past the frame
# buffer, which the test guards with bytes of its own after the last row.
add_executable(test_off_panel
    test_off_panel.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_off_panel PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_off_panel SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_off_panel PRIVATE
    u8g2gl_u8g2_csrc_arduino
    GTest::gtest_main
)
target_compile_options(test_off_panel PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_off_panel)

# --- Real U8G2: overflow="visible" clips to the parent's clip (§11.3) ---
add_executable(test_overflow
    test_overflow.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_overflow PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_overflow SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_overflow PRIVATE
    u8g2gl_u8g2_csrc_arduino
    GTest::gtest_main
)
target_compile_options(test_overflow PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_overflow)

# --- Real U8G2: ambient state established inside a render, restored after (§11.3) ---
# The state saver's faults are U8G2's to show, not the stub's: restoring a null
# font crashes only inside u8g2_SetFont(), and font position moves only real
# glyphs. Built exactly as test_bound_child_clip is, plus U8G2's font data
# (u8g2gl_u8g2_fonts_csrc, below) so a label has a real font to draw with.
add_executable(test_ambient_state
    test_ambient_state.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_ambient_state PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_ambient_state SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_ambient_state PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_ambient_state PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_ambient_state)

# --- The log widget (u8g2gl_log) ---
# test_log: what reaches U8G2's log engine, byte for byte, against the stub,
# whose engine keeps the bytes as a tape. test_log_real_u8g2: the frames, on
# real U8G2 with its fonts, as test_ambient_state is built. test_log_print: the
# real-Arduino path, where the log derives from Print, compiled
# against a fuller Print than test/real_u8g2/'s and with U8G2GL_HOST_TEST taken
# away again, so that path is built and run here too.
add_executable(test_log
    test_log.cpp
)
target_include_directories(test_log PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)
target_link_libraries(test_log PRIVATE
    u8g2gl
    GTest::gtest_main
)
target_compile_options(test_log PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_log)

add_executable(test_log_real_u8g2
    test_log_real_u8g2.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_log_real_u8g2 PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_log_real_u8g2 SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_log_real_u8g2 PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_log_real_u8g2 PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_log_real_u8g2)

add_executable(test_log_print
    test_log_print.cpp
    ${U8G2GL_RUNTIME_SOURCES}
)
# log_print/ first, so its Print.h is the one U8G2 and the log include.
target_include_directories(test_log_print PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/log_print
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_log_print SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_compile_definitions(test_log_print PRIVATE ARDUINO=10819)
target_link_libraries(test_log_print PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
# -U after the directory's -D: flags follow definitions on the command line.
target_compile_options(test_log_print PRIVATE
    -UU8G2GL_HOST_TEST
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_log_print)

# --- Real U8G2: a label's vertical alignment ---
# Where `valign` puts the text is a matter of glyph metrics, which only real
# U8G2 has: each case is compared with a reference U8G2 draws at the promised
# row. Built exactly as test_ambient_state is, with U8G2's fonts.
add_executable(test_label_valign
    test_label_valign.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_label_valign PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_label_valign SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_label_valign PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_label_valign PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_label_valign)

# --- Real U8G2: a glyph's table, index and placement ---
# Which glyph a table and index choose, and where align and valign put it, are
# matters of glyph metrics, which only real U8G2 has: the placement reference is
# a one-character u8g2gl_label in the same box. Built as test_label_valign is.
add_executable(test_glyph_pixels
    test_glyph_pixels.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_glyph_pixels PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_glyph_pixels SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_glyph_pixels PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_glyph_pixels PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_glyph_pixels)

# --- The focused look (§12.2), on real pixels ---
# Every built-in the focus ring can stop on shows focus by the button's rule:
# `invert` (as the `selected` focus style sets it) inverts its box, focus
# alone inverts the button and the switch, and never while disabled. Real
# U8G2, because the claim is about which pixels are swapped.
add_executable(test_invert_pixels
    test_invert_pixels.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_invert_pixels PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_invert_pixels SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_invert_pixels PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_invert_pixels PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_invert_pixels)

# --- Child events for C++ extensions ---
# The bubbling hook, the scope that lets an element find its ancestors, and
# each listed event, on the stub: these are matters of order and timing, not
# of pixels.
add_executable(test_child_events
    test_child_events.cpp
)
target_include_directories(test_child_events PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)
target_link_libraries(test_child_events PRIVATE
    u8g2gl
    GTest::gtest_main
)
target_compile_options(test_child_events PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_child_events)

# --- A moved container carries its contents (§7.2) ---
# set_x, set_y and set_coords on hand-built trees, as generated code lays them
# out: where the descendants are found (the open scope, the active screen, or
# no tree), nested containers, position bindings' origins, and a bound
# container, which only hand-written code may give children (Q-16).
add_executable(test_container_move
    test_container_move.cpp
)
target_include_directories(test_container_move PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)
target_link_libraries(test_container_move PRIVATE
    u8g2gl
    GTest::gtest_main
)
target_compile_options(test_container_move PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_container_move)

# --- Real U8G2: a label's dots mode ---
# Which whole glyphs fit before "...", and where the shortened text is then
# aligned, are matters of glyph metrics, which only real U8G2 has: each case is
# compared with a reference U8G2 draws by hand. Built as test_label_valign is.
add_executable(test_label_dots
    test_label_dots.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_label_dots PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_label_dots SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_label_dots PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_label_dots PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_label_dots)

# --- Real U8G2: a label measures text as it draws it ---
# A font whose "1" has a left bearing, so getUTF8Width() and the drawn width
# differ: "1 min" in a 16 px column shortens to "1...", which fits, and a text
# that fits is aligned by its drawn width. Built as test_label_dots is.
add_executable(test_label_advance
    test_label_advance.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_label_advance PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_label_advance SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_label_advance PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_label_advance PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_label_advance)

# --- Real U8G2: a font changed after an element was drawn ---
# Every class that draws text, restyled every way there is. Built as
# test_label_advance is.
add_executable(test_restyle
    test_restyle.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_restyle PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_restyle SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_restyle PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_restyle PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_restyle)

# --- Real U8G2: the button, the progress bar and the clock measure as the label ---
# Centred text centres its lit span and right-aligned text ends on the last
# column it may use, in fonts whose first glyph has a left bearing. Built as
# test_label_advance is.
add_executable(test_builtin_measure
    test_builtin_measure.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_builtin_measure PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_builtin_measure SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_builtin_measure PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_builtin_measure PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_builtin_measure)

# --- Real U8G2: a progress bar with and without its track frame ---
# Every display pixel is checked against the picture `frame` promises, worked
# out independently of the widget. Built as test_label_valign is.
add_executable(test_progress_frame
    test_progress_frame.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_progress_frame PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_progress_frame SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_progress_frame PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_progress_frame PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_progress_frame)

# --- Real U8G2: reading the clip window, and the nestable widget guard ---
# u8g2gl_get_clip() reads U8G2's state struct and u8g2gl_nested_clip narrows
# and restores through it; which pixels a window keeps is U8G2's to decide.
# Built as test_container_edge_pixels is.
add_executable(test_nested_clip
    test_nested_clip.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_nested_clip PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_nested_clip SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_nested_clip PRIVATE
    u8g2gl_u8g2_csrc_arduino
    GTest::gtest_main
)
target_compile_options(test_nested_clip PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_nested_clip)

# --- Real U8G2: a style's `border` draws a frame of that width (§10) ---
# The framework draws the outline for every element, after its render(), inside
# its clip and state guard. Whether a frame pixel really lands, is clipped, or
# is cancelled under xor is U8G2's to decide, so this runs against real U8G2,
# built exactly as test_ambient_state is, with U8G2's fonts for the widgets
# that draw text.
add_executable(test_style_border
    test_style_border.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_style_border PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_style_border SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_style_border PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_style_border PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_style_border)

# --- Real U8G2: input, focus and navigation (§12) ---
# Focus movement, presses, the screen stack and focus_style, drawn through the
# runtime compiled against real U8G2, as test_style_border is.
add_executable(test_input
    test_input.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_input PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_input SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_input PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_input PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_input)

# --- Real U8G2: the checkbox ---
# Its state and binding, and its box and tick pixel for pixel in small and large
# fonts, through the runtime compiled against real U8G2.
add_executable(test_checkbox
    test_checkbox.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_checkbox PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_checkbox SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_checkbox PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_checkbox PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_checkbox)

# --- Real U8G2: the battery and the signal ---
# Every look at every recommended size, pixel for pixel, through the runtime compiled against real U8G2.
add_executable(test_status_icons
    test_status_icons.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_status_icons PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_status_icons SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_status_icons PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_ssd1322_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_status_icons PRIVATE
    -Wall -Wextra -Wpedantic
)
target_compile_definitions(test_status_icons PRIVATE
    U8G2GL_STATUS_ICON_PICTURES="${CMAKE_CURRENT_SOURCE_DIR}/status_icons/pictures.txt"
)
u8g2gl_discover_tests(test_status_icons)

# --- Real U8G2: the icon menu and the page dots ---
# Every look, the slide and the limits, pixel for pixel, through the runtime compiled against real U8G2.
add_executable(test_icon_menu
    test_icon_menu.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_icon_menu PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_icon_menu SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_icon_menu PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_ssd1322_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_icon_menu PRIVATE
    -Wall -Wextra -Wpedantic
)
target_compile_definitions(test_icon_menu PRIVATE
    U8G2GL_ICON_MENU_PICTURES="${CMAKE_CURRENT_SOURCE_DIR}/icon_menu/pictures.txt"
)
u8g2gl_discover_tests(test_icon_menu)

# --- Real U8G2: the spinner ---
# Both kinds at every step, and when it stops, pixel for pixel, through the runtime compiled against real U8G2.
add_executable(test_spinner
    test_spinner.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_spinner PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_spinner SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_spinner PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_ssd1322_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_spinner PRIVATE
    -Wall -Wextra -Wpedantic
)
target_compile_definitions(test_spinner PRIVATE
    U8G2GL_SPINNER_PICTURES="${CMAKE_CURRENT_SOURCE_DIR}/spinner/pictures.txt"
)
u8g2gl_discover_tests(test_spinner)

# --- Real U8G2: the chart ---
# Its three kinds, scale, numbers and peak marks, pixel for pixel, through the runtime compiled against real U8G2.
add_executable(test_chart
    test_chart.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_chart PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_chart SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_chart PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_ssd1322_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_chart PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_chart)

# --- Real U8G2: the slider and the number stepper ---
# Their range, steps and binding, and what they draw, pixel for pixel, through the runtime compiled against real U8G2.
add_executable(test_range_controls
    test_range_controls.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_range_controls PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_range_controls SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_range_controls PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_range_controls PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_range_controls)

# --- Real U8G2: the gauge, and the progress bar with a range ---
# Their range and binding, and what they draw at every size, through the runtime compiled against real U8G2.
add_executable(test_gauge
    test_gauge.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_gauge PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_gauge SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_gauge PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_gauge PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_gauge)

# --- Real U8G2: the slider and the number stepper ---
# Their options, highlight and binding, and what they draw, pixel for pixel, through the runtime compiled against real U8G2.
add_executable(test_choice_controls
    test_choice_controls.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_choice_controls PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_choice_controls SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_choice_controls PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_choice_controls PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_choice_controls)

# --- Real U8G2: the clock's seconds share its HH:MM baseline ---
# The panel is an SSD1322 256x64, so the test draws through that driver, which
# no other target links; it is compiled here with ARDUINO defined like
# u8g2gl_u8g2_csrc_arduino, whose struct layout it must share. Built as
# test_ambient_state is, plus U8G2's font data.
add_library(u8g2gl_u8g2_ssd1322_arduino STATIC ${U8G2GL_U8G2_DIR}/csrc/u8x8_d_ssd1322.c)
target_include_directories(u8g2gl_u8g2_ssd1322_arduino PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2)
target_include_directories(u8g2gl_u8g2_ssd1322_arduino SYSTEM PUBLIC ${U8G2GL_U8G2_DIR}/csrc)
target_compile_definitions(u8g2gl_u8g2_ssd1322_arduino PUBLIC ARDUINO=10819)
target_compile_options(u8g2gl_u8g2_ssd1322_arduino PRIVATE -w)

add_executable(test_clock_baseline
    test_clock_baseline.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_clock_baseline PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_clock_baseline SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_clock_baseline PRIVATE
    u8g2gl_u8g2_ssd1322_arduino
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_clock_baseline PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_clock_baseline)

# --- Real U8G2: the constructor snippets compile and link (design_spec §16) ---
# `u8g2gl display <setup> --snippet` and the designer print board-side code
# that constructs the display ([D-22]). Three of its committed goldens (HW SPI,
# SW SPI, HW I2C, in cli/test/catalogue/snippets/) are compiled here against the
# pinned U8G2's real headers, with their pin placeholder defined to a stub
# value and a stub ui.hpp, and linked against U8G2's C sources, so the text the
# tool shows is code a board can build.
#
#   - U8G2's C library is compiled whole, as a static archive with ARDUINO
#     defined (the struct layout the C++ wrapper needs, as for
#     u8g2gl_u8g2_csrc_arduino), because each constructor calls a setup
#     function in u8g2_d_setup.c, which references every display driver. The
#     archive lets the linker take only what is reached. Globbed, unlike the
#     lists above, because "all of it" is the point; only the two font tables,
#     which no constructor reaches, are left out to keep the build quick.
#   - U8G2's Arduino transports (cppsrc/U8x8lib.cpp) need the Arduino core, so
#     the three callbacks the snippets reach are stubbed in the test directory.
#   - The snippets are complete sketches since A-1 WO3: they include the
#     runtime's <u8g2gl.h>, set the tick callback, make the first screen
#     active and call ui_handler() in loop(). So the runtime compiled against
#     real U8G2 is linked, and the test directory's Arduino.h adds the
#     millis() their clock reads.
#   - Built, not run: a build failure is the failure. Registered with CTest as
#     RealU8g2.RuntimeCompilesAgainstRealHeaders is, so it shows in every run.
file(GLOB U8G2GL_U8G2_ALL_CSRC ${U8G2GL_U8G2_DIR}/csrc/*.c)
list(REMOVE_ITEM U8G2GL_U8G2_ALL_CSRC
    ${U8G2GL_U8G2_DIR}/csrc/u8g2_fonts.c
    ${U8G2GL_U8G2_DIR}/csrc/u8x8_fonts.c
)
add_library(u8g2gl_u8g2_csrc_all_arduino STATIC ${U8G2GL_U8G2_ALL_CSRC})
target_include_directories(u8g2gl_u8g2_csrc_all_arduino PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2)
target_include_directories(u8g2gl_u8g2_csrc_all_arduino SYSTEM PUBLIC ${U8G2GL_U8G2_DIR}/csrc)
target_compile_definitions(u8g2gl_u8g2_csrc_all_arduino PUBLIC ARDUINO=10819)
target_compile_options(u8g2gl_u8g2_csrc_all_arduino PRIVATE -w)

set(U8G2GL_SNIPPET_DIR ${CMAKE_CURRENT_SOURCE_DIR}/snippet_compile)
add_executable(test_snippet_compile
    ${U8G2GL_SNIPPET_DIR}/main.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
    ${U8G2GL_SNIPPET_DIR}/snippet_4w_hw_spi.cpp
    ${U8G2GL_SNIPPET_DIR}/snippet_4w_sw_spi.cpp
    ${U8G2GL_SNIPPET_DIR}/snippet_hw_i2c.cpp
    ${U8G2GL_SNIPPET_DIR}/ui_stub.cpp
    ${U8G2GL_SNIPPET_DIR}/arduino_byte_stubs.cpp
)
target_include_directories(test_snippet_compile PRIVATE
    ${U8G2GL_SNIPPET_DIR}
    ${PROJECT_SOURCE_DIR}/cli/test/catalogue/snippets
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_snippet_compile SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_snippet_compile PRIVATE
    u8g2gl_u8g2_csrc_all_arduino
)
target_compile_options(test_snippet_compile PRIVATE
    -Wall -Wextra -Wpedantic
)
add_test(NAME RealU8g2.ConstructorSnippetsCompileAndLink
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target test_snippet_compile
)

# --- Generated fixture: the compile layer (design_spec §17.1, PR-04 WO10) ---
# test/generated_fixture/ is a small project whose generated/ directory is
# committed output of `u8g2gl generate` (cli/test/generator/compile-fixture.test.ts
# fails if regenerating it changes a byte). Building and running it here makes a
# defect in emission a failing test rather than a surprise in the first real
# firmware build.
#
# The runtime is compiled a second time for it, as u8g2gl_fixture_runtime, with
# U8G2GL_GENERATED_CONFIG naming the generated header. Since the generated code
# owns the binding pool (§16) the definition is optional; this build keeps it
# to prove it is still honoured and harmless, as a project integrated before
# the change has it. PUBLIC, so the generated units and the test itself see the
# same values the library does. support/capacity_probe.cpp is compiled into
# the library target beside u8g2gl_obj.cpp, and static_asserts the counted
# total from inside that build. test_generated_no_flag, below, builds the same
# units with no definition at all.
#
# The test links this library and not `u8g2gl`: the two define the same symbols.
set(U8G2GL_FIXTURE_DIR ${CMAKE_CURRENT_SOURCE_DIR}/generated_fixture)
set(U8G2GL_FIXTURE_GENERATED ${U8G2GL_FIXTURE_DIR}/generated)

add_library(u8g2gl_fixture_runtime STATIC
    ${U8G2GL_RUNTIME_SOURCES}
    ${U8G2GL_FIXTURE_DIR}/support/capacity_probe.cpp
)
target_include_directories(u8g2gl_fixture_runtime PUBLIC
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
    ${U8G2GL_FIXTURE_DIR}/support
)
target_compile_definitions(u8g2gl_fixture_runtime PUBLIC
    U8G2GL_GENERATED_CONFIG="${U8G2GL_FIXTURE_GENERATED}/u8g2gl_generated_config.h"
)
target_compile_options(u8g2gl_fixture_runtime PRIVATE
    -Wall -Wextra -Wpedantic
)

# Every generated unit, listed rather than globbed: a unit the generator stops
# emitting must fail this build, not silently drop out of it.
add_executable(test_generated_fixture
    test_generated_fixture.cpp
    ${U8G2GL_FIXTURE_DIR}/support/fixture_u8g2_fonts.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_images.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_screen_bounds.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_screen_gauges.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_screen_home.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_styles.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_subjects.cpp
)
# The driver names ui.hpp by file name; the generated units need no -I.
set_property(SOURCE test_generated_fixture.cpp APPEND PROPERTY INCLUDE_DIRECTORIES ${U8G2GL_FIXTURE_GENERATED})

# The fonts unit is the one generated unit that includes U8G2 by name, and it
# spells it as real U8G2 does, <U8g2lib.h> — which is also how the host stub is
# spelled, so the stub directory satisfies it directly. (Before PR-04 WO13 the
# stub was mis-cased `U8G2lib.h` and this target needed a forwarding shim under
# support/u8g2_case/ to be found at all on a case-sensitive filesystem; the
# rename removed both the shim and the hazard.) It is still built on its own
# because it does not link the runtime target.
#
# A <builtin> font also names U8G2's own table, which real U8G2 declares and
# the stub does not, so the fixture's two are declared by a forced include. The
# definition is given here as it is to the runtime above, project-wide, as an
# integration from before §16 made it optional has it.
add_library(u8g2gl_fixture_fonts OBJECT
    ${U8G2GL_FIXTURE_GENERATED}/ui_fonts.cpp
)
target_include_directories(u8g2gl_fixture_fonts PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
    ${U8G2GL_FIXTURE_GENERATED}
    ${PROJECT_SOURCE_DIR}/src
)
target_compile_definitions(u8g2gl_fixture_fonts PRIVATE
    U8G2GL_GENERATED_CONFIG="${U8G2GL_FIXTURE_GENERATED}/u8g2gl_generated_config.h"
)
target_compile_options(u8g2gl_fixture_fonts PRIVATE
    # SHELL: keeps the flag with its argument.
    "SHELL:-include ${U8G2GL_FIXTURE_DIR}/support/fixture_u8g2_fonts.h"
    -Wall -Wextra -Wpedantic
)

target_link_libraries(test_generated_fixture PRIVATE
    u8g2gl_fixture_fonts
    u8g2gl_fixture_runtime
    GTest::gtest_main
)
target_compile_options(test_generated_fixture PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_generated_fixture)

# --- Generated fixture, built with no flag at all (§16) ---
# The same generated units against the plain runtime library, `u8g2gl`, with
# U8G2GL_GENERATED_CONFIG defined nowhere: how the Arduino IDE builds a sketch,
# which compiles each library on its own and can pass no project-wide define.
# The binding pool is the one the generated ui.cpp declares, so the program
# still binds into exactly the document's pool (test_generated_no_flag.cpp).
# The fonts unit is compiled again for it, without the define.
add_library(u8g2gl_fixture_fonts_no_flag OBJECT
    ${U8G2GL_FIXTURE_GENERATED}/ui_fonts.cpp
)
target_include_directories(u8g2gl_fixture_fonts_no_flag PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
    ${U8G2GL_FIXTURE_GENERATED}
    ${PROJECT_SOURCE_DIR}/src
)
target_compile_options(u8g2gl_fixture_fonts_no_flag PRIVATE
    "SHELL:-include ${U8G2GL_FIXTURE_DIR}/support/fixture_u8g2_fonts.h"
    -Wall -Wextra -Wpedantic
)

add_executable(test_generated_no_flag
    test_generated_no_flag.cpp
    ${U8G2GL_FIXTURE_DIR}/support/fixture_u8g2_fonts.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_images.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_screen_bounds.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_screen_gauges.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_screen_home.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_styles.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_subjects.cpp
)
target_include_directories(test_generated_no_flag PRIVATE
    ${U8G2GL_FIXTURE_GENERATED}
    ${U8G2GL_FIXTURE_DIR}/support
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)
target_link_libraries(test_generated_no_flag PRIVATE
    u8g2gl_fixture_fonts_no_flag
    u8g2gl
    GTest::gtest_main
)
target_compile_options(test_generated_no_flag PRIVATE
    -Wall -Wextra -Wpedantic
)

u8g2gl_discover_tests(test_generated_no_flag)

# --- <bdf> against real U8G2 ---
# Every other build of ui_fonts.cpp compiles against test/stubs/U8g2lib.h. This
# one compiles it a third time against real U8G2's own headers (extern/u8g2,
# tag 2.36.18) and real U8G2's own C sources (u8g2gl_u8g2_csrc, the same static
# library test_rbox_bound links) — the same pattern u8g2gl_real_u8g2 uses for
# the runtime itself, applied to the generated fonts unit, so a compiled <bdf>
# is proved against the library that will actually decode it on hardware, not
# only against the stub's recording of setFont()'s argument.
#
#   - <U8g2lib.h> is the C++ wrapper (cppsrc), which needs Arduino's Print
#     class; test/real_u8g2/ supplies that, exactly as u8g2gl_real_u8g2 does.
#   - No forced include of u8g2gl_generated_config.h or fixture_u8g2_fonts.h:
#     ui_fonts.cpp needs neither against real U8G2 — real U8G2's own u8g2.h
#     already declares every <builtin> font by name, and a compiled <bdf>'s
#     array carries no capacity dependency.
#   - Real U8G2's own u8g2.h defines U8G2_FONT_SECTION (forwarding to
#     u8x8.h's U8X8_FONT_SECTION), so nothing here defines it — unlike the stub, which must (test/stubs/U8g2lib.h).
add_library(u8g2gl_fixture_fonts_real_u8g2 OBJECT
    ${U8G2GL_FIXTURE_GENERATED}/ui_fonts.cpp
)
target_include_directories(u8g2gl_fixture_fonts_real_u8g2 PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
    ${U8G2GL_FIXTURE_GENERATED}
)
target_include_directories(u8g2gl_fixture_fonts_real_u8g2 SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
    ${U8G2GL_U8G2_DIR}/csrc
)
target_compile_definitions(u8g2gl_fixture_fonts_real_u8g2 PRIVATE ARDUINO=10819)
target_compile_options(u8g2gl_fixture_fonts_real_u8g2 PRIVATE
    -Wall -Wextra -Wpedantic
)

# ui_fonts.cpp's <builtin> aliases (u8g2_font_6x10_mr and friends) are only
# *declared* by u8g2.h; their bytes live in u8g2_fonts.c, U8G2's own font data
# file — and the oracle check needs u8g2_font_4x6_tr's bytes too. Its own
# static library, not folded into u8g2gl_u8g2_csrc above: nothing else here
# needs several hundred font arrays, and keeping them apart keeps the other
# real-U8G2 targets' link (and rebuild) fast.
# A section per font, as Arduino and PlatformIO build it: without that, GNU ld
# keeps every font once a program uses one, and test/feature_link could not tell
# that a font nothing uses is left out.
add_library(u8g2gl_u8g2_fonts_csrc STATIC ${U8G2GL_U8G2_DIR}/csrc/u8g2_fonts.c)
target_include_directories(u8g2gl_u8g2_fonts_csrc SYSTEM PUBLIC ${U8G2GL_U8G2_DIR}/csrc)
target_compile_options(u8g2gl_u8g2_fonts_csrc PRIVATE -w -fdata-sections)

add_executable(test_bdf_real_u8g2
    test_bdf_real_u8g2.cpp
)
target_include_directories(test_bdf_real_u8g2 PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${U8G2GL_FIXTURE_GENERATED}
)
target_include_directories(test_bdf_real_u8g2 SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/csrc
)
target_link_libraries(test_bdf_real_u8g2 PRIVATE
    u8g2gl_fixture_fonts_real_u8g2
    u8g2gl_u8g2_csrc
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_bdf_real_u8g2 PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_bdf_real_u8g2)

# --- The editor target ([UD-4], PR-04 WO11) ---
# The runtime compiled a third time, with U8G2GL_EDITOR defined: the build the
# designer's Wasm canvas uses. Default capacities, not the fixture's counted
# ones, because an editor constructs scenes the document's pool was never sized
# for. The registry comes from test/generated_fixture/generated_editor/, the
# committed output of `u8g2gl generate --target-kind editor`; the CLI suite
# (compile-fixture.test.ts) fails if regenerating it changes a byte.
set(U8G2GL_FIXTURE_EDITOR ${U8G2GL_FIXTURE_DIR}/generated_editor)

add_library(u8g2gl_editor_runtime STATIC ${U8G2GL_RUNTIME_SOURCES})
target_include_directories(u8g2gl_editor_runtime PUBLIC
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
)
target_compile_definitions(u8g2gl_editor_runtime PUBLIC U8G2GL_EDITOR)
target_compile_options(u8g2gl_editor_runtime PRIVATE
    -Wall -Wextra -Wpedantic
)

# One program renders the fixture both ways: the generated firmware screen
# functions and the editor host building the same screens from the scene
# description through the registry (test_editor_parity.cpp), plus the registry's
# entry-by-entry tests (test_editor.cpp). The firmware units compile against
# their own generated capacities; the library does not, and needs none (§16).
# The firmware and the host share one binding pool in one program, which
# editor_host/editor_host.cpp supplies before ui_init() runs.
add_executable(test_editor
    test_editor.cpp
    test_editor_parity.cpp
    editor_host/editor_host.cpp
    editor_host/scene_json.cpp
    ${U8G2GL_FIXTURE_EDITOR}/ui_editor_registry.cpp
    ${U8G2GL_FIXTURE_DIR}/support/fixture_u8g2_fonts.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_images.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_screen_bounds.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_screen_gauges.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_screen_home.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_styles.cpp
    ${U8G2GL_FIXTURE_GENERATED}/ui_subjects.cpp
)
target_include_directories(test_editor PRIVATE
    ${U8G2GL_FIXTURE_GENERATED}
    ${U8G2GL_FIXTURE_DIR}/support
    ${CMAKE_CURRENT_SOURCE_DIR}/editor_host
)
target_compile_definitions(test_editor PRIVATE
    U8G2GL_EDITOR_SCENE_PATH="${U8G2GL_FIXTURE_EDITOR}/ui_scene.json"
)
target_link_libraries(test_editor PRIVATE
    u8g2gl_fixture_fonts
    u8g2gl_editor_runtime
    GTest::gtest_main
)
target_compile_options(test_editor PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_editor)

# --- Static children (design_spec §6.5) ---
# test/static_children/ is a service list whose columns are written as <column>
# children. Its committed generated units, both targets, are compiled with the
# departures fixture's own wd_service_list C++ and the editor runtime, as
# test_editor compiles test/generated_fixture/: the firmware init's
# add_column() calls and the registry's add-by-name entry must each lay the
# list out as hand-written calls do. cli/test/generator/static-children-fixture
# .test.ts fails if regenerating the fixture changes a committed byte.
set(U8G2GL_STATIC_CHILDREN_DIR ${CMAKE_CURRENT_SOURCE_DIR}/static_children)
set(U8G2GL_DEPARTURES_WIDGETS ${PROJECT_SOURCE_DIR}/cli/test/fixtures/departures-project/widgets)
# Staged as a sketch would hold it, with the departures class it borrows.
u8g2gl_stage_project(static_children
    GENERATED ${U8G2GL_STATIC_CHILDREN_DIR}/generated
    EDITOR ${U8G2GL_STATIC_CHILDREN_DIR}/generated_editor
    WIDGETS ${U8G2GL_DEPARTURES_WIDGETS}/wd_service_list
)
set(U8G2GL_STATIC_CHILDREN_STAGED ${static_children_STAGED})

add_library(u8g2gl_static_children_fonts OBJECT
    ${U8G2GL_STATIC_CHILDREN_STAGED}/generated/ui_fonts.cpp
)
target_include_directories(u8g2gl_static_children_fonts PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
    ${PROJECT_SOURCE_DIR}/src
)
target_compile_options(u8g2gl_static_children_fonts PRIVATE
    "SHELL:-include ${U8G2GL_FIXTURE_DIR}/support/fixture_u8g2_fonts.h"
    -Wall -Wextra -Wpedantic
)

add_executable(test_static_children
    test_static_children.cpp
    editor_host/editor_host.cpp
    editor_host/scene_json.cpp
    ${U8G2GL_FIXTURE_DIR}/support/fixture_u8g2_fonts.cpp
    ${U8G2GL_STATIC_CHILDREN_STAGED}/widgets/wd_service_list/wd_service_list.cpp
    ${U8G2GL_STATIC_CHILDREN_STAGED}/generated_editor/ui_editor_registry.cpp
    ${U8G2GL_STATIC_CHILDREN_STAGED}/generated/ui.cpp
    ${U8G2GL_STATIC_CHILDREN_STAGED}/generated/ui_images.cpp
    ${U8G2GL_STATIC_CHILDREN_STAGED}/generated/ui_screen_board.cpp
    ${U8G2GL_STATIC_CHILDREN_STAGED}/generated/ui_styles.cpp
    ${U8G2GL_STATIC_CHILDREN_STAGED}/generated/ui_subjects.cpp
)
target_include_directories(test_static_children PRIVATE
    ${U8G2GL_FIXTURE_DIR}/support
    ${CMAKE_CURRENT_SOURCE_DIR}/editor_host
)
u8g2gl_driver_includes(test_static_children.cpp ${U8G2GL_STATIC_CHILDREN_STAGED} wd_service_list)
target_compile_definitions(test_static_children PRIVATE
    U8G2GL_STATIC_CHILDREN_SCENE_PATH="${U8G2GL_STATIC_CHILDREN_DIR}/generated_editor/ui_scene.json"
)
target_link_libraries(test_static_children PRIVATE
    u8g2gl_static_children_fonts
    u8g2gl_editor_runtime
    GTest::gtest_main
)
target_compile_options(test_static_children PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_static_children)

# --- Which class a label is (design_spec §6.3) ---
# test/label_classes/ has a label for each way the class is chosen. Its committed
# units are compiled twice: as firmware alone, where each class and widget base
# is the smallest that will do, and with U8G2GL_EDITOR beside the registry, where
# the editor host's labels are all the scrolling class. cli/test/generator/
# label-classes.test.ts fails if regenerating the fixture changes a committed byte.
set(U8G2GL_LABEL_CLASSES_DIR ${CMAKE_CURRENT_SOURCE_DIR}/label_classes)
set(U8G2GL_LABEL_CLASSES_WIDGETS wd_news wd_plate wd_still wd_tape)
set(_widget_dirs)
foreach(_widget IN LISTS U8G2GL_LABEL_CLASSES_WIDGETS)
    list(APPEND _widget_dirs ${U8G2GL_LABEL_CLASSES_DIR}/widgets/${_widget})
endforeach()
u8g2gl_stage_project(label_classes
    GENERATED ${U8G2GL_LABEL_CLASSES_DIR}/generated
    EDITOR ${U8G2GL_LABEL_CLASSES_DIR}/generated_editor
    WIDGETS ${_widget_dirs}
)
add_library(u8g2gl_label_classes_fonts OBJECT ${label_classes_STAGED}/generated/ui_fonts.cpp)
target_include_directories(u8g2gl_label_classes_fonts PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/stubs
    ${PROJECT_SOURCE_DIR}/src
)
target_compile_options(u8g2gl_label_classes_fonts PRIVATE
    "SHELL:-include ${CMAKE_CURRENT_SOURCE_DIR}/scenarios/support/scenario_u8g2_fonts.h"
    -Wall -Wextra -Wpedantic
)
set(U8G2GL_LABEL_CLASSES_UNITS
    ${CMAKE_CURRENT_SOURCE_DIR}/scenarios/support/scenario_u8g2_fonts.cpp
    ${label_classes_STAGED}/generated/ui.cpp
    ${label_classes_STAGED}/generated/ui_images.cpp
    ${label_classes_STAGED}/generated/ui_screen_labels.cpp
    ${label_classes_STAGED}/generated/ui_styles.cpp
    ${label_classes_STAGED}/generated/ui_subjects.cpp
)

add_executable(test_label_fixture test_label_fixture.cpp ${U8G2GL_LABEL_CLASSES_UNITS})
u8g2gl_driver_includes(test_label_fixture.cpp ${label_classes_STAGED} ${U8G2GL_LABEL_CLASSES_WIDGETS})
target_include_directories(test_label_fixture PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/stubs)
target_link_libraries(test_label_fixture PRIVATE u8g2gl_label_classes_fonts u8g2gl GTest::gtest_main)
target_compile_options(test_label_fixture PRIVATE -Wall -Wextra -Wpedantic)
u8g2gl_discover_tests(test_label_fixture)

add_executable(test_label_fixture_editor
    test_label_fixture_editor.cpp
    editor_host/editor_host.cpp
    editor_host/scene_json.cpp
    ${label_classes_STAGED}/generated_editor/ui_editor_registry.cpp
    ${U8G2GL_LABEL_CLASSES_UNITS}
)
u8g2gl_driver_includes(test_label_fixture_editor.cpp ${label_classes_STAGED} ${U8G2GL_LABEL_CLASSES_WIDGETS})
target_include_directories(test_label_fixture_editor PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/scenarios/support
    ${CMAKE_CURRENT_SOURCE_DIR}/editor_host
)
target_compile_definitions(test_label_fixture_editor PRIVATE
    U8G2GL_LABEL_CLASSES_SCENE_PATH="${U8G2GL_LABEL_CLASSES_DIR}/generated_editor/ui_scene.json"
)
target_link_libraries(test_label_fixture_editor PRIVATE u8g2gl_label_classes_fonts u8g2gl_editor_runtime GTest::gtest_main)
target_compile_options(test_label_fixture_editor PRIVATE -Wall -Wextra -Wpedantic)
u8g2gl_discover_tests(test_label_fixture_editor)

# --- §18's collection-storage figure against sizeof (design_spec §9.2) ---
# The fixture's generated screen unit is #included by the test, which makes its
# static buffer visible to sizeof, so the unit is not compiled separately here.
add_executable(test_storage_sizeof
    test_storage_sizeof.cpp
    ${U8G2GL_FIXTURE_DIR}/support/fixture_u8g2_fonts.cpp
    ${U8G2GL_STATIC_CHILDREN_STAGED}/widgets/wd_service_list/wd_service_list.cpp
    ${U8G2GL_STATIC_CHILDREN_STAGED}/generated/ui.cpp
    ${U8G2GL_STATIC_CHILDREN_STAGED}/generated/ui_images.cpp
    ${U8G2GL_STATIC_CHILDREN_STAGED}/generated/ui_styles.cpp
    ${U8G2GL_STATIC_CHILDREN_STAGED}/generated/ui_subjects.cpp
)
target_include_directories(test_storage_sizeof PRIVATE
    ${U8G2GL_FIXTURE_DIR}/support
)
# The driver #includes the staged screen unit itself, whose relative include
# of the class then resolves from the staged generated/.
u8g2gl_driver_includes(test_storage_sizeof.cpp ${U8G2GL_STATIC_CHILDREN_STAGED} wd_service_list)
target_link_libraries(test_storage_sizeof PRIVATE
    u8g2gl_static_children_fonts
    u8g2gl_editor_runtime
    GTest::gtest_main
)
target_compile_options(test_storage_sizeof PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_storage_sizeof)

# --- Instance buffers (design_spec §9.7) ---
# test/buffer_data/'s committed firmware units, built with its test widget's
# class: each instance is handed its own generated array, the product of its
# props, and the array is the size §18 states. The screen unit is #included by
# the test, as test_storage_sizeof's is, so its static arrays are visible to
# sizeof. cli/test/generator/buffer-fixture.test.ts fails if regenerating the
# fixture changes a committed byte.
set(U8G2GL_BUFFER_DIR ${CMAKE_CURRENT_SOURCE_DIR}/buffer_data)

add_executable(test_buffer_fixture
    test_buffer_fixture.cpp
    ${U8G2GL_BUFFER_DIR}/widgets/tw_buffer_probe/tw_buffer_probe.cpp
    ${U8G2GL_BUFFER_DIR}/generated/ui.cpp
    ${U8G2GL_BUFFER_DIR}/generated/ui_fonts.cpp
    ${U8G2GL_BUFFER_DIR}/generated/ui_images.cpp
    ${U8G2GL_BUFFER_DIR}/generated/ui_styles.cpp
    ${U8G2GL_BUFFER_DIR}/generated/ui_subjects.cpp
)
target_include_directories(test_buffer_fixture PRIVATE
    ${U8G2GL_BUFFER_DIR}/generated
    ${U8G2GL_BUFFER_DIR}/widgets/tw_buffer_probe
)
target_link_libraries(test_buffer_fixture PRIVATE
    u8g2gl_editor_runtime
    GTest::gtest_main
)
target_compile_options(test_buffer_fixture PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_buffer_fixture)

# --- Layout + C++ widgets (design_spec §6.5) ---
# The CLI's hybrid-project fixture: its committed generated units, with each
# widget's generated base class <name>_view.hpp, built with the widgets' own
# classes. The class reaches its <view>'s elements through typed members set
# by generated init, and on_view_ready() runs once they are configured; the
# frame checks need U8G2's own pixels, so the runtime is the one compiled
# against real U8G2, as test_style_border's is, with U8G2's fonts.
# cli/test/generator/hybrid-golden.test.ts fails if regenerating the fixture
# changes a committed byte.
set(U8G2GL_HYBRID_DIR ${PROJECT_SOURCE_DIR}/cli/test/generator/fixtures/hybrid-project)
u8g2gl_stage_project(hybrid
    GENERATED ${U8G2GL_HYBRID_DIR}/expected
    EDITOR ${U8G2GL_HYBRID_DIR}/expected_editor
    WIDGETS ${U8G2GL_HYBRID_DIR}/widgets/wd_meter ${U8G2GL_HYBRID_DIR}/widgets/wd_pair
)
set(U8G2GL_HYBRID_DIR_STAGED ${hybrid_STAGED})

add_executable(test_hybrid_widgets
    test_hybrid_widgets.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
    ${U8G2GL_HYBRID_DIR_STAGED}/generated/ui.cpp
    ${U8G2GL_HYBRID_DIR_STAGED}/generated/ui_fonts.cpp
    ${U8G2GL_HYBRID_DIR_STAGED}/generated/ui_images.cpp
    ${U8G2GL_HYBRID_DIR_STAGED}/generated/ui_screen_home.cpp
    ${U8G2GL_HYBRID_DIR_STAGED}/generated/ui_styles.cpp
    ${U8G2GL_HYBRID_DIR_STAGED}/generated/ui_subjects.cpp
    ${U8G2GL_HYBRID_DIR_STAGED}/widgets/wd_meter/wd_meter.cpp
    ${U8G2GL_HYBRID_DIR_STAGED}/widgets/wd_pair/wd_pair.cpp
)
u8g2gl_driver_includes(test_hybrid_widgets.cpp ${U8G2GL_HYBRID_DIR_STAGED} wd_meter wd_pair)
target_include_directories(test_hybrid_widgets PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_hybrid_widgets SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_hybrid_widgets PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_hybrid_widgets PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_hybrid_widgets)

# --- Child events on generated code (design_spec "Child events for C++ extensions") ---
# The CLI's events-project fixture: a layout + C++ widget whose class hears the
# SCROLL_CYCLE of a label nested in a container of its <view>, built with the
# class and ticked through ui_handler(), against real U8G2 so the class's
# reaction is checked in U8G2's own pixels. events-golden.test.ts fails if
# regenerating the fixture changes a committed byte.
set(U8G2GL_EVENTS_DIR ${PROJECT_SOURCE_DIR}/cli/test/generator/fixtures/events-project)
u8g2gl_stage_project(events
    GENERATED ${U8G2GL_EVENTS_DIR}/expected
    EDITOR ${U8G2GL_EVENTS_DIR}/expected_editor
    WIDGETS ${U8G2GL_EVENTS_DIR}/widgets/wd_ticker
)
set(U8G2GL_EVENTS_DIR_STAGED ${events_STAGED})

add_executable(test_child_event_fixture
    test_child_event_fixture.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
    ${U8G2GL_EVENTS_DIR_STAGED}/generated/ui.cpp
    ${U8G2GL_EVENTS_DIR_STAGED}/generated/ui_fonts.cpp
    ${U8G2GL_EVENTS_DIR_STAGED}/generated/ui_images.cpp
    ${U8G2GL_EVENTS_DIR_STAGED}/generated/ui_screen_home.cpp
    ${U8G2GL_EVENTS_DIR_STAGED}/generated/ui_styles.cpp
    ${U8G2GL_EVENTS_DIR_STAGED}/generated/ui_subjects.cpp
    ${U8G2GL_EVENTS_DIR_STAGED}/widgets/wd_ticker/wd_ticker.cpp
)
u8g2gl_driver_includes(test_child_event_fixture.cpp ${U8G2GL_EVENTS_DIR_STAGED} wd_ticker)
target_include_directories(test_child_event_fixture PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_child_event_fixture SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_child_event_fixture PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_child_event_fixture PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_child_event_fixture)

# --- Run-time data on a layout + C++ widget (design_spec §6.5) ---
# The CLI's hybrid-data-project fixture: a widget with a <view>, a class and a
# <data>, built with its class against real U8G2. Init hands each instance its
# own storage before on_view_ready(), the facade fills it, and the class shows
# a row in its view. hybrid-data-golden.test.ts fails if regenerating the
# fixture changes a committed byte.
set(U8G2GL_HYBRID_DATA_DIR ${PROJECT_SOURCE_DIR}/cli/test/generator/fixtures/hybrid-data-project)
u8g2gl_stage_project(hybrid_data
    GENERATED ${U8G2GL_HYBRID_DATA_DIR}/expected
    EDITOR ${U8G2GL_HYBRID_DATA_DIR}/expected_editor
    WIDGETS ${U8G2GL_HYBRID_DATA_DIR}/widgets/wd_headlines
)
set(U8G2GL_HYBRID_DATA_DIR_STAGED ${hybrid_data_STAGED})

add_executable(test_hybrid_data
    test_hybrid_data.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
    ${U8G2GL_HYBRID_DATA_DIR_STAGED}/generated/ui.cpp
    ${U8G2GL_HYBRID_DATA_DIR_STAGED}/generated/ui_fonts.cpp
    ${U8G2GL_HYBRID_DATA_DIR_STAGED}/generated/ui_images.cpp
    ${U8G2GL_HYBRID_DATA_DIR_STAGED}/generated/ui_screen_home.cpp
    ${U8G2GL_HYBRID_DATA_DIR_STAGED}/generated/ui_styles.cpp
    ${U8G2GL_HYBRID_DATA_DIR_STAGED}/generated/ui_subjects.cpp
    ${U8G2GL_HYBRID_DATA_DIR_STAGED}/widgets/wd_headlines/wd_headlines.cpp
)
u8g2gl_driver_includes(test_hybrid_data.cpp ${U8G2GL_HYBRID_DATA_DIR_STAGED} wd_headlines)
target_include_directories(test_hybrid_data PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_hybrid_data SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_hybrid_data PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_hybrid_data PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_hybrid_data)

# --- Static children on a layout + C++ widget (design_spec §6.5) ---
# The CLI's hybrid-static-project fixture: a widget with a <view>, a class and
# an <element>, built with its class against real U8G2. Init calls the class
# once per <column> after its setter and before on_view_ready(), which lays
# the view out from them. hybrid-static-golden.test.ts fails if regenerating
# the fixture changes a committed byte.
set(U8G2GL_HYBRID_STATIC_DIR ${PROJECT_SOURCE_DIR}/cli/test/generator/fixtures/hybrid-static-project)
u8g2gl_stage_project(hybrid_static
    GENERATED ${U8G2GL_HYBRID_STATIC_DIR}/expected
    EDITOR ${U8G2GL_HYBRID_STATIC_DIR}/expected_editor
    WIDGETS ${U8G2GL_HYBRID_STATIC_DIR}/widgets/wd_columns
)
set(U8G2GL_HYBRID_STATIC_DIR_STAGED ${hybrid_static_STAGED})

add_executable(test_hybrid_static
    test_hybrid_static.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
    ${U8G2GL_HYBRID_STATIC_DIR_STAGED}/generated/ui.cpp
    ${U8G2GL_HYBRID_STATIC_DIR_STAGED}/generated/ui_fonts.cpp
    ${U8G2GL_HYBRID_STATIC_DIR_STAGED}/generated/ui_images.cpp
    ${U8G2GL_HYBRID_STATIC_DIR_STAGED}/generated/ui_screen_home.cpp
    ${U8G2GL_HYBRID_STATIC_DIR_STAGED}/generated/ui_styles.cpp
    ${U8G2GL_HYBRID_STATIC_DIR_STAGED}/generated/ui_subjects.cpp
    ${U8G2GL_HYBRID_STATIC_DIR_STAGED}/widgets/wd_columns/wd_columns.cpp
)
u8g2gl_driver_includes(test_hybrid_static.cpp ${U8G2GL_HYBRID_STATIC_DIR_STAGED} wd_columns)
target_include_directories(test_hybrid_static PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_hybrid_static SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_hybrid_static PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_hybrid_static PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_hybrid_static)

# The same fixture's editor target, built by the editor host as the designer's
# canvas builds it: each widget its own class, handed its members, and ready
# after init (design_spec §6.5).
add_executable(test_hybrid_editor
    test_hybrid_editor.cpp
    editor_host/editor_host.cpp
    editor_host/scene_json.cpp
    ${U8G2GL_FIXTURE_DIR}/support/fixture_u8g2_fonts.cpp
    ${U8G2GL_HYBRID_DIR_STAGED}/generated_editor/ui_editor_registry.cpp
    ${U8G2GL_HYBRID_DIR_STAGED}/widgets/wd_meter/wd_meter.cpp
    ${U8G2GL_HYBRID_DIR_STAGED}/widgets/wd_pair/wd_pair.cpp
)
u8g2gl_driver_includes(test_hybrid_editor.cpp ${U8G2GL_HYBRID_DIR_STAGED} wd_meter wd_pair)
target_include_directories(test_hybrid_editor PRIVATE
    ${U8G2GL_FIXTURE_DIR}/support
    ${CMAKE_CURRENT_SOURCE_DIR}/editor_host
)
target_compile_definitions(test_hybrid_editor PRIVATE
    U8G2GL_HYBRID_SCENE_PATH="${U8G2GL_HYBRID_DIR}/expected_editor/ui_scene.json"
    U8G2GL_HYBRID_SCRATCH_DIR="${CMAKE_CURRENT_BINARY_DIR}"
)
target_link_libraries(test_hybrid_editor PRIVATE
    u8g2gl_editor_runtime
    GTest::gtest_main
)
target_compile_options(test_hybrid_editor PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_hybrid_editor)

# --- Enum subjects: an int subject with named values (design_spec §8.1) ---
# The CLI's enum-project fixture's committed generated units, built with the
# runtime compiled against real U8G2: each enum's typed setter moves the flags
# bound by a value's name, and the frame shows it.
# cli/test/generator/enum-golden.test.ts fails if regenerating the fixture
# changes a committed byte.
set(U8G2GL_ENUM_DIR ${PROJECT_SOURCE_DIR}/cli/test/generator/fixtures/enum-project)

add_executable(test_enum_subjects
    test_enum_subjects.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
    ${U8G2GL_ENUM_DIR}/expected/ui.cpp
    ${U8G2GL_ENUM_DIR}/expected/ui_fonts.cpp
    ${U8G2GL_ENUM_DIR}/expected/ui_images.cpp
    ${U8G2GL_ENUM_DIR}/expected/ui_screen_home.cpp
    ${U8G2GL_ENUM_DIR}/expected/ui_styles.cpp
    ${U8G2GL_ENUM_DIR}/expected/ui_subjects.cpp
)
# The driver names ui.hpp by file name; the generated units need no -I.
set_property(SOURCE test_enum_subjects.cpp APPEND PROPERTY INCLUDE_DIRECTORIES ${U8G2GL_ENUM_DIR}/expected)
target_include_directories(test_enum_subjects PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_enum_subjects SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_enum_subjects PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_enum_subjects PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_enum_subjects)

# --- Series: lists of readings and a widget that draws them (design_spec §8.1) ---
# The CLI's series-project fixture's committed generated units, built with the
# runtime compiled against real U8G2, so a frame shows each reading.
# cli/test/generator/series-golden.test.ts fails if regenerating the fixture
# changes a committed byte.
set(U8G2GL_SERIES_DIR ${PROJECT_SOURCE_DIR}/cli/test/generator/fixtures/series-project)
u8g2gl_stage_project(series
    GENERATED ${U8G2GL_SERIES_DIR}/expected
    EDITOR ${U8G2GL_SERIES_DIR}/expected_editor
    WIDGETS ${U8G2GL_SERIES_DIR}/widgets/wd_trace
)

add_executable(test_series_fixture
    test_series_fixture.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
    ${series_STAGED}/generated/ui.cpp
    ${series_STAGED}/generated/ui_fonts.cpp
    ${series_STAGED}/generated/ui_images.cpp
    ${series_STAGED}/generated/ui_screen_home.cpp
    ${series_STAGED}/generated/ui_styles.cpp
    ${series_STAGED}/generated/ui_subjects.cpp
    ${series_STAGED}/widgets/wd_trace/wd_trace.cpp
)
u8g2gl_driver_includes(test_series_fixture.cpp ${series_STAGED} wd_trace)
target_include_directories(test_series_fixture PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_series_fixture SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_series_fixture PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_series_fixture PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_series_fixture)

# --- The chart, from its XML (design_spec §6.3) ---
# The CLI's chart-project fixture's committed generated units, built with the
# runtime compiled against real U8G2. cli/test/generator/chart-golden.test.ts
# fails if regenerating the fixture changes a committed byte.
set(U8G2GL_CHART_DIR ${PROJECT_SOURCE_DIR}/cli/test/generator/fixtures/chart-project)
u8g2gl_stage_project(chart
    GENERATED ${U8G2GL_CHART_DIR}/expected
    EDITOR ${U8G2GL_CHART_DIR}/expected_editor
)

add_executable(test_chart_fixture
    test_chart_fixture.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
    ${chart_STAGED}/generated/ui.cpp
    ${chart_STAGED}/generated/ui_fonts.cpp
    ${chart_STAGED}/generated/ui_images.cpp
    ${chart_STAGED}/generated/ui_screen_home.cpp
    ${chart_STAGED}/generated/ui_styles.cpp
    ${chart_STAGED}/generated/ui_subjects.cpp
)
u8g2gl_driver_includes(test_chart_fixture.cpp ${chart_STAGED})
target_include_directories(test_chart_fixture PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_chart_fixture SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_chart_fixture PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_chart_fixture PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_chart_fixture)

# --- The battery and the signal, from their XML (design_spec §6.3) ---
# The CLI's status-project fixture's committed generated units, built with the
# runtime compiled against real U8G2. cli/test/generator/status-golden.test.ts
# fails if regenerating the fixture changes a committed byte.
set(U8G2GL_STATUS_DIR ${PROJECT_SOURCE_DIR}/cli/test/generator/fixtures/status-project)
u8g2gl_stage_project(status
    GENERATED ${U8G2GL_STATUS_DIR}/expected
    EDITOR ${U8G2GL_STATUS_DIR}/expected_editor
)

add_executable(test_status_fixture
    test_status_fixture.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
    ${status_STAGED}/generated/ui.cpp
    ${status_STAGED}/generated/ui_fonts.cpp
    ${status_STAGED}/generated/ui_images.cpp
    ${status_STAGED}/generated/ui_screen_home.cpp
    ${status_STAGED}/generated/ui_styles.cpp
    ${status_STAGED}/generated/ui_subjects.cpp
)
u8g2gl_driver_includes(test_status_fixture.cpp ${status_STAGED})
target_include_directories(test_status_fixture PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_status_fixture SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_status_fixture PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_status_fixture PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_status_fixture)

# --- The icon menu and the page dots, from their XML (design_spec §6.3) ---
# The CLI's menu-project fixture's committed generated units, built with the
# runtime compiled against real U8G2. cli/test/generator/menu-golden.test.ts
# fails if regenerating the fixture changes a committed byte.
set(U8G2GL_MENU_DIR ${PROJECT_SOURCE_DIR}/cli/test/generator/fixtures/menu-project)
u8g2gl_stage_project(menu
    GENERATED ${U8G2GL_MENU_DIR}/expected
    EDITOR ${U8G2GL_MENU_DIR}/expected_editor
)

add_executable(test_menu_fixture
    test_menu_fixture.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
    ${menu_STAGED}/generated/ui.cpp
    ${menu_STAGED}/generated/ui_fonts.cpp
    ${menu_STAGED}/generated/ui_images.cpp
    ${menu_STAGED}/generated/ui_screen_glyphs.cpp
    ${menu_STAGED}/generated/ui_screen_images.cpp
    ${menu_STAGED}/generated/ui_styles.cpp
    ${menu_STAGED}/generated/ui_subjects.cpp
)
u8g2gl_driver_includes(test_menu_fixture.cpp ${menu_STAGED})
target_include_directories(test_menu_fixture PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_menu_fixture SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_menu_fixture PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_menu_fixture PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_menu_fixture)

# --- New widget…: each kind's stubs build and run as written (ui_spec §7.2) ---
# The CLI's new-widget-project fixture holds widgets exactly as the designer's
# New widget… writes them, stubs unedited: its committed generated units are
# built with those stubs and run. cli/test/generator/new-widget-golden.test.ts
# fails if regenerating the fixture changes a committed byte, and the
# designer's unit suite if New widget… would write different stubs.
set(U8G2GL_NEW_WIDGET_DIR ${PROJECT_SOURCE_DIR}/cli/test/generator/fixtures/new-widget-project)
u8g2gl_stage_project(new_widget
    GENERATED ${U8G2GL_NEW_WIDGET_DIR}/expected
    EDITOR ${U8G2GL_NEW_WIDGET_DIR}/expected_editor
    WIDGETS ${U8G2GL_NEW_WIDGET_DIR}/widgets/wd_new_hybrid ${U8G2GL_NEW_WIDGET_DIR}/widgets/wd_new_cpp
)
set(U8G2GL_NEW_WIDGET_DIR_STAGED ${new_widget_STAGED})

add_executable(test_new_widget_stubs
    test_new_widget_stubs.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
    ${U8G2GL_NEW_WIDGET_DIR_STAGED}/generated/ui.cpp
    ${U8G2GL_NEW_WIDGET_DIR_STAGED}/generated/ui_fonts.cpp
    ${U8G2GL_NEW_WIDGET_DIR_STAGED}/generated/ui_images.cpp
    ${U8G2GL_NEW_WIDGET_DIR_STAGED}/generated/ui_screen_home.cpp
    ${U8G2GL_NEW_WIDGET_DIR_STAGED}/generated/ui_styles.cpp
    ${U8G2GL_NEW_WIDGET_DIR_STAGED}/generated/ui_subjects.cpp
    ${U8G2GL_NEW_WIDGET_DIR_STAGED}/widgets/wd_new_hybrid/wd_new_hybrid.cpp
    ${U8G2GL_NEW_WIDGET_DIR_STAGED}/widgets/wd_new_cpp/wd_new_cpp.cpp
)
u8g2gl_driver_includes(test_new_widget_stubs.cpp ${U8G2GL_NEW_WIDGET_DIR_STAGED} wd_new_hybrid wd_new_cpp)
target_include_directories(test_new_widget_stubs PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_new_widget_stubs SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_new_widget_stubs PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_new_widget_stubs PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_new_widget_stubs)

# --- Fill guard: a <data> that disagrees with its C++ fails the editor build ---
# The generated registry static_asserts that a <data>'s declared fields can call
# its access method (schema 0.7, design_spec §9.2), so a manifest out of step
# with its widget fails the editor build naming the widget and the data,
# instead of filling it wrongly. As with the version and large-font guards, the
# refusal is tested by building a throwaway target from CTest and matching the
# assert's own message, so an unrelated break fails the test rather than
# passing it, and a control with the matching manifest must compile.
#
#   match    — at declared int, add_mark(int16_t): must compile
#   mismatch — at declared string, the same method: must be refused
#
# Compiled against the host stubs and the runtime headers only, so the result
# depends on no platform's U8G2 configuration; compile-only OBJECT libraries.
foreach(_fill_case match mismatch)
    # Both cases share one class, held in fill_guard/include/, staged as each
    # project's widgets/wd_tally/.
    u8g2gl_stage_project(fill_guard_${_fill_case}
        GENERATED ${CMAKE_CURRENT_SOURCE_DIR}/fill_guard/${_fill_case}/generated
        EDITOR ${CMAKE_CURRENT_SOURCE_DIR}/fill_guard/${_fill_case}/generated_editor
        WIDGETS wd_tally=${CMAKE_CURRENT_SOURCE_DIR}/fill_guard/include
    )
    add_library(fill_guard_${_fill_case} OBJECT EXCLUDE_FROM_ALL
        ${fill_guard_${_fill_case}_STAGED}/generated_editor/ui_editor_registry.cpp
    )
    target_include_directories(fill_guard_${_fill_case} PRIVATE
        ${PROJECT_SOURCE_DIR}/src
        ${CMAKE_CURRENT_SOURCE_DIR}/stubs
    )
    target_compile_definitions(fill_guard_${_fill_case} PRIVATE U8G2GL_EDITOR)
    target_compile_options(fill_guard_${_fill_case} PRIVATE -Wall -Wextra -Wpedantic)
endforeach()
add_test(NAME FillGuard.MatchingFieldsCompile
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target fill_guard_match
)
add_test(NAME FillGuard.MismatchedFieldsFailNamingTheWidgetAndData
    COMMAND ${CMAKE_COMMAND} --build ${CMAKE_BINARY_DIR} --target fill_guard_mismatch
)
set_tests_properties(FillGuard.MismatchedFieldsFailNamingTheWidgetAndData PROPERTIES
    PASS_REGULAR_EXPRESSION "wd_tally <data name=.marks.>: add_mark\\(\\) cannot be called with the fields the manifest declares"
)

# --- D-9 parity proof: native bridge renders the same pixels as Wasm ---
# Compiles bridge.cpp natively (it guards Emscripten-only code behind
# __EMSCRIPTEN__) and calls the same applyScene/renderFrame path the Wasm
# snapshot test uses. Both assert the same SHA-256 golden, proving the
# preview is the runtime, not a second implementation that could drift.
#
# The golden hash lives here as a compile definition so it's in one place
# for the native side; the Wasm test asserts the same string literal.
set(U8G2GL_PARITY_SHA256 "6e3673ea23c173f11930571756401ecbdcced8070204d0a44184bd850a3087ac" CACHE STRING "D-9 parity golden SHA-256" FORCE)

# Real U8G2 C sources needed by the bridge (same list as wasm/CMakeLists.txt)
set(PARITY_U8G2_C_SOURCES
    ${U8G2GL_U8G2_DIR}/csrc/u8g2_arc.c
    ${U8G2GL_U8G2_DIR}/csrc/u8g2_box.c
    ${U8G2GL_U8G2_DIR}/csrc/u8g2_buffer.c
    ${U8G2GL_U8G2_DIR}/csrc/u8g2_circle.c
    ${U8G2GL_U8G2_DIR}/csrc/u8g2_d_memory.c
    ${U8G2GL_U8G2_DIR}/csrc/u8g2_font.c
    ${U8G2GL_U8G2_DIR}/csrc/u8g2_hvline.c
    ${U8G2GL_U8G2_DIR}/csrc/u8g2_intersection.c
    ${U8G2GL_U8G2_DIR}/csrc/u8g2_kerning.c
    ${U8G2GL_U8G2_DIR}/csrc/u8g2_ll_hvline.c
    ${U8G2GL_U8G2_DIR}/csrc/u8g2_setup.c
    ${U8G2GL_U8G2_DIR}/csrc/u8x8_8x8.c
    ${U8G2GL_U8G2_DIR}/csrc/u8x8_byte.c
    ${U8G2GL_U8G2_DIR}/csrc/u8x8_cad.c
    ${U8G2GL_U8G2_DIR}/csrc/u8x8_capture.c
    ${U8G2GL_U8G2_DIR}/csrc/u8x8_d_ssd1306_128x64_noname.c
    ${U8G2GL_U8G2_DIR}/csrc/u8x8_d_ssd1322.c
    ${U8G2GL_U8G2_DIR}/csrc/u8x8_display.c
    ${U8G2GL_U8G2_DIR}/csrc/u8x8_gpio.c
    ${U8G2GL_U8G2_DIR}/csrc/u8x8_setup.c
    ${U8G2GL_U8G2_DIR}/csrc/u8x8_u16toa.c
    # The log engine (u8g2gl_log); u8log.c calls u8x8_u8toa().
    ${U8G2GL_U8G2_DIR}/csrc/u8log.c
    ${U8G2GL_U8G2_DIR}/csrc/u8log_u8g2.c
    ${U8G2GL_U8G2_DIR}/csrc/u8x8_u8toa.c
    ${U8G2GL_U8G2_DIR}/csrc/u8g2_bitmap.c
    ${U8G2GL_U8G2_DIR}/csrc/u8g2_line.c
    ${U8G2GL_U8G2_DIR}/csrc/u8g2_polygon.c
    ${U8G2GL_U8G2_DIR}/csrc/u8g2_fonts.c
)
add_library(u8g2gl_parity_csrc STATIC ${PARITY_U8G2_C_SOURCES})
target_include_directories(u8g2gl_parity_csrc PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2)
target_include_directories(u8g2gl_parity_csrc SYSTEM PUBLIC ${U8G2GL_U8G2_DIR}/csrc)
target_compile_definitions(u8g2gl_parity_csrc PUBLIC ARDUINO=10819)
target_compile_options(u8g2gl_parity_csrc PRIVATE -w)

add_executable(test_wasm_parity
    test_wasm_parity.cpp
    ${PROJECT_SOURCE_DIR}/wasm/memory_display.cpp
    ${PROJECT_SOURCE_DIR}/wasm/bridge.cpp
    ${U8G2GL_RUNTIME_SOURCES}
    ${CMAKE_CURRENT_SOURCE_DIR}/editor_host/scene_json.cpp
    ${U8G2GL_FIXTURE_EDITOR}/ui_editor_registry.cpp
    ${U8G2GL_FIXTURE_DIR}/generated/ui_fonts.cpp
    ${U8G2GL_FIXTURE_DIR}/generated/ui_images.cpp
)
target_include_directories(test_wasm_parity PRIVATE
    ${PROJECT_SOURCE_DIR}/wasm
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
    ${CMAKE_CURRENT_SOURCE_DIR}/editor_host
)
set_property(SOURCE test_wasm_parity.cpp APPEND PROPERTY INCLUDE_DIRECTORIES ${U8G2GL_FIXTURE_DIR}/generated)
target_include_directories(test_wasm_parity SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
    ${U8G2GL_U8G2_DIR}/csrc
)
target_compile_definitions(test_wasm_parity PRIVATE
    ARDUINO=10819
    U8G2GL_EDITOR
    U8G2GL_GENERATED_CONFIG="editor_config.h"
    U8G2GL_EDITOR_SCENE_PATH="${U8G2GL_FIXTURE_EDITOR}/ui_scene.json"
    U8G2GL_PARITY_SHA256="${U8G2GL_PARITY_SHA256}"
)
target_link_libraries(test_wasm_parity PRIVATE
    u8g2gl_parity_csrc
    GTest::gtest_main
)
target_compile_options(test_wasm_parity PRIVATE
    -Wall -Wextra -Wpedantic -Wno-macro-redefined
)
u8g2gl_discover_tests(test_wasm_parity)

# --- Instance buffers through the editor bridge (design_spec §9.7) ---
# The bridge compiled natively, as above, over test/buffer_data's registry and
# its test widget: the host sizes each instance's buffers from the props it set,
# as generated init's arrays are sized (test_buffer_fixture), and a changed
# factor prop gives the new size. wasm/test/buffer.test.mjs is the Wasm twin.
add_executable(test_buffer_bridge
    test_buffer_bridge.cpp
    ${PROJECT_SOURCE_DIR}/wasm/memory_display.cpp
    ${PROJECT_SOURCE_DIR}/wasm/bridge.cpp
    ${U8G2GL_RUNTIME_SOURCES}
    ${CMAKE_CURRENT_SOURCE_DIR}/editor_host/scene_json.cpp
    ${U8G2GL_BUFFER_DIR}/generated_editor/ui_editor_registry.cpp
    ${U8G2GL_BUFFER_DIR}/generated/ui_fonts.cpp
    ${U8G2GL_BUFFER_DIR}/generated/ui_images.cpp
    ${U8G2GL_BUFFER_DIR}/widgets/tw_buffer_probe/tw_buffer_probe.cpp
)
target_include_directories(test_buffer_bridge PRIVATE
    ${PROJECT_SOURCE_DIR}/wasm
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
    ${CMAKE_CURRENT_SOURCE_DIR}/editor_host
    ${U8G2GL_BUFFER_DIR}/generated
    ${U8G2GL_BUFFER_DIR}/widgets/tw_buffer_probe
)
target_include_directories(test_buffer_bridge SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
    ${U8G2GL_U8G2_DIR}/csrc
)
target_compile_definitions(test_buffer_bridge PRIVATE
    ARDUINO=10819
    U8G2GL_EDITOR
    U8G2GL_GENERATED_CONFIG="editor_config.h"
    U8G2GL_BUFFER_SCENE_PATH="${U8G2GL_BUFFER_DIR}/generated_editor/ui_scene.json"
)
target_link_libraries(test_buffer_bridge PRIVATE
    u8g2gl_parity_csrc
    GTest::gtest_main
)
target_compile_options(test_buffer_bridge PRIVATE
    -Wall -Wextra -Wpedantic -Wno-macro-redefined
)
u8g2gl_discover_tests(test_buffer_bridge)

# --- Input parity (§12, ruling 7): firmware and editor, one scripted sequence ---
# test/input_menu/'s committed firmware units and its scene, both driven
# through test/input_menu/script.json in one program on real U8G2: the
# firmware through ui_dispatch() and ui_handler(), the editor through the
# bridge compiled natively, as test_wasm_parity does. Every step's frame,
# screen, focus and callbacks must agree. The runtime keeps default
# capacities, because both targets bind in one process; the firmware units
# read their own generated ones, as test_editor's do.
set(U8G2GL_INPUT_DIR ${CMAKE_CURRENT_SOURCE_DIR}/input_menu)
add_executable(test_input_parity
    test_input_parity.cpp
    ${PROJECT_SOURCE_DIR}/wasm/memory_display.cpp
    ${PROJECT_SOURCE_DIR}/wasm/bridge.cpp
    ${U8G2GL_RUNTIME_SOURCES}
    ${CMAKE_CURRENT_SOURCE_DIR}/editor_host/scene_json.cpp
    ${U8G2GL_INPUT_DIR}/generated_editor/ui_editor_registry.cpp
    ${U8G2GL_INPUT_DIR}/generated/ui.cpp
    ${U8G2GL_INPUT_DIR}/generated/ui_fonts.cpp
    ${U8G2GL_INPUT_DIR}/generated/ui_images.cpp
    ${U8G2GL_INPUT_DIR}/generated/ui_screen_choices.cpp
    ${U8G2GL_INPUT_DIR}/generated/ui_screen_panel.cpp
    ${U8G2GL_INPUT_DIR}/generated/ui_screen_settings.cpp
    ${U8G2GL_INPUT_DIR}/generated/ui_styles.cpp
    ${U8G2GL_INPUT_DIR}/generated/ui_subjects.cpp
)
target_include_directories(test_input_parity PRIVATE
    ${PROJECT_SOURCE_DIR}/wasm
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
    ${CMAKE_CURRENT_SOURCE_DIR}/editor_host
)
set_property(SOURCE test_input_parity.cpp APPEND PROPERTY INCLUDE_DIRECTORIES ${U8G2GL_INPUT_DIR}/generated)
target_include_directories(test_input_parity SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
    ${U8G2GL_U8G2_DIR}/csrc
)
target_compile_definitions(test_input_parity PRIVATE
    ARDUINO=10819
    U8G2GL_EDITOR
    U8G2GL_INPUT_SCENE_PATH="${U8G2GL_INPUT_DIR}/generated_editor/ui_scene.json"
    U8G2GL_INPUT_SCRIPT_PATH="${U8G2GL_INPUT_DIR}/script.json"
)
target_link_libraries(test_input_parity PRIVATE
    u8g2gl_parity_csrc
    GTest::gtest_main
)
target_compile_options(test_input_parity PRIVATE
    -Wall -Wextra -Wpedantic -Wno-macro-redefined
)
u8g2gl_discover_tests(test_input_parity)


# --- The generated collection facade (design_spec §9.2), drawn by real U8G2 ---
# test/collection_data/'s committed firmware units, compiled with the departures
# widgets, the runtime and real U8G2 onto the memory display the Wasm hosts
# draw on, so a fill through the facades is checked in lit pixels. The
# runtime is compiled here with the fixture's generated capacities.
set(U8G2GL_COLLECTION_DATA_DIR ${CMAKE_CURRENT_SOURCE_DIR}/collection_data)
u8g2gl_stage_project(collection_data
    GENERATED ${U8G2GL_COLLECTION_DATA_DIR}/generated
    WIDGETS ${U8G2GL_DEPARTURES_WIDGETS}/wd_service_list ${U8G2GL_DEPARTURES_WIDGETS}/wd_train_formation
)
add_executable(test_collection_facade
    test_collection_facade.cpp
    ${PROJECT_SOURCE_DIR}/wasm/memory_display.cpp
    ${U8G2GL_RUNTIME_SOURCES}
    ${collection_data_STAGED}/widgets/wd_service_list/wd_service_list.cpp
    ${collection_data_STAGED}/widgets/wd_train_formation/wd_train_formation.cpp
    ${collection_data_STAGED}/generated/ui.cpp
    ${collection_data_STAGED}/generated/ui_fonts.cpp
    ${collection_data_STAGED}/generated/ui_images.cpp
    ${collection_data_STAGED}/generated/ui_screen_board.cpp
    ${collection_data_STAGED}/generated/ui_styles.cpp
    ${collection_data_STAGED}/generated/ui_subjects.cpp
)
u8g2gl_driver_includes(test_collection_facade.cpp ${collection_data_STAGED})
target_include_directories(test_collection_facade PRIVATE
    ${PROJECT_SOURCE_DIR}/wasm
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_collection_facade SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
    ${U8G2GL_U8G2_DIR}/csrc
)
target_compile_definitions(test_collection_facade PRIVATE
    ARDUINO=10819
    # By its path: the runtime units compiled here find it with no -I.
    U8G2GL_GENERATED_CONFIG="${collection_data_STAGED}/generated/u8g2gl_generated_config.h"
)
target_link_libraries(test_collection_facade PRIVATE
    u8g2gl_parity_csrc
    GTest::gtest_main
)
target_compile_options(test_collection_facade PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_collection_facade)

# --- The samples of docs/reference/customising-with-cpp.md, compiled and run ---
# test/cpp_guide/ is a sketch folder that scripts/extract-cpp-guide.mjs takes out
# of the page: its project, its widget class, its generated code and every piece
# of sketch. cli/test/docs/cpp-guide.test.ts fails while the folder is not what
# the page says. test_cpp_guide.cpp stands in for the sketch, so it includes
# everything by the page's own paths, from the sketch folder: nothing is staged,
# and the folder's own files get no include path into the project. Arduino.h is
# the Arduino library test's, which declares millis() and delay().
set(U8G2GL_CPP_GUIDE_DIR ${CMAKE_CURRENT_SOURCE_DIR}/cpp_guide)
set(U8G2GL_CPP_GUIDE_PROJECT ${U8G2GL_CPP_GUIDE_DIR}/src/u8g2gl)
file(GLOB U8G2GL_CPP_GUIDE_SOURCES CONFIGURE_DEPENDS
    ${U8G2GL_CPP_GUIDE_PROJECT}/generated/*.cpp
    ${U8G2GL_CPP_GUIDE_PROJECT}/widgets/*/*.cpp
)
add_executable(test_cpp_guide
    test_cpp_guide.cpp
    ${PROJECT_SOURCE_DIR}/wasm/memory_display.cpp
    ${U8G2GL_RUNTIME_SOURCES}
    ${U8G2GL_CPP_GUIDE_SOURCES}
)
set_property(SOURCE test_cpp_guide.cpp APPEND PROPERTY INCLUDE_DIRECTORIES ${U8G2GL_CPP_GUIDE_DIR})
target_include_directories(test_cpp_guide PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/arduino_library/stub
    ${PROJECT_SOURCE_DIR}/wasm
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_cpp_guide SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
    ${U8G2GL_U8G2_DIR}/csrc
)
target_compile_definitions(test_cpp_guide PRIVATE
    ARDUINO=10819
    # By its path: the runtime units compiled here find it with no -I.
    U8G2GL_GENERATED_CONFIG="${U8G2GL_CPP_GUIDE_PROJECT}/generated/u8g2gl_generated_config.h"
)
target_link_libraries(test_cpp_guide PRIVATE
    u8g2gl_parity_csrc
    GTest::gtest_main
)
target_compile_options(test_cpp_guide PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_cpp_guide)

# --- Everything that ships to a board, in every standard a core may use ---
# Arduino's cores compile C++11 (its own ESP32 package, SAMD, Due), C++14 (Mbed)
# and C++17; Espressif's and Arduino-Pico go to C++20 and past it. So the
# runtime, the examples, the C++ guide's widget classes and the generated projects
# with every control, chart and status icon are compiled as the oldest, the one between and the newest
# CMake 3.16 knows, each strict, with no warning. Compiled only: the tests run
# the runtime itself.
file(GLOB U8G2GL_FLOOR_SOURCES CONFIGURE_DEPENDS
    ${PROJECT_SOURCE_DIR}/examples/*/src/u8g2gl/generated/*.cpp
    ${PROJECT_SOURCE_DIR}/examples/*/src/u8g2gl/widgets/*/*.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/input_menu/generated/*.cpp
    ${PROJECT_SOURCE_DIR}/cli/test/generator/fixtures/chart-project/expected/*.cpp
    ${PROJECT_SOURCE_DIR}/cli/test/generator/fixtures/status-project/expected/*.cpp
)
foreach(standard 11 14 20)
  add_library(u8g2gl_floor_${standard} OBJECT
      ${U8G2GL_RUNTIME_SOURCES}
      ${U8G2GL_FLOOR_SOURCES}
      ${U8G2GL_CPP_GUIDE_SOURCES}
  )
  set_target_properties(u8g2gl_floor_${standard} PROPERTIES CXX_STANDARD ${standard})
  target_include_directories(u8g2gl_floor_${standard} PRIVATE
      ${PROJECT_SOURCE_DIR}/src
      ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
  )
  target_include_directories(u8g2gl_floor_${standard} SYSTEM PRIVATE
      ${U8G2GL_U8G2_DIR}/cppsrc
      ${U8G2GL_U8G2_DIR}/csrc
  )
  target_compile_definitions(u8g2gl_floor_${standard} PRIVATE ARDUINO=10819)
  target_compile_options(u8g2gl_floor_${standard} PRIVATE -Wall -Wextra -Wpedantic -Werror)
endforeach()

# --- A project generated by an earlier version, against this runtime ---
# docs/reference/compatibility.md promises that code from any 1.x CLI compiles
# with any later 1.x runtime. test/compatibility/ is one such project: its
# generated code and its widget classes are committed and are not generated
# again when the generator changes (its u8g2gl.xml says when they are). So this
# fails when the runtime drops or renames something they use, adds a function
# with no body for a widget to write, or adds a field anywhere but at the end of
# a table that generated code fills by position. A field added at the end with no
# default is a warning, so that one warning is an error here.
set(U8G2GL_COMPATIBILITY_DIR ${CMAKE_CURRENT_SOURCE_DIR}/compatibility)
file(GLOB U8G2GL_COMPATIBILITY_SOURCES CONFIGURE_DEPENDS
    ${U8G2GL_COMPATIBILITY_DIR}/generated/*.cpp
    ${U8G2GL_COMPATIBILITY_DIR}/widgets/*/*.cpp
)
add_executable(test_compatibility
    test_compatibility.cpp
    ${PROJECT_SOURCE_DIR}/wasm/memory_display.cpp
    ${U8G2GL_RUNTIME_SOURCES}
    ${U8G2GL_COMPATIBILITY_SOURCES}
)
target_include_directories(test_compatibility PRIVATE
    ${PROJECT_SOURCE_DIR}/wasm
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_compatibility SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
    ${U8G2GL_U8G2_DIR}/csrc
)
target_compile_definitions(test_compatibility PRIVATE ARDUINO=10819)
target_link_libraries(test_compatibility PRIVATE
    u8g2gl_parity_csrc
    GTest::gtest_main
)
target_compile_options(test_compatibility PRIVATE
    -Wall -Wextra -Wpedantic -Werror=missing-field-initializers
)
u8g2gl_discover_tests(test_compatibility)

# --- Firmware pays nothing for the editor ([UD-4]) ---
# The registry and src/editor/u8g2gl_editor.cpp compile to nothing without
# U8G2GL_EDITOR. Proven on the linked artefacts rather than assumed: nm must find
# no editor symbol — u8g2gl_editor_* or the generated ui_editor_* — in the
# firmware library or the firmware fixture binary, and the same check must find
# them in the editor binary, so a pattern that matched nothing could not pass.
set(U8G2GL_EDITOR_SYMBOL_PATTERN "u8g2gl_editor|ui_editor")
function(u8g2gl_check_editor_symbols name file expect)
    add_test(NAME EditorSymbols.${name}
        COMMAND ${CMAKE_COMMAND}
            -DNM=${CMAKE_NM}
            -DFILE=${file}
            -DPATTERN=${U8G2GL_EDITOR_SYMBOL_PATTERN}
            -DEXPECT=${expect}
            -P ${CMAKE_CURRENT_SOURCE_DIR}/check_editor_symbols.cmake
    )
endfunction()
u8g2gl_check_editor_symbols(FirmwareLibraryHasNoEditorSymbols $<TARGET_FILE:u8g2gl> absent)
u8g2gl_check_editor_symbols(FirmwareFixtureBinaryHasNoEditorSymbols $<TARGET_FILE:test_generated_fixture> absent)
u8g2gl_check_editor_symbols(EditorBinaryHasEditorSymbols $<TARGET_FILE:test_editor> present)

# All invoke the build system on the same tree; never run them concurrently.
set_tests_properties(
    VersionGuard.MatchingSchemaMajorCompiles
    VersionGuard.SchemaOneZeroCompiles
    VersionGuard.SchemaMinorIsNotCompared
    VersionGuard.MismatchedSchemaMajorFailsToCompile
    VersionGuard.SchemaBeforeOneZeroFailsToCompile
    VersionGuard.OlderRuntimeFailsToCompile
    VersionGuard.MismatchedRuntimeMajorFailsToCompile
    VersionGuard.RuntimeAtLeastMatchCompiles
    VersionGuard.NewerRuntimeAtLeastCompiles
    VersionGuard.RuntimeOnePatchShortFailsToCompile
    VersionGuard.GeneratedConfigCompiles
    VersionGuard.PreMacroRuntimeFailsByName
    FillGuard.MatchingFieldsCompile
    FillGuard.MismatchedFieldsFailNamingTheWidgetAndData
    RealU8g2.RuntimeCompilesAgainstRealHeaders
    PROPERTIES RESOURCE_LOCK u8g2gl_build_tree
)

# --- A class moving a container of its <view> (§7.2) ---
# The CLI's container-move-project fixture: a layout + C++ widget whose class
# moves `tray` from on_view_ready(), from tick() and from the commit() of
# rows the application fills through the facade, home shown or not. Built with its class
# against real U8G2, the tray's object, drawn and bound contents are checked
# in pixels where the class leaves the tray; built by the editor host from
# the editor target, the same moves are checked in the stub's call log.
# container-move-golden.test.ts fails if regenerating the fixture changes a
# committed byte.
set(U8G2GL_CONTAINER_MOVE_DIR ${PROJECT_SOURCE_DIR}/cli/test/generator/fixtures/container-move-project)
u8g2gl_stage_project(container_move
    GENERATED ${U8G2GL_CONTAINER_MOVE_DIR}/expected
    EDITOR ${U8G2GL_CONTAINER_MOVE_DIR}/expected_editor
    WIDGETS ${U8G2GL_CONTAINER_MOVE_DIR}/widgets/wd_slider
)
set(U8G2GL_CONTAINER_MOVE_DIR_STAGED ${container_move_STAGED})

add_executable(test_container_move_fixture
    test_container_move_fixture.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
    ${U8G2GL_CONTAINER_MOVE_DIR_STAGED}/generated/ui.cpp
    ${U8G2GL_CONTAINER_MOVE_DIR_STAGED}/generated/ui_fonts.cpp
    ${U8G2GL_CONTAINER_MOVE_DIR_STAGED}/generated/ui_images.cpp
    ${U8G2GL_CONTAINER_MOVE_DIR_STAGED}/generated/ui_screen_away.cpp
    ${U8G2GL_CONTAINER_MOVE_DIR_STAGED}/generated/ui_screen_home.cpp
    ${U8G2GL_CONTAINER_MOVE_DIR_STAGED}/generated/ui_styles.cpp
    ${U8G2GL_CONTAINER_MOVE_DIR_STAGED}/generated/ui_subjects.cpp
    ${U8G2GL_CONTAINER_MOVE_DIR_STAGED}/widgets/wd_slider/wd_slider.cpp
)
u8g2gl_driver_includes(test_container_move_fixture.cpp ${U8G2GL_CONTAINER_MOVE_DIR_STAGED} wd_slider)
target_include_directories(test_container_move_fixture PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_container_move_fixture SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_container_move_fixture PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_container_move_fixture PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_container_move_fixture)

add_executable(test_container_move_editor
    test_container_move_editor.cpp
    editor_host/editor_host.cpp
    editor_host/scene_json.cpp
    ${U8G2GL_FIXTURE_DIR}/support/fixture_u8g2_fonts.cpp
    ${U8G2GL_CONTAINER_MOVE_DIR_STAGED}/generated_editor/ui_editor_registry.cpp
    ${U8G2GL_CONTAINER_MOVE_DIR_STAGED}/widgets/wd_slider/wd_slider.cpp
)
u8g2gl_driver_includes(test_container_move_editor.cpp ${U8G2GL_CONTAINER_MOVE_DIR_STAGED} wd_slider)
target_include_directories(test_container_move_editor PRIVATE
    ${U8G2GL_FIXTURE_DIR}/support
    ${CMAKE_CURRENT_SOURCE_DIR}/editor_host
)
target_compile_definitions(test_container_move_editor PRIVATE
    U8G2GL_CONTAINER_MOVE_SCENE_PATH="${U8G2GL_CONTAINER_MOVE_DIR}/expected_editor/ui_scene.json"
)
target_link_libraries(test_container_move_editor PRIVATE
    u8g2gl_editor_runtime
    GTest::gtest_main
)
target_compile_options(test_container_move_editor PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_container_move_editor)

# --- A container whose position is bound, holding children (§7.2, §21 Q-16) ---
# The CLI's bound-container-project fixture: `panel` binds its x with no
# literal and holds an object, a drawn element, a nested container, an
# anchored element and a centred one; `badge`, a composite instance, binds its
# y. Built against real U8G2, setting each subject moves the container, and
# every descendant follows by the same delta, objects and drawn pixels alike.
# Its `nested` screen binds positions inside containers bound on the same
# axis, to depth 2; the editor host builds the same from the editor target.
# bound-container-golden.test.ts fails if regenerating the fixture changes a
# committed byte.
set(U8G2GL_BOUND_CONTAINER_DIR ${PROJECT_SOURCE_DIR}/cli/test/generator/fixtures/bound-container-project)

add_executable(test_bound_container_fixture
    test_bound_container_fixture.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
    ${U8G2GL_BOUND_CONTAINER_DIR}/expected/ui.cpp
    ${U8G2GL_BOUND_CONTAINER_DIR}/expected/ui_fonts.cpp
    ${U8G2GL_BOUND_CONTAINER_DIR}/expected/ui_images.cpp
    ${U8G2GL_BOUND_CONTAINER_DIR}/expected/ui_screen_home.cpp
    ${U8G2GL_BOUND_CONTAINER_DIR}/expected/ui_screen_launch.cpp
    ${U8G2GL_BOUND_CONTAINER_DIR}/expected/ui_screen_nested.cpp
    ${U8G2GL_BOUND_CONTAINER_DIR}/expected/ui_styles.cpp
    ${U8G2GL_BOUND_CONTAINER_DIR}/expected/ui_subjects.cpp
)
# The driver names ui.hpp by file name; the generated units need no -I.
set_property(SOURCE test_bound_container_fixture.cpp APPEND PROPERTY INCLUDE_DIRECTORIES ${U8G2GL_BOUND_CONTAINER_DIR}/expected)
target_include_directories(test_bound_container_fixture PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_bound_container_fixture SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_bound_container_fixture PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_bound_container_fixture PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_bound_container_fixture)

add_executable(test_bound_container_editor
    test_bound_container_editor.cpp
    editor_host/editor_host.cpp
    editor_host/scene_json.cpp
    ${U8G2GL_FIXTURE_DIR}/support/fixture_u8g2_fonts.cpp
    ${U8G2GL_BOUND_CONTAINER_DIR}/expected_editor/ui_editor_registry.cpp
)
target_include_directories(test_bound_container_editor PRIVATE
    ${U8G2GL_FIXTURE_DIR}/support
    ${CMAKE_CURRENT_SOURCE_DIR}/editor_host
)
target_compile_definitions(test_bound_container_editor PRIVATE
    U8G2GL_BOUND_CONTAINER_SCENE_PATH="${U8G2GL_BOUND_CONTAINER_DIR}/expected_editor/ui_scene.json"
)
target_link_libraries(test_bound_container_editor PRIVATE
    u8g2gl_editor_runtime
    GTest::gtest_main
)
target_compile_options(test_bound_container_editor PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_bound_container_editor)

# --- The scenario tests' fixtures (S-1): each scenario's generated output,
# compiled, with its editor-parity check. test/scenarios/CMakeLists.txt says how.
set(U8G2GL_TEST_DIR ${CMAKE_CURRENT_SOURCE_DIR})
add_subdirectory(scenarios)

# --- The link guard: unused optional features stay out of firmware (M-2 WO4).
# test/feature_link/CMakeLists.txt says how.
add_subdirectory(feature_link)

# --- Real U8G2: turned and double-size text, against level text turned here ---
add_executable(test_turned_text
    test_turned_text.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_turned_text PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_turned_text SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_turned_text PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_turned_text PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_turned_text)

# --- Real U8G2: text on several lines, against a label for each ---
add_executable(test_wrapped_text
    test_wrapped_text.cpp
    $<TARGET_OBJECTS:u8g2gl_real_u8g2>
)
target_include_directories(test_wrapped_text PRIVATE
    ${PROJECT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/real_u8g2
)
target_include_directories(test_wrapped_text SYSTEM PRIVATE
    ${U8G2GL_U8G2_DIR}/cppsrc
)
target_link_libraries(test_wrapped_text PRIVATE
    u8g2gl_u8g2_csrc_arduino
    u8g2gl_u8g2_fonts_csrc
    GTest::gtest_main
)
target_compile_options(test_wrapped_text PRIVATE
    -Wall -Wextra -Wpedantic
)
u8g2gl_discover_tests(test_wrapped_text)
