cmake_minimum_required(VERSION 3.16)
project(u8g2gl VERSION 1.3.0 LANGUAGES CXX)

# --- Runtime version agreement (§16, .agents/rules/03-versioning.md) ---
# The runtime version is stated three times: here, for CMake packaging; in
# library.json, for PlatformIO; and in u8g2gl_version.h, for the compile-time
# guard generated code relies on. Read the header and refuse to configure if
# either other statement differs, so a bump to one cannot ship without the
# rest. Re-configure whenever the header or library.json changes. library.json
# is read with a regex, not string(JSON), which needs CMake 3.19 where the
# floor here is 3.16.
set(_u8g2gl_version_header "${CMAKE_CURRENT_SOURCE_DIR}/src/core/u8g2gl_version.h")
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS "${_u8g2gl_version_header}")
file(STRINGS "${_u8g2gl_version_header}" _u8g2gl_version_lines
    REGEX "^#define U8G2GL_VERSION_(MAJOR|MINOR|PATCH) +[0-9]+")
foreach(_part MAJOR MINOR PATCH)
    if(NOT _u8g2gl_version_lines MATCHES "#define U8G2GL_VERSION_${_part} +([0-9]+)")
        message(FATAL_ERROR "u8g2gl_version.h does not define U8G2GL_VERSION_${_part}")
    endif()
    set(_u8g2gl_header_${_part} "${CMAKE_MATCH_1}")
endforeach()
set(_u8g2gl_header_version
    "${_u8g2gl_header_MAJOR}.${_u8g2gl_header_MINOR}.${_u8g2gl_header_PATCH}")
if(NOT _u8g2gl_header_version VERSION_EQUAL PROJECT_VERSION)
    message(FATAL_ERROR
        "Runtime version mismatch: CMakeLists.txt says ${PROJECT_VERSION}, "
        "src/core/u8g2gl_version.h says ${_u8g2gl_header_version}. "
        "Bump both together.")
endif()

set(_u8g2gl_library_json "${CMAKE_CURRENT_SOURCE_DIR}/library.json")
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS "${_u8g2gl_library_json}")
file(STRINGS "${_u8g2gl_library_json}" _u8g2gl_library_json_lines
    REGEX "^ *\"version\" *: *\"[^\"]*\"")
if(NOT _u8g2gl_library_json_lines MATCHES "\"version\" *: *\"([^\"]*)\"")
    message(FATAL_ERROR "library.json has no top-level \"version\" field")
endif()
set(_u8g2gl_library_version "${CMAKE_MATCH_1}")
if(NOT _u8g2gl_library_version VERSION_EQUAL _u8g2gl_header_version)
    message(FATAL_ERROR
        "Runtime version mismatch: library.json says ${_u8g2gl_library_version}, "
        "src/core/u8g2gl_version.h says ${_u8g2gl_header_version}. "
        "Bump both together.")
endif()

# The tests, and the editor they and wasm/ build. What ships to a board is held
# to C++11 (docs/reference/arduino-library.md): u8g2gl below, and the
# u8g2gl_floor_* targets in test/CMakeLists.txt.
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

option(U8G2GL_BUILD_TESTS "Build U8G2GL tests" ON)
# On, the test suite compiles the runtime with U8G2GL_DEBUG, so a binding with no
# pool, or an observer that does not fit in its subject, stops the test that made
# it instead of only returning false. Off checks the runtime as firmware gets it.
option(U8G2GL_TESTS_DEBUG "Compile the tests' runtime with U8G2GL_DEBUG" ON)

# One list of runtime sources, absolute so test/ can reuse it: the real-U8G2
# acceptance target (test/CMakeLists.txt) must compile exactly what the library
# compiles, or a source added here would escape the check.
set(U8G2GL_RUNTIME_SOURCES
    ${CMAKE_CURRENT_SOURCE_DIR}/src/u8g2gl.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/core/u8g2gl_obj.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/core/u8g2gl_format.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/core/u8g2gl_options.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/core/u8g2gl_range.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/binding/u8g2gl_rows.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/label/u8g2gl_label.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/label/u8g2gl_scroll_label.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/label/u8g2gl_wrap_label.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/label/u8g2gl_turned_label.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/label/u8g2gl_turned_scroll_label.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/glyph/u8g2gl_turned_glyph.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/draw/u8g2gl_turn.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/xbm/u8g2gl_xbm.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/glyph/u8g2gl_glyph.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/progress_bar/u8g2gl_progress_bar.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/progress_bar/u8g2gl_range_bar.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/gauge/u8g2gl_gauge.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/range_control/u8g2gl_range_control.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/slider/u8g2gl_slider.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/spinbox/u8g2gl_spinbox.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/choice/u8g2gl_choice.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/radio/u8g2gl_radio.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/selector/u8g2gl_selector.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/list/u8g2gl_list.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/list/u8g2gl_row_list.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/icon_menu/u8g2gl_icon_menu.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/page_dots/u8g2gl_page_dots.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/battery/u8g2gl_battery.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/chart/u8g2gl_chart.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/chart/u8g2gl_chart_line.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/chart/u8g2gl_chart_bar.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/chart/u8g2gl_chart_scale.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/chart/u8g2gl_chart_numbers.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/chart/u8g2gl_peak_chart.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/signal/u8g2gl_signal.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/signal/u8g2gl_signal_bars.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/signal/u8g2gl_signal_wifi.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/spinner/u8g2gl_spinner.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/spinner/u8g2gl_spinner_dots.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/spinner/u8g2gl_spinner_arc.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/clock/u8g2gl_clock.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/switch/u8g2gl_switch.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/checkbox/u8g2gl_checkbox.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/button/u8g2gl_button.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/button/u8g2gl_shadow_button.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/widgets/log/u8g2gl_log.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/core/u8g2gl_tree.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/binding/u8g2gl_series.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/binding/u8g2gl_subject.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/style/u8g2gl_style.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/core/u8g2gl_core.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/input/u8g2gl_input.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/draw/u8g2gl_draw.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/draw/u8g2gl_draw_arrows.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/draw/u8g2gl_draw_color.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/timing/u8g2gl_timer.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/src/timing/u8g2gl_wall_clock.cpp
    # The editor target's checks ([UD-4], PR-04 WO11). Entirely under
    # U8G2GL_EDITOR, so a firmware build compiles it to an empty translation
    # unit; test/CMakeLists.txt checks the firmware binaries carry none of it.
    ${CMAKE_CURRENT_SOURCE_DIR}/src/editor/u8g2gl_editor.cpp
)

if(NOT EMSCRIPTEN)
add_library(u8g2gl STATIC ${U8G2GL_RUNTIME_SOURCES})
# The oldest standard an Arduino core compiles with. The tests link this one, so
# they also show that units built as C++17 work with it.
set_target_properties(u8g2gl PROPERTIES CXX_STANDARD 11)

target_include_directories(u8g2gl PUBLIC
    $<BUILD_INTERFACE:${CMAKE_CURRENT_SOURCE_DIR}/src>
    $<INSTALL_INTERFACE:include>
)

target_compile_options(u8g2gl PRIVATE
    -Wall -Wextra -Wpedantic
)
endif()

if(U8G2GL_BUILD_TESTS AND NOT EMSCRIPTEN)
    if(U8G2GL_TESTS_DEBUG)
        # The other runtimes the tests build get it from test/CMakeLists.txt.
        target_compile_definitions(u8g2gl PRIVATE U8G2GL_DEBUG)
    endif()
    target_include_directories(u8g2gl PRIVATE
        ${CMAKE_CURRENT_SOURCE_DIR}/test/stubs
    )
    enable_testing()

    # The real-U8G2 acceptance target (test/CMakeLists.txt) compiles against the
    # pinned submodule. Check for it before anything else — including the
    # googletest download — so a fresh clone gets one clear instruction rather
    # than an opaque missing-header error part-way through the build.
    set(U8G2GL_U8G2_DIR ${CMAKE_CURRENT_SOURCE_DIR}/extern/u8g2)
    if(NOT EXISTS ${U8G2GL_U8G2_DIR}/cppsrc/U8g2lib.h)
        message(FATAL_ERROR
            "The U8G2 submodule is not initialised (${U8G2GL_U8G2_DIR} has no "
            "cppsrc/U8g2lib.h). The host tests compile the runtime against it. "
            "Run:\n  git submodule update --init --checkout extern/u8g2\n"
            "or configure with -DU8G2GL_BUILD_TESTS=OFF to build the library only.")
    endif()

    include(FetchContent)
    FetchContent_Declare(
        googletest
        GIT_REPOSITORY https://github.com/google/googletest.git
        GIT_TAG v1.14.0
    )
    # For Windows: Prevent overriding the parent project's compiler/linker settings
    set(gtest_force_shared_crt ON CACHE BOOL "" FORCE)
    FetchContent_MakeAvailable(googletest)

    add_subdirectory(test)
endif()

if(EMSCRIPTEN)
    add_subdirectory(wasm)
endif()
