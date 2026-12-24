# U8G2GL — declarative UI for U8G2 monochrome displays
# Copyright (c) 2026 Matt McNeill (CB Labs)
# SPDX-License-Identifier: MIT
#
# File: test/label_guard/check_symbols.cmake
# Purpose: Fails unless a linked program holds the scrolling label exactly when
#          it should. Reading the program is the only proof that a design with
#          no scrolling label pays for none: a reference from the plain label's
#          code or vtable would still compile, and every pixel test would pass.
# Description: Lists the program's symbols and looks for `u8g2gl_scroll_label`.
#              Both programs must hold `u8g2gl_label`, or the list is no evidence.
#
# Usage: cmake -DNM=<nm> -DPROGRAM=<file> -DEXPECT=<ABSENT|PRESENT> -P check_symbols.cmake

execute_process(COMMAND ${NM} ${PROGRAM} OUTPUT_VARIABLE symbols RESULT_VARIABLE status)
if(NOT status EQUAL 0)
    message(FATAL_ERROR "${NM} could not read ${PROGRAM}")
endif()

# Mangled names carry the class's length first: 12u8g2gl_label, 19u8g2gl_scroll_label.
if(NOT symbols MATCHES "12u8g2gl_label")
    message(FATAL_ERROR "${PROGRAM} shows no u8g2gl_label symbol, so its symbols prove nothing")
endif()
string(REGEX MATCHALL "[^ \n]*19u8g2gl_scroll_label[^ \n]*" scrolling "${symbols}")
if(EXPECT STREQUAL "ABSENT" AND scrolling)
    message(FATAL_ERROR "a program with only a plain label links the scrolling one: ${scrolling}")
elseif(EXPECT STREQUAL "PRESENT" AND NOT scrolling)
    message(FATAL_ERROR "a program with a scrolling label shows no symbol of it")
endif()
