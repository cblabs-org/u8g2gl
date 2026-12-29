/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/e2e/scenarios/hybrid.scenario.ts
 * Purpose: Scenario C (S-1 WO4): a layout + C++ widget, built from nothing
 *          through the designer: the zone list of an invented greenhouse
 *          controller, "Larkspur". New widget… (Layout + C++) makes
 *          `wd_zone_list`; its `<view>` is laid out from the Palette; its
 *          `<data>` rows and its `<column>` static child are declared in the
 *          `<api>` editor; its class, written in the author's own editor,
 *          fills the row slots from the rows in `on_view_ready()`, lays them
 *          out in the instance's columns, and turns the page in
 *          `on_child_event()` each time its header's dwell ends. Placed on
 *          `main` with two columns and a sample set of five zones, checked
 *          with Layout only each way, run on the live canvas until it pages,
 *          and pinned at the end by its committed fixture (the class
 *          included), its final frame and the CLI's validate and generate;
 *          ctest compiles the same fixture's generated output with the class
 *          and runs its editor parity (test/scenarios/hybrid/).
 * Description: A 128×64 SSD1306. Each block ends with a milestone, but one:
 *              once `<data>` and the static child are declared, the class
 *              New widget… wrote lacks their methods, and the editor build
 *              fails naming them until the author's class is written; the
 *              milestone follows that. The C++ is the one thing not made in
 *              the designer, which does not edit C++ (ui_spec §14): it is
 *              written by `editInAuthorsEditor`, Open in editor's stand-in
 *              (S-1 WO4 amendment). The event the class handles is its own
 *              header's SCROLL_CYCLE: an element inside a widget's `<view>`
 *              cannot join a screen's focus ring (design_spec §12), so no
 *              press can reach one, and an element on the screen is not the
 *              widget's child, so its events never reach the class. Every
 *              name and value is invented. The canvas is zoomed to 3×, and
 *              each step tutorial 4 shows is anchored (`tutorialShot`), and
 *              under U8G2GL_TUTORIAL_SHOTS=1 saves its shot, and the vignettes
 *              the tutorial shows, to docs/tutorials/img/hybrid/
 *              (docs/tutorials/README.md). Needs the toolchain (the project's
 *              editor builds) and skips without it. Headless, port 0.
 */

import { expect, test } from '@playwright/test';
import { endState } from '../support/scenario-end';
import { frameIsStale, problems, readFrame, toolchainReady, toPbm } from '../support/scenario-read';
import {
  addData,
  addSampleRows,
  addSampleSet,
  addStaticChild,
  addStaticChildRow,
  BUILD_TIMEOUT,
  chooseDisplay,
  drop,
  editInAuthorsEditor,
  freezeCanvas,
  initProject,
  milestone,
  newWidget,
  openScreen,
  placeWidget,
  playCanvas,
  saveAll,
  select,
  selectNothing,
  setField,
  setLayoutOnly,
  setZoom,
  tutorialShot,
  type Scenario,
} from '../support/scenario-steps';

/** The display the scenario chooses: a 128×64 SSD1306 on hardware I²C. */
const DISPLAY = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';
/** The widget. */
const WIDGET = 'wd_zone_list';
/** Its one instance on `main`, as the designer names it. */
const INSTANCE = 'zone_list_1';
/** The row slots' tops in the widget's view: three rows of a name and a temperature. */
const SLOT_TOPS = [12, 23, 34] as const;
/**
 * The names the designer gives the view's labels, in the order they are
 * dropped: the header, then each slot's name and temperature. The class
 * reaches them by these names (the designer renames no element, ui_spec §7.2).
 */
const VIEW_LABELS = ['label_1', 'label_2', 'label_3', 'label_4', 'label_5', 'label_6', 'label_7'] as const;
/** The `spring` sample set's zones: five, so the list has a second page. */
const SPRING = [
  { name: 'Seedlings', temp: '21.5C' },
  { name: 'Tomatoes', temp: '24.0C' },
  { name: 'Orchids', temp: '19.5C' },
  { name: 'Herbs', temp: '22.0C' },
  { name: 'Ferns', temp: '18.0C' },
] as const;
/** How long the live canvas may take to turn the page: the header's first delay and dwell, with room. */
const PAGE_TURN_TIMEOUT = 20_000;

/** The class's header, as its author writes it. */
const HPP = `// wd_zone_list.hpp: the class of <wd_zone_list>, Larkspur's greenhouse zones.
// Its <view> is a header and three row slots of a name and a temperature. The
// class shows the zones it is given, three at a time, laid out in the
// instance's columns, and turns to the next three each time the header's
// dwell ends.
#ifndef WD_ZONE_LIST_HPP
#define WD_ZONE_LIST_HPP

#include <cstddef>
#include <cstdint>

#include "binding/u8g2gl_rows.h"
#include "../../generated/wd_zone_list_view.hpp"

class wd_zone_list : public wd_zone_list_view {
public:
    /** Rows of the view: three slots. */
    static constexpr size_t kSlots = 3;
    /** Columns of a slot: the name, then the temperature. */
    static constexpr size_t kColumns = 2;

    // --- Its zones (<data name="zones">): begin(), add_zone() per zone, commit() ---
    void begin();
    bool add_zone(const char* name, const char* temp);
    void commit();
    void attach_rows(uint8_t data_index, const u8g2gl_rows& rows) override;

    // --- Its columns (<column>): one call per column, left to right ---
    bool add_column(int32_t width, u8g2gl_align_t align);

    void on_view_ready() override;

    /** Turns the page when the header's dwell ends. */
    bool on_child_event(u8g2gl_obj* source, u8g2gl_trigger_t event) override;

    /** The first zone shown. */
    size_t first_shown() const { return first_; }

private:
    struct column {
        int16_t width;
        u8g2gl_align_t align;
    };

    u8g2gl_label* slot(size_t row, size_t col) const;
    void lay_out();
    void show();

    u8g2gl_rows rows_{};
    size_t staged_ = 0;
    size_t count_ = 0;
    size_t first_ = 0;
    column columns_[kColumns] = {};
    size_t column_count_ = 0;
    bool ready_ = false;
};

#endif  // WD_ZONE_LIST_HPP
`;

/** The class's source, as its author writes it. */
const CPP = `// wd_zone_list.cpp: how <wd_zone_list> lays out and pages its zones.
#include "wd_zone_list.hpp"

/** A zone row's fields, as <data name="zones"> declares them. */
static constexpr uint8_t kName = 0;
static constexpr uint8_t kTemp = 1;

/** One style per alignment, in the enum's order: constants, so they stay in flash. */
static constexpr u8g2gl_style kAligned[] = {
    u8g2gl_style().with_align(U8G2GL_ALIGN_LEFT),
    u8g2gl_style().with_align(U8G2GL_ALIGN_CENTER),
    u8g2gl_style().with_align(U8G2GL_ALIGN_RIGHT),
};

void wd_zone_list::begin() {
    staged_ = 0;
}

bool wd_zone_list::add_zone(const char* name, const char* temp) {
    if (staged_ >= rows_.capacity()) {
        return false;
    }
    rows_.set_string(staged_, kName, name != nullptr ? name : "");
    rows_.set_string(staged_, kTemp, temp != nullptr ? temp : "");
    ++staged_;
    return true;
}

void wd_zone_list::commit() {
    count_ = staged_;
    first_ = 0;
    show();
}

void wd_zone_list::attach_rows(uint8_t data_index, const u8g2gl_rows& rows) {
    if (data_index != 0) {
        return;
    }
    rows_ = rows;
    staged_ = 0;
    count_ = 0;
    first_ = 0;
}

bool wd_zone_list::add_column(int32_t width, u8g2gl_align_t align) {
    if (column_count_ >= kColumns) {
        return false;
    }
    columns_[column_count_++] = {static_cast<int16_t>(width < 0 ? 0 : width), align};
    return true;
}

// Init's last call: every slot is configured, so the columns and the zones
// can be applied.
void wd_zone_list::on_view_ready() {
    ready_ = true;
    lay_out();
    show();
}

// The header's dwell has ended: the next three zones, or the first again.
bool wd_zone_list::on_child_event(u8g2gl_obj* source, u8g2gl_trigger_t event) {
    if (source != label_1 || event != U8G2GL_TRIGGER_SCROLL_CYCLE) {
        return false;
    }
    if (count_ > kSlots) {
        first_ += kSlots;
        if (first_ >= count_) {
            first_ = 0;
        }
        show();
    }
    return true;
}

u8g2gl_label* wd_zone_list::slot(size_t row, size_t col) const {
    u8g2gl_label* const slots[kSlots][kColumns] = {
        {label_2, label_3},
        {label_4, label_5},
        {label_6, label_7},
    };
    return row < kSlots && col < kColumns ? slots[row][col] : nullptr;
}

// Each slot's labels side by side in the instance's columns, from the
// widget's left edge; with no columns, the view's own layout stands.
void wd_zone_list::lay_out() {
    for (size_t row = 0; row < kSlots; ++row) {
        int16_t x = get_x();
        for (size_t col = 0; col < column_count_; ++col) {
            u8g2gl_label* label = slot(row, col);
            if (label == nullptr) {
                continue;
            }
            label->set_x(x);
            label->set_width(columns_[col].width);
            label->apply_style(kAligned[columns_[col].align]);
            x = static_cast<int16_t>(x + columns_[col].width);
        }
    }
}

// The zones from first_ in the slots; a slot past the last zone is hidden.
void wd_zone_list::show() {
    if (!ready_) {
        return;
    }
    for (size_t row = 0; row < kSlots; ++row) {
        const size_t zone = first_ + row;
        const bool shown = zone < count_;
        for (size_t col = 0; col < kColumns; ++col) {
            u8g2gl_label* label = slot(row, col);
            if (label == nullptr) {
                continue;
            }
            label->set_hidden(!shown);
            if (shown) {
                label->set_text(rows_.get_string(zone, col == 0 ? kName : kTemp));
                label->refresh_text();  // the row is rewritten in place
            }
        }
    }
}
`;

let scenario: Scenario | undefined;
test.afterEach(async () => {
  await scenario?.stop();
  scenario = undefined;
});

// placeLabel
// Drops a label at (x, y), places and sizes it exactly, gives it its text,
// and returns its name.
async function placeLabel(page: Scenario['page'], x: number, y: number, width: number, text: string): Promise<string> {
  const name = await drop(page, 'u8g2gl_label', x, y);
  await select(page, name);
  await setField(page, 'x', String(x));
  await setField(page, 'y', String(y));
  await setField(page, 'width', String(width));
  await setField(page, 'height', '10');
  await setField(page, 'text', text);
  return name;
}

// shownFrame
// The canvas's frame once it is not stale and differs (or not) from another,
// in one poll: a toggle redraws a moment after it is pressed.
//   other   — the frame to compare against, as a PBM
//   differs — whether the frame wanted differs from it
//   timeout — how long the change may take
async function shownFrame(page: Scenario['page'], other: string, differs: boolean, timeout: number = BUILD_TIMEOUT): Promise<string> {
  let frame = '';
  await expect
    .poll(
      async () => {
        const stale = await frameIsStale(page);
        frame = toPbm(await readFrame(page));
        return { stale, differs: frame !== other };
      },
      { timeout, message: `the canvas shows a frame that ${differs ? 'differs from' : 'is'} the one before, not stale` },
    )
    .toEqual({ stale: false, differs });
  return frame;
}

test('hybrid: a layout + C++ widget with data rows, a static child and a child-event handler, built from nothing, run and pinned', async ({ page }) => {
  test.skip(!toolchainReady(), 'skipped, no Emscripten 5.0.3 (u8g2gl toolchain status)');
  // Several editor builds, a few minutes each when a runner's cache is cold.
  test.setTimeout(1_800_000);

  // --- 1. From nothing: init, then the display from the canvas ---
  scenario = await initProject(page, 'hybrid');
  await chooseDisplay(page, 'ssd1306 128x64', DISPLAY);
  await openScreen(page, 'main');
  await saveAll(page);
  await milestone(page);
  // Zoomed so the 128×64 panel is legible in tutorial 4's shots (a view
  // choice: it writes nothing).
  await setZoom(page, '3×');
  await tutorialShot(scenario, 'display', { region: 'canvas' });

  // --- 2a. New widget… (Layout + C++): its stubs are written and build as they are ---
  await newWidget(page, WIDGET, 'Layout + C++');
  // New widget… writes its files as it creates them: nothing to save.
  await milestone(page);
  await tutorialShot(scenario, 'new-widget', { region: ['sidebar', 'editor', 'properties'] });

  // --- 2b. Its <view>: a header whose dwell turns the page, and three slots of a name and a temperature ---
  const header = await placeLabel(page, 0, 0, 128, 'Zones');
  await setField(page, 'long_mode', 'scroll_circular');
  await setField(page, 'initial_delay_ms', '500');
  await setField(page, 'static_dwell_ms', '1500');
  const slots: string[] = [];
  for (const top of SLOT_TOPS) {
    slots.push(await placeLabel(page, 0, top, 80, 'zone'));
    slots.push(await placeLabel(page, 88, top, 40, '--'));
  }
  expect([header, ...slots], 'the names the class is written against').toEqual([...VIEW_LABELS]);
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'view', { region: 'canvas' });

  // --- 2c. Its <data> rows and its <column> static child, declared in the <api> editor ---
  await addData(page, {
    name: 'zones',
    capacity: '6',
    fields: [
      { name: 'name', type: 'string', maxLen: '16' },
      { name: 'temp', type: 'string', maxLen: '8' },
    ],
  });
  await addStaticChild(page, 'column', [
    { name: 'width', type: 'int' },
    { name: 'align', type: 'enum', values: 'left,center,right', emit: 'U8G2GL_ALIGN_{VALUE^^}' },
  ]);
  await tutorialShot(scenario, 'api', { region: 'properties' });
  await saveAll(page);
  // The stub class has neither add_zone() nor add_column() yet: the editor
  // build says so, at the generated line, until the author writes them.
  await expect
    .poll(async () => (await problems(page)).some((row) => /add_zone|add_column/.test(row.message)), {
      timeout: BUILD_TIMEOUT,
      message: 'the editor build names the methods the class lacks',
    })
    .toBe(true);

  // --- 2d. The class, written in the author's own editor; the designer rebuilds ---
  await editInAuthorsEditor(scenario, WIDGET, { hpp: HPP, cpp: CPP });
  await milestone(page);
  await tutorialShot(scenario, 'class', { region: ['sidebar', 'editor', 'properties'] });

  // --- 3. The screen: a title, and the widget placed once with two columns ---
  await openScreen(page, 'main');
  await placeLabel(page, 0, 0, 128, 'Larkspur');
  const instance = await placeWidget(page, WIDGET, 'main', 0, 12);
  expect(instance).toBe(INSTANCE);
  await select(page, instance);
  await addStaticChildRow(page, 'column', { width: '84', align: 'left' });
  await addStaticChildRow(page, 'column', { width: '44', align: 'right' });
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'place', { region: ['sidebar', 'editor'] });

  // --- 3b. A sample set of five zones, so the list has a second page ---
  await addSampleSet(page, 'spring', {});
  await addSampleRows(page, 'spring', instance, SPRING);
  await saveAll(page);
  await milestone(page);
  await tutorialShot(scenario, 'sample-rows', { region: 'sidebar' });

  // --- 4. Layout only: the view alone when on, the class's result when off ---
  await openScreen(page, 'main');
  // Nothing selected, so the frame is seen without the instance's handles.
  await selectNothing(page);
  await freezeCanvas(page);
  const withClass = await shownFrame(page, '', true);
  await tutorialShot(scenario, 'with-class', { region: 'canvas' });
  await setLayoutOnly(page, true);
  await milestone(page);
  await tutorialShot(scenario, 'layout-only', { region: 'canvas' });
  const layoutOnly = toPbm(await readFrame(page));
  // The view as designed: the slots' own "zone" and "--", where they were
  // drawn, none of the zones the class shows.
  expect(layoutOnly, 'Layout only draws the view, not the class’s zones').not.toBe(withClass);
  await setLayoutOnly(page, false);
  await milestone(page);
  expect(toPbm(await readFrame(page)), 'off again, the class’s first page').toBe(withClass);

  // --- 5. Run: on the live canvas the header's dwell ends and the class turns the page ---
  await playCanvas(page);
  await shownFrame(page, withClass, true, PAGE_TURN_TIMEOUT);
  // Frozen again, the screen is rebuilt at t = 0: the first page.
  await freezeCanvas(page);
  await shownFrame(page, withClass, false);
  await milestone(page);

  // --- 6. Pinned: the fixture with the class, the final frame, validate and generate ---
  await endState(scenario, 'hybrid', { screens: ['main'] });
  await tutorialShot(scenario, 'generate', { region: 'canvas' });
});
