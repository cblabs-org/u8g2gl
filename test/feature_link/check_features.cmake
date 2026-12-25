# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: test/feature_link/check_features.cmake
# Purpose: Fails unless a linked program holds exactly the optional features
#          expected_features.txt lists for it: neither one it does not use, which
#          would be firmware paid for by nobody, nor one short; and the other
#          symbols its `holds` and `lacks` lines name.
# Description: Lists the program's symbols once and matches each feature's
#              pattern. The symbols are the evidence, not the linker's map, which
#              also names what it threw away. A list that cannot be read, or has
#              no main or no runtime function in it, fails.
#
# Usage: cmake -DNM=<nm> -DPROGRAM=<file> -DNAME=<kind/name>
#              -DEXPECTED=<expected_features.txt> -P check_features.cmake

# --- Step 1: The program's symbols, which must be readable and its own ---
execute_process(COMMAND ${NM} ${PROGRAM}
    OUTPUT_VARIABLE symbols ERROR_VARIABLE problem RESULT_VARIABLE status)
if(NOT status EQUAL 0)
    message(FATAL_ERROR "${NM} could not read ${PROGRAM}: ${problem}")
endif()
foreach(always "main" "ui_handler")
    if(NOT symbols MATCHES "${always}")
        message(FATAL_ERROR "${PROGRAM} shows no ${always} symbol, so its symbols prove nothing")
    endif()
endforeach()

# --- Step 2: What the list says this program holds ---
file(STRINGS ${EXPECTED} lines ENCODING UTF-8)
set(listed FALSE)
set(expected)
foreach(line IN LISTS lines)
    if(line MATCHES "^([a-z]+/[a-z0-9_]+):(.*)$" AND CMAKE_MATCH_1 STREQUAL NAME)
        set(listed TRUE)
        separate_arguments(expected UNIX_COMMAND "${CMAKE_MATCH_2}")
    endif()
endforeach()
if(NOT listed)
    message(FATAL_ERROR "${EXPECTED} has no line for ${NAME}")
endif()

# --- Step 3: Every feature, checked both ways ---
set(features)
set(failures)
foreach(line IN LISTS lines)
    if(NOT line MATCHES "^feature ([a-z_]+) (.+)$")
        continue()
    endif()
    set(feature ${CMAKE_MATCH_1})
    set(pattern "${CMAKE_MATCH_2}")
    list(APPEND features ${feature})
    string(REGEX MATCHALL "[^ \n]*(${pattern})[^ \n]*" found "${symbols}")
    list(FIND expected ${feature} wanted)
    if(found AND wanted EQUAL -1)
        list(REMOVE_DUPLICATES found)
        string(REPLACE ";" "\n    " found "${found}")
        string(APPEND failures "\n  ${feature} is linked, but nothing in ${NAME} uses it:\n    ${found}")
    elseif(NOT found AND NOT wanted EQUAL -1)
        string(APPEND failures "\n  ${feature} is not linked, but ${NAME} uses it (looked for ${pattern})")
    endif()
endforeach()

# --- Step 4: A misspelt feature must not pass as one that is absent ---
foreach(feature IN LISTS expected)
    list(FIND features ${feature} known)
    if(known EQUAL -1)
        string(APPEND failures "\n  ${NAME} expects '${feature}', which no feature line describes")
    endif()
endforeach()

# --- Step 5: The other symbols the list says it must have, or must not ---
foreach(line IN LISTS lines)
    if(NOT line MATCHES "^(holds|lacks) ([a-z]+/[a-z0-9_]+) (.+)$" OR NOT CMAKE_MATCH_2 STREQUAL NAME)
        continue()
    endif()
    set(rule ${CMAKE_MATCH_1})
    set(pattern "${CMAKE_MATCH_3}")
    string(REGEX MATCH "[^ \n]*(${pattern})[^ \n]*" found "${symbols}")
    if(rule STREQUAL "holds" AND NOT found)
        string(APPEND failures "\n  ${pattern} is not linked, but ${NAME} uses it")
    elseif(rule STREQUAL "lacks" AND found)
        string(APPEND failures "\n  ${found} is linked, but nothing in ${NAME} uses it")
    endif()
endforeach()
if(NOT features)
    string(APPEND failures "\n  ${EXPECTED} describes no feature")
endif()
if(failures)
    message(FATAL_ERROR "${PROGRAM} does not hold the optional features listed for ${NAME}:${failures}")
endif()
