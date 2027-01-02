# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: test/scenarios/CMakeLists.txt
# Purpose: The C++ side of the scenario tests' pin (S-1 PLAN, "The end-state is
#          pinned twice"). Each scenario's finished project is committed in
#          test/scenarios/<name>/project/, with its generated output beside it
#          (generated/, generated_editor/, stamped 0.0.0-golden; the CLI suite's
#          scenario-fixtures.test.ts fails if regenerating either changes a
#          byte). Here that output is compiled for the host and run: the
#          firmware screen functions and the editor host building the same
#          screens from the scene description must make the same U8G2 calls,
#          the test_editor_parity pattern, so a scenario reaches compiled
#          firmware code, not only valid XML.
# Description: u8g2gl_add_scenario() makes one program per scenario, as
#              test_static_children is made: the scenario's firmware units and
#              registry, the editor host, and its parity.cpp, linked against
#              the editor runtime (default capacities; the firmware units read
#              their own generated ones), with the U8G2 stub. The generated
#              fonts unit is compiled on its own with the scenarios' font
#              stand-ins forced in. Units are listed, never globbed: a unit the
#              generator stops emitting must fail the build. A scenario whose
#              project has widgets with a class of their own names them under
#              WIDGETS: each widget's <name>.cpp, from the committed project,
#              is compiled into the program (both targets build the same
#              class, as the designer's editor build and the firmware do).
#              The generated output and the widgets are staged in the build
#              tree as the project lays them out (u8g2gl_stage_project(),
#              test/CMakeLists.txt) and compiled from there with no include
#              path of the project's, since they include each other by
#              relative paths (A-1 WO3); only parity.cpp gets one, to name
#              ui.hpp and the classes.
#
#   u8g2gl_add_scenario(<name> UNITS <generated unit> ... [WIDGETS <widget> ...])

set(U8G2GL_SCENARIOS_DIR ${CMAKE_CURRENT_SOURCE_DIR})

function(u8g2gl_add_scenario name)
  cmake_parse_arguments(SCENARIO "" "" "UNITS;WIDGETS" ${ARGN})
  set(dir ${U8G2GL_SCENARIOS_DIR}/${name})
  set(widget_sources)
  foreach(widget IN LISTS SCENARIO_WIDGETS)
    list(APPEND widget_sources ${dir}/project/widgets/${widget})
  endforeach()
  u8g2gl_stage_project(scenario_${name}
      GENERATED ${dir}/generated
      EDITOR ${dir}/generated_editor
      WIDGETS ${widget_sources}
  )
  set(staged ${scenario_${name}_STAGED})
  set(generated ${staged}/generated)

  # --- The fonts unit, with the stand-in U8G2 font tables declared ---
  add_library(u8g2gl_scenario_${name}_fonts OBJECT ${generated}/ui_fonts.cpp)
  target_include_directories(u8g2gl_scenario_${name}_fonts PRIVATE
      ${U8G2GL_TEST_DIR}/stubs
      ${PROJECT_SOURCE_DIR}/src
  )
  target_compile_options(u8g2gl_scenario_${name}_fonts PRIVATE
      "SHELL:-include ${U8G2GL_SCENARIOS_DIR}/support/scenario_u8g2_fonts.h"
      -Wall -Wextra -Wpedantic
  )

  # --- Both targets in one program, and the parity check over them ---
  set(units)
  foreach(unit IN LISTS SCENARIO_UNITS)
    list(APPEND units ${generated}/${unit})
  endforeach()
  foreach(widget IN LISTS SCENARIO_WIDGETS)
    list(APPEND units ${staged}/widgets/${widget}/${widget}.cpp)
  endforeach()
  u8g2gl_driver_includes(${dir}/parity.cpp ${staged} ${SCENARIO_WIDGETS})
  add_executable(test_scenario_${name}
      ${dir}/parity.cpp
      ${U8G2GL_TEST_DIR}/editor_host/editor_host.cpp
      ${U8G2GL_TEST_DIR}/editor_host/scene_json.cpp
      ${U8G2GL_SCENARIOS_DIR}/support/scenario_u8g2_fonts.cpp
      ${staged}/generated_editor/ui_editor_registry.cpp
      ${units}
  )
  target_include_directories(test_scenario_${name} PRIVATE
      ${U8G2GL_SCENARIOS_DIR}/support
      ${U8G2GL_TEST_DIR}/editor_host
  )
  target_compile_definitions(test_scenario_${name} PRIVATE
      U8G2GL_SCENARIO_SCENE_PATH="${dir}/generated_editor/ui_scene.json"
  )
  target_link_libraries(test_scenario_${name} PRIVATE
      u8g2gl_scenario_${name}_fonts
      u8g2gl_editor_runtime
      GTest::gtest_main
  )
  target_compile_options(test_scenario_${name} PRIVATE
      -Wall -Wextra -Wpedantic
  )
  u8g2gl_discover_tests(test_scenario_${name})
endfunction()

# --- The scenarios (most from designer/e2e/scenarios/; greenhouse is for
# test/footprint/, and has no designer test) ---
u8g2gl_add_scenario(smoke UNITS
    ui.cpp
    ui_images.cpp
    ui_screen_main.cpp
    ui_styles.cpp
    ui_subjects.cpp
)
u8g2gl_add_scenario(departures UNITS
    ui.cpp
    ui_images.cpp
    ui_screen_main.cpp
    ui_styles.cpp
    ui_subjects.cpp
)
u8g2gl_add_scenario(settings UNITS
    ui.cpp
    ui_images.cpp
    ui_screen_about.cpp
    ui_screen_brightness.cpp
    ui_screen_main.cpp
    ui_styles.cpp
    ui_subjects.cpp
)
u8g2gl_add_scenario(question UNITS
    ui.cpp
    ui_images.cpp
    ui_screen_ask.cpp
    ui_screen_main.cpp
    ui_styles.cpp
    ui_subjects.cpp
)
u8g2gl_add_scenario(console UNITS
    ui.cpp
    ui_images.cpp
    ui_screen_main.cpp
    ui_styles.cpp
    ui_subjects.cpp
)
u8g2gl_add_scenario(greenhouse UNITS
    ui.cpp
    ui_images.cpp
    ui_screen_about.cpp
    ui_screen_alarms.cpp
    ui_screen_climate.cpp
    ui_screen_lighting.cpp
    ui_screen_menu.cpp
    ui_screen_main.cpp
    ui_screen_tanks.cpp
    ui_screen_watering.cpp
    ui_styles.cpp
    ui_subjects.cpp
)
u8g2gl_add_scenario(hybrid UNITS
    ui.cpp
    ui_images.cpp
    ui_screen_main.cpp
    ui_styles.cpp
    ui_subjects.cpp
    WIDGETS
    wd_zone_list
)
