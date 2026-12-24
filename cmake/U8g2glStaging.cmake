# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
#
# https://github.com/cblabs-org/u8g2gl
#
# SPDX-License-Identifier: MIT
#
# File: cmake/U8g2glStaging.cmake
# Purpose: Compiles committed fixtures' generated code and widget classes with
#          no include path into the project (A-1 WO3), as the Arduino IDE
#          compiles a sketch. Included by test/CMakeLists.txt (the C++ suite)
#          and wasm/CMakeLists.txt (the editor and harness Wasm builds).
#
# Exports:
# - u8g2gl_stage_project(): Copy a fixture into the build tree in the project's layout
# - u8g2gl_driver_includes(): The include path one hand-written test driver needs
#
# Generated code names a widget's class by its path from the output directory
# (`../widgets/<name>/<name>.hpp`), and a layout + C++ widget's class names its
# generated base by its path from its own folder
# (`../../generated/<name>_view.hpp`), because the Arduino IDE has no
# per-sketch -I. A committed fixture is not always laid out that way: the CLI's
# goldens are in expected/, a scenario's generated/ sits beside its project/,
# and some fixtures borrow the departures project's classes. So each is
# staged into the build tree in the project's own layout, and its generated
# units and widget classes are compiled from there with no -I for the
# project's folders at all. Only the hand-written test driver, which includes
# ui.hpp and the classes by name, gets them, through u8g2gl_driver_includes().
#
#   u8g2gl_stage_project(<name> GENERATED <dir> [EDITOR <dir>]
#                        [WIDGETS <dir>|<widget>=<dir> ...])
#
# Sets <name>_STAGED to the staged project root, which holds generated/,
# generated_editor/ and widgets/<widget>/. Files are copied with configure_file,
# so editing a committed one re-stages it at the next build, and a staged file
# whose original is gone is removed, so a unit the generator stops emitting
# fails the build rather than compiling from a stale copy.
function(_u8g2gl_stage_dir from to)
  file(GLOB files LIST_DIRECTORIES false CONFIGURE_DEPENDS ${from}/*)
  set(wanted)
  foreach(file IN LISTS files)
    get_filename_component(name ${file} NAME)
    configure_file(${file} ${to}/${name} COPYONLY)
    list(APPEND wanted ${to}/${name})
  endforeach()
  file(GLOB staged LIST_DIRECTORIES false ${to}/*)
  foreach(file IN LISTS staged)
    if(NOT file IN_LIST wanted)
      file(REMOVE ${file})
    endif()
  endforeach()
endfunction()

function(u8g2gl_stage_project name)
  cmake_parse_arguments(STAGE "" "GENERATED;EDITOR" "WIDGETS" ${ARGN})
  set(root ${CMAKE_BINARY_DIR}/staged/${name})
  _u8g2gl_stage_dir(${STAGE_GENERATED} ${root}/generated)
  if(STAGE_EDITOR)
    _u8g2gl_stage_dir(${STAGE_EDITOR} ${root}/generated_editor)
  endif()
  foreach(widget IN LISTS STAGE_WIDGETS)
    if(widget MATCHES "^([A-Za-z0-9_]+)=(.+)$")
      _u8g2gl_stage_dir(${CMAKE_MATCH_2} ${root}/widgets/${CMAKE_MATCH_1})
    else()
      get_filename_component(widget_name ${widget} NAME)
      _u8g2gl_stage_dir(${widget} ${root}/widgets/${widget_name})
    endif()
  endforeach()
  set(${name}_STAGED ${root} PARENT_SCOPE)
endfunction()

# The include path a test driver (never a generated unit or a widget class)
# needs to name ui.hpp and the staged classes by file name.
#   u8g2gl_driver_includes(<driver.cpp> <staged root> [<widget> ...])
function(u8g2gl_driver_includes driver root)
  set(dirs ${root}/generated)
  foreach(widget IN LISTS ARGN)
    list(APPEND dirs ${root}/widgets/${widget})
  endforeach()
  set_property(SOURCE ${driver} APPEND PROPERTY INCLUDE_DIRECTORIES ${dirs})
endfunction()
