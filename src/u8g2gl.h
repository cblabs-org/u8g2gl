/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/u8g2gl.h
 *
 * Purpose: The one header hand-written code includes. The runtime is laid out
 *          by area (core, style, binding, timing, input, draw, widgets), one
 *          folder each, as LVGL's is ([D-23]); this header means a sketch never
 *          has to know where in that tree a class lives, so moving a file is
 *          never a break for code that includes only this.
 *
 *          Generated code does not use it. A generated unit names exactly the
 *          headers it needs, so a project's build does not parse every widget
 *          in the framework (§13.7). Including this costs compile time only:
 *          an unused declaration adds no code and no RAM.
 *
 * Description: Includes every public header in dependency order. Leaves out
 *              editor/u8g2gl_editor.h, which only the designer's Wasm build
 *              (U8G2GL_EDITOR) uses, and core/u8g2gl_private.h, which is not
 *              API.
 *
 * Exported Functions:
 * - (none of its own) everything declared by the headers below
 */
#ifndef U8G2GL_H
#define U8G2GL_H

// --- Core: the frame, the base object and the vocabulary every area shares ---
#include "core/u8g2gl_version.h"
#include "core/u8g2gl_config.h"
#include "core/u8g2gl_types.h"
#include "core/u8g2gl_coord.h"
#include "core/u8g2gl_helpers.h"
#include "core/u8g2gl_options.h"
#include "core/u8g2gl_range.h"
#include "core/u8g2gl_obj.h"
#include "core/u8g2gl_tree.h"
#include "core/u8g2gl_state_saver.h"
#include "core/u8g2gl_core.h"

// --- Style, binding, timing and input ---
#include "style/u8g2gl_style.h"
#include "binding/u8g2gl_subject.h"
#include "binding/u8g2gl_rows.h"
#include "binding/u8g2gl_series.h"
#include "timing/u8g2gl_timer.h"
#include "timing/u8g2gl_wall_clock.h"
#include "input/u8g2gl_input.h"

// --- Drawing primitives ([D-18]: free functions, not classes) ---
#include "draw/u8g2gl_draw.h"
#include "draw/u8g2gl_draw_color.h"

// --- Widgets ---
#include "widgets/battery/u8g2gl_battery.h"
#include "widgets/button/u8g2gl_button.h"
#include "widgets/button/u8g2gl_shadow_button.h"
#include "widgets/chart/u8g2gl_chart.h"
#include "widgets/chart/u8g2gl_peak_chart.h"
#include "widgets/checkbox/u8g2gl_checkbox.h"
#include "widgets/clock/u8g2gl_clock.h"
#include "widgets/gauge/u8g2gl_gauge.h"
#include "widgets/glyph/u8g2gl_glyph.h"
#include "widgets/glyph/u8g2gl_turned_glyph.h"
#include "widgets/icon_menu/u8g2gl_icon_menu.h"
#include "widgets/label/u8g2gl_label.h"
#include "widgets/label/u8g2gl_scroll_label.h"
#include "widgets/label/u8g2gl_turned_label.h"
#include "widgets/label/u8g2gl_turned_scroll_label.h"
#include "widgets/label/u8g2gl_wrap_label.h"
#include "widgets/list/u8g2gl_list.h"
#include "widgets/list/u8g2gl_row_list.h"
#include "widgets/log/u8g2gl_log.h"
#include "widgets/page_dots/u8g2gl_page_dots.h"
#include "widgets/progress_bar/u8g2gl_progress_bar.h"
#include "widgets/progress_bar/u8g2gl_range_bar.h"
#include "widgets/radio/u8g2gl_radio.h"
#include "widgets/selector/u8g2gl_selector.h"
#include "widgets/signal/u8g2gl_signal.h"
#include "widgets/spinner/u8g2gl_spinner.h"
#include "widgets/slider/u8g2gl_slider.h"
#include "widgets/spinbox/u8g2gl_spinbox.h"
#include "widgets/switch/u8g2gl_switch.h"
#include "widgets/xbm/u8g2gl_xbm.h"

#endif // U8G2GL_H
