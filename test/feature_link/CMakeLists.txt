# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: test/feature_link/CMakeLists.txt
# Purpose: The link guard (M-2 WO4). An optional part of the runtime is in
#          firmware only when something uses it, and one careless reference from
#          the core would put it back in every program without failing a single
#          behaviour test. This links small programs the way firmware is linked
#          and reads which features' symbols each holds.
# Description: One program and one test, FeatureLink.<kind>/<name>, for each
#              line of expected_features.txt, which says what each holds. The
#              runtime and U8G2 are compiled for size with a section per
#              function, and the linker drops what nothing reaches
#              (--gc-sections, or -dead_strip on macOS). The runtime is linked as
#              objects, never from an archive: the Arduino IDE links it so, and an
#              archive would leave out an unused file whatever referred to it.
#              U8G2 is the real one, whose own drawing is part of the cost.

# Firmware is not built with U8G2GL_DEBUG, whose checks the rest of the suite turns on.
get_directory_property(_definitions COMPILE_DEFINITIONS)
list(REMOVE_ITEM _definitions U8G2GL_DEBUG)
set_directory_properties(PROPERTIES COMPILE_DEFINITIONS "${_definitions}")

set(U8G2GL_FEATURE_LINK_EXPECTED ${CMAKE_CURRENT_SOURCE_DIR}/expected_features.txt)
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS ${U8G2GL_FEATURE_LINK_EXPECTED})

# --- How firmware is compiled and linked ---
add_library(u8g2gl_feature_link_flags INTERFACE)
target_compile_definitions(u8g2gl_feature_link_flags INTERFACE ARDUINO=10819)
target_compile_options(u8g2gl_feature_link_flags INTERFACE
    -Os -ffunction-sections -fdata-sections
    $<$<COMPILE_LANGUAGE:CXX>:-fno-exceptions>
    $<$<COMPILE_LANGUAGE:CXX>:-fno-rtti>
)
target_include_directories(u8g2gl_feature_link_flags INTERFACE
    ${PROJECT_SOURCE_DIR}/src
    ${U8G2GL_TEST_DIR}/real_u8g2
)
target_include_directories(u8g2gl_feature_link_flags SYSTEM INTERFACE
    ${U8G2GL_U8G2_DIR}/cppsrc
    ${U8G2GL_U8G2_DIR}/csrc
)
if(APPLE)
  set(_drop_unused -Wl,-dead_strip)
else()
  set(_drop_unused -Wl,--gc-sections)
endif()

# --- The runtime and U8G2, once for every program ---
add_library(u8g2gl_feature_link_runtime OBJECT ${U8G2GL_RUNTIME_SOURCES})
target_link_libraries(u8g2gl_feature_link_runtime PRIVATE u8g2gl_feature_link_flags)
target_compile_options(u8g2gl_feature_link_runtime PRIVATE -Wall -Wextra -Wpedantic)

add_library(u8g2gl_feature_link_u8g2 OBJECT ${U8G2GL_U8G2_BOUND_SOURCES} ${U8G2GL_U8G2_RUNTIME_SOURCES})
target_link_libraries(u8g2gl_feature_link_u8g2 PRIVATE u8g2gl_feature_link_flags)
target_compile_options(u8g2gl_feature_link_u8g2 PRIVATE -w)

# u8g2gl_add_feature_link(<kind/name> <source> ...)
# One program, and the test that reads it.
function(u8g2gl_add_feature_link name)
  string(REPLACE "/" "_" target feature_link_${name})
  add_executable(${target} ${ARGN}
      $<TARGET_OBJECTS:u8g2gl_feature_link_runtime>
      $<TARGET_OBJECTS:u8g2gl_feature_link_u8g2>
  )
  target_link_libraries(${target} PRIVATE u8g2gl_feature_link_flags u8g2gl_u8g2_fonts_csrc ${_drop_unused})
  target_compile_options(${target} PRIVATE -Wall -Wextra -Wpedantic)
  add_test(NAME FeatureLink.${name}
      COMMAND ${CMAKE_COMMAND} -DNM=${CMAKE_NM} -DPROGRAM=$<TARGET_FILE:${target}> -DNAME=${name}
              -DEXPECTED=${U8G2GL_FEATURE_LINK_EXPECTED}
              -P ${CMAKE_CURRENT_SOURCE_DIR}/check_features.cmake
  )
endfunction()

# u8g2gl_add_feature_link_project(<kind/name> <generated dir> <widgets dir>)
# A generated design's program, compiled from its staged copy, where a widget's
# class and the generated code include each other by relative paths. The include
# path is project_main.cpp's, for ui.hpp. The CLI
# suite holds each committed directory to exactly what the generator writes,
# so its units are globbed.
function(u8g2gl_add_feature_link_project name generated widgets)
  string(REPLACE "/" "_" stage feature_link_${name})
  file(GLOB classes CONFIGURE_DEPENDS ${widgets}/*/*.cpp)
  set(folders)
  foreach(class IN LISTS classes)
    get_filename_component(folder ${class} DIRECTORY)
    list(APPEND folders ${folder})
  endforeach()
  list(REMOVE_DUPLICATES folders)
  u8g2gl_stage_project(${stage} GENERATED ${generated} WIDGETS ${folders})
  set(root ${${stage}_STAGED})
  file(GLOB units ${root}/generated/*.cpp ${root}/widgets/*/*.cpp)
  u8g2gl_add_feature_link(${name} project_main.cpp ${units})
  target_include_directories(${stage} PRIVATE ${root}/generated)
endfunction()

# --- One program per line of the list ---
file(STRINGS ${U8G2GL_FEATURE_LINK_EXPECTED} _lines REGEX "^[a-z]+/" ENCODING UTF-8)
foreach(_line IN LISTS _lines)
  if(NOT _line MATCHES "^([a-z]+)/([a-z0-9_]+):")
    message(FATAL_ERROR "expected_features.txt: cannot read '${_line}'")
  endif()
  set(_kind ${CMAKE_MATCH_1})
  set(_name ${CMAKE_MATCH_2})
  if(_kind STREQUAL "scenario")
    u8g2gl_add_feature_link_project(scenario/${_name}
        ${U8G2GL_TEST_DIR}/scenarios/${_name}/generated ${U8G2GL_TEST_DIR}/scenarios/${_name}/project/widgets)
  elseif(_kind STREQUAL "design")
    u8g2gl_add_feature_link_project(design/${_name}
        ${CMAKE_CURRENT_SOURCE_DIR}/projects/${_name}/generated ${CMAKE_CURRENT_SOURCE_DIR}/projects/${_name}/widgets)
  elseif(_kind STREQUAL "class")
    u8g2gl_add_feature_link(class/${_name} cpp_main.cpp cpp/none.cpp)
    target_compile_definitions(feature_link_class_${_name} PRIVATE FEATURE_LINK_CLASS=${_name})
  elseif(_kind STREQUAL "cpp")
    u8g2gl_add_feature_link(cpp/${_name} cpp_main.cpp cpp/${_name}.cpp)
    target_compile_definitions(feature_link_cpp_${_name} PRIVATE FEATURE_LINK_CLASS=u8g2gl_obj)
  else()
    message(FATAL_ERROR "expected_features.txt: no program kind '${_kind}'")
  endif()
endforeach()
