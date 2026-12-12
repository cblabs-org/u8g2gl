/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/canvas/layout-only.ts
 * Purpose: The canvas's **Layout only** toggle (ui_spec §7.2): a layout + C++
 *          widget is drawn with its class running over its `<view>`, as the
 *          device draws it, and the toggle draws the `<view>` alone, so an
 *          author can see what they designed apart from what the class does
 *          with it at run time.
 * Description: Pure helpers the edit loop and the toolbar share, kept apart
 *              from both so they are unit-tested without a browser. The scene
 *              (`ui_scene.json`) marks each layout + C++ widget's object with
 *              its `view` — the class it extends and its members — and the
 *              screen with `view_ready`; drawing the layout only is the same
 *              scene with each such object built as the class it extends,
 *              neither handed its members nor told its view is ready, and
 *              given none of the class's own setter props or bindings, which
 *              is exactly how a layout widget's container is built. So the toggle
 *              needs nothing from the editor Wasm. The setting is remembered
 *              per browser, as Outlines is; storage that is missing or throws
 *              leaves it off and simply not remembered.
 *
 * Exports:
 * - LAYOUT_ONLY_KEY:    Where this browser remembers the setting
 * - readLayoutOnly():   The remembered setting; off when storage fails
 * - writeLayoutOnly():  Remember the setting, if storage allows
 * - screenHasViews():   Whether a scene's screen holds a layout + C++ widget
 * - layoutOnlyScene():  A scene's text with every such widget built as its base
 */

/** Where this browser remembers the Layout only setting. */
export const LAYOUT_ONLY_KEY = 'u8g2gl.canvas.layout-only';

/** The storage the setting is kept in: the browser's, unless a test passes one. */
type SettingStorage = Pick<Storage, 'getItem' | 'setItem'> | null;

/** The parts of a scene description this reads: screens, and their elements' views. */
interface SceneShape {
  screens?: {
    name?: unknown;
    view_ready?: unknown;
    elements?: {
      class?: unknown;
      properties?: { name?: unknown }[];
      bindings?: { name?: unknown }[];
      view?: { base?: unknown; props?: unknown; bindings?: unknown };
    }[];
  }[];
}

/**
 * @brief Reads the remembered Layout only setting.
 *
 * @param storage Where it is kept; the browser's `localStorage` by default.
 * @return True only when it was stored as on.
 */
export function readLayoutOnly(storage: SettingStorage = browserStorage()): boolean {
  try {
    return storage?.getItem(LAYOUT_ONLY_KEY) === 'on';
  } catch {
    return false;
  }
}

/**
 * @brief Remembers the Layout only setting, when storage allows.
 *
 * @param on      The setting.
 * @param storage Where it is kept; the browser's `localStorage` by default.
 */
export function writeLayoutOnly(on: boolean, storage: SettingStorage = browserStorage()): void {
  try {
    storage?.setItem(LAYOUT_ONLY_KEY, on ? 'on' : 'off');
  } catch {
    // Not kept: see readLayoutOnly.
  }
}

/**
 * @brief Whether a scene's screen holds a layout + C++ widget, which is when
 *        the toolbar offers Layout only.
 *
 * @param scene  The scene description, as an object.
 * @param screen The screen drawn.
 */
export function screenHasViews(scene: unknown, screen: string | undefined): boolean {
  const screens = (scene as SceneShape | undefined)?.screens ?? [];
  return screens.some((s) => s.name === screen && Array.isArray(s.view_ready) && s.view_ready.length > 0);
}

/**
 * @brief A scene with every layout + C++ widget drawn as its layout alone:
 *        built as the class it extends, without its members, its ready hook,
 *        or its own setter props and bindings, which that class lacks.
 *
 * @param text The scene as JSON text.
 * @return The changed text, or `text` itself when no screen holds such a widget.
 */
export function layoutOnlyScene(text: string): string {
  const scene = JSON.parse(text) as SceneShape;
  let changed = false;
  for (const screen of scene.screens ?? []) {
    if (screen.view_ready === undefined) continue;
    delete screen.view_ready;
    for (const element of screen.elements ?? []) {
      if (element.view === undefined) continue;
      const own = Array.isArray(element.view.props) ? (element.view.props as unknown[]) : [];
      const ownBindings = Array.isArray(element.view.bindings) ? (element.view.bindings as unknown[]) : [];
      element.class = element.view.base;
      if (element.properties !== undefined) element.properties = element.properties.filter((property) => !own.includes(property.name));
      if (element.bindings !== undefined) element.bindings = element.bindings.filter((binding) => !ownBindings.includes(binding.name));
      delete element.view;
    }
    changed = true;
  }
  return changed ? JSON.stringify(scene) : text;
}

// browserStorage
// The browser's localStorage, or null where reading it throws or there is none.
function browserStorage(): SettingStorage {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
