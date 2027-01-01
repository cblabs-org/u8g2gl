/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/manifests/manifest-events.test.ts
 * Purpose: Keeps the built-in manifests' `<event>` declarations and the
 *          runtime's events matching, both ways (§6.5, D-1 WO2b). The
 *          declarations only document, so nothing else would notice a class
 *          that starts firing an event its manifest does not name, or a
 *          manifest naming one its class never fires.
 * Description: Reads the runtime from disk, comments blanked (every file's
 *              summary names its symbols in prose):
 *              - `u8g2gl_trigger_t` in u8g2gl_types.h, against ELEMENT_EVENTS,
 *                in order;
 *              - every `offer_child_event(U8G2GL_TRIGGER_…)` in src/*.cpp,
 *                attributed to the class its file implements. The two sites in
 *                u8g2gl_input.cpp offer a variable, and are attributed here by
 *                what they do: a press is offered for whatever object was
 *                pressed (u8g2gl_obj), and value_changed only for a class
 *                overriding on_press_input(), read from the headers.
 *              Each built-in element's own declarations must equal what its
 *              class fires, and VALUE_INPUT_CLASSES must be exactly the
 *              manifests declaring value_changed.
 */

import { basename } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildManifestRegistry, parseFrameworkManifests } from '../../src/core/manifest/index.js';
import { ADJUSTED_CLASSES, ELEMENT_EVENTS, VALUE_INPUT_CLASSES } from '../../src/core/schema/input-model.js';
import { runtimeBase, runtimeCode, runtimeFile, runtimeFiles, runtimeManifestTexts } from '../helpers/runtime-tree.js';

const parsed = parseFrameworkManifests(runtimeManifestTexts());
const registry = buildManifestRegistry({ framework: parsed.manifests, project: [] });

/** `U8G2GL_TRIGGER_SCROLL_CYCLE` → `scroll_cycle`. */
function eventName(enumerator: string): string {
  return enumerator.replace(/^U8G2GL_TRIGGER_/, '').toLowerCase();
}

/** The enumerators of `u8g2gl_trigger_t`, in declaration order. */
function triggerEnum(): string[] {
  const header = runtimeCode(runtimeFile('u8g2gl_types.h') ?? '');
  const body = /enum\s+u8g2gl_trigger_t\b[^{]*\{([\s\S]*?)\};/.exec(header)?.[1] ?? '';
  return [...body.matchAll(/^\s*(U8G2GL_TRIGGER_[A-Z_]+)/gm)].map((m) => m[1] ?? '');
}

/** The elements whose class, or a base of it that is no element, overrides a hook, from their headers. */
function overriding(hook: RegExp): string[] {
  const classes = runtimeFiles('.h')
    .filter((f) => hook.test(runtimeCode(f)))
    .map((f) => basename(f, '.h'));
  const shared = classes.filter((cls) => !registry.has(cls));
  const heirs = registry.tags.filter((tag) => shared.includes(runtimeBase(tag) ?? ''));
  return [...classes.filter((cls) => !shared.includes(cls)), ...heirs].sort();
}

const valueInputClasses = (): string[] => overriding(/\bon_press_input\(\)\s*override\b/);
const adjustedClasses = (): string[] => overriding(/\bon_adjust_input\([^)]*\)\s*override\b/);

/** What each runtime class fires, from the firing sites. */
function firedByClass(): Map<string, Set<string>> {
  const fired = new Map<string, Set<string>>();
  const add = (cls: string, event: string): void => {
    const set = fired.get(cls) ?? new Set<string>();
    set.add(event);
    fired.set(cls, set);
  };
  for (const file of runtimeFiles('.cpp')) {
    const text = runtimeCode(file);
    const cls = basename(file, '.cpp');
    for (const site of text.matchAll(/(?<!::)\boffer_child_event\(([^;{()]*)\)/g)) {
      const literals = [...(site[1] ?? '').matchAll(/U8G2GL_TRIGGER_[A-Z_]+/g)].map((m) => eventName(m[0]));
      if (cls === 'u8g2gl_input') {
        // The dispatcher fires for the pressed object, whatever its class.
        if (literals.includes('value_changed')) {
          for (const valueClass of [...valueInputClasses(), ...adjustedClasses()]) add(valueClass, 'value_changed');
        } else {
          // `target.offer_child_event(trigger)`, trigger PRESS or LONG_PRESS.
          expect(site[1]?.trim()).toBe('trigger');
          add('u8g2gl_obj', 'press');
          add('u8g2gl_obj', 'long_press');
        }
        continue;
      }
      expect(literals.length, `${file}: offer_child_event(${site[1]}) names no event`).toBeGreaterThan(0);
      for (const event of literals) add(cls, event);
    }
  }
  return fired;
}

describe('manifest <event> declarations against the runtime (§6.5)', () => {
  it('ELEMENT_EVENTS is u8g2gl_trigger_t, in order', () => {
    expect(ELEMENT_EVENTS.map((event) => event.enumerator)).toEqual(triggerEnum());
    for (const event of ELEMENT_EVENTS) {
      expect(event.name).toBe(eventName(event.enumerator));
    }
  });

  it('each built-in declares exactly the events its class fires, and every fired event is declared', () => {
    const fired = firedByClass();
    const declared = new Map<string, string[]>();
    for (const tag of registry.tags) {
      const own = (registry.get(tag)?.declared.api.events ?? []).map((event) => event.name).sort();
      declared.set(tag, own);
    }
    // An element's events are those of every class it compiles to.
    for (const tag of registry.tags) {
      for (const { className } of registry.get(tag)?.declared.api.variants ?? []) {
        fired.set(tag, new Set([...(fired.get(tag) ?? []), ...(fired.get(className) ?? [])]));
        fired.delete(className);
      }
    }
    for (const [tag, own] of declared) {
      expect(own, `<${tag}>'s manifest`).toEqual([...(fired.get(tag) ?? [])].sort());
    }
    for (const cls of fired.keys()) {
      expect(declared.has(cls), `${cls} fires events but has no manifest`).toBe(true);
    }
  });

  it('every declared event has help, and every runtime event is declared somewhere', () => {
    const all = new Set<string>();
    for (const tag of registry.tags) {
      for (const event of registry.get(tag)?.declared.api.events ?? []) {
        expect(event.help, `<${tag}> <event name="${event.name}">`).toBeTruthy();
        all.add(event.name);
      }
    }
    expect([...all].sort()).toEqual(ELEMENT_EVENTS.map((event) => event.name).sort());
  });

  it('VALUE_INPUT_CLASSES and ADJUSTED_CLASSES are exactly the manifests declaring value_changed', () => {
    const declaring = registry.tags.filter((tag) =>
      (registry.get(tag)?.declared.api.events ?? []).some((event) => event.name === 'value_changed'),
    );
    expect([...declaring].sort()).toEqual([...VALUE_INPUT_CLASSES, ...ADJUSTED_CLASSES].sort());
    expect(valueInputClasses()).toEqual([...VALUE_INPUT_CLASSES].sort());
    expect(adjustedClasses()).toEqual([...ADJUSTED_CLASSES].sort());
  });

  it('an element inherits its ancestors’ events: a label fires press and scroll_cycle', () => {
    const label = registry.get('u8g2gl_label');
    expect(label?.api.events?.map((event) => event.name)).toEqual([
      'press',
      'long_press',
      'focus_gained',
      'focus_lost',
      'scroll_cycle',
      'overflow_changed',
    ]);
    expect(label?.eventSources).toEqual(['u8g2gl_obj', 'u8g2gl_obj', 'u8g2gl_obj', 'u8g2gl_obj', 'u8g2gl_label', 'u8g2gl_label']);
  });
});
