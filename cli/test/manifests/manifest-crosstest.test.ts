/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/manifests/manifest-crosstest.test.ts
 * Purpose: Proves every framework manifest names C++ that exists with the shape
 *          the generator will assume (§6.4, §13.1, §13.8). The generator emits a
 *          call for every `setter=`, `draw=` and `<bind setter=>` it reads, so a
 *          manifest naming a missing method compiles right up until the user's
 *          firmware build fails. PR-03's version checked only that `draw=`
 *          named a declared function; `bind_time` and `bind_value` shipped
 *          declared but unimplemented because nothing checked the rest (PR-04
 *          WO2).
 * Description: Reads src/ (each manifest beside its class) from disk, resolves `extends`
 *              through the real manifest registry (never a second walk), and
 *              reads the runtime's public surface from its headers with
 *              ./cpp-header.ts. Per file: parses cleanly, no [D-18] fossils,
 *              exactly one emission target per prop, draw targets exist. Per
 *              element: every `setter=` is a public method along the effective
 *              `extends` chain, or of the style for a style property; every `<bind setter=>` has an overload taking
 *              the declared subject type; every `<bind type=>` is a subject
 *              type the runtime has; a draw function's parameters after
 *              `U8G2&` match the `draw=` props by name, in count and order.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseWidgetManifestFile } from '../../src/core/parser/parse-widget-manifest.js';
import { buildManifestRegistry, isDrawingElement, parseFrameworkManifests } from '../../src/core/manifest/index.js';
import { stylePropertyOf } from '../../src/core/generator/emit/looks.js';
import { ROOT_CLASS_MANIFEST } from '../../src/core/manifest/manifest-registry.js';
import type { EffectiveManifest } from '../../src/core/manifest/index.js';
import type { PropDef } from '../../src/core/schema/widget-manifest.js';
import { type CppFunction, freeFunctionsOf, publicMethodsOf, subjectTypesOf } from './cpp-header.js';
import { runtimeBase, runtimeFile, runtimeManifestTexts } from '../helpers/runtime-tree.js';

/** Header source for a class or module stem, or undefined if there is none. */
function headerFor(stem: string): string | undefined {
  const path = runtimeFile(`${stem}.h`);
  return path === undefined ? undefined : readFileSync(path, 'utf-8');
}

/** The class a setter takes for a subject type: a series has one of its own (u8g2gl_series.h). */
function subjectClass(type: string): string {
  return type === 'series' ? 'u8g2gl_series_base' : `u8g2gl_subject_${type}_base`;
}

const texts = runtimeManifestTexts();

// The manifests on disk, not the bundle: a manifest edit is checked here before
// `npm run build:manifests` runs, and manifest-bundle.test.ts separately fails
// if the bundle has drifted from these files.
const parsedFramework = parseFrameworkManifests(texts);
const registry = buildManifestRegistry({ framework: parsedFramework.manifests, project: [] });

const drawFunctions = new Map<string, CppFunction>(
  freeFunctionsOf(headerFor('u8g2gl_draw') ?? '').map((fn) => [fn.name, fn]),
);
const subjectTypes = subjectTypesOf(headerFor('u8g2gl_subject') ?? '');

/**
 * Public methods of every class along an element's effective `extends` chain,
 * nearest first, after those of its own variants (a prop only a variant has a
 * setter for is set on that class alone) and with a base class no manifest names. A chain member with no header (a classless drawing element)
 * contributes nothing.
 */
function methodsAlongChain(manifest: EffectiveManifest): CppFunction[] {
  const variants = (manifest.declared.api.variants ?? []).map((variant) => variant.className);
  const base = runtimeBase(manifest.declared.name);
  return [...variants, ...manifest.chain, ...(base === undefined ? [] : [base])].flatMap((cls) => publicMethodsOf(headerFor(cls) ?? '', cls) ?? []);
}

/** The style's own methods: a style property's setter is one of these, as no element has it. */
const styleMethods = new Set((publicMethodsOf(headerFor('u8g2gl_style') ?? '', 'u8g2gl_style') ?? []).map((m) => m.name));

/** The `draw=` props of a prop list that are arguments, in list order: a colour is drawn in, not passed. */
function drawProps(props: readonly PropDef[]): PropDef[] {
  return props.filter((p) => p.draw !== undefined && p.type !== 'color');
}

describe('Widget Manifests', () => {
  // --- Guards against a vacuous suite ---
  // Every loop below generates tests from data. If a path resolves wrong or an
  // extractor stops matching after a header reformat, the loops would generate
  // nothing, or check against empty sets, and the suite would pass while
  // checking nothing. Hardcoded counts would instead need editing whenever a
  // manifest is legitimately added — the drift [D-17] exists to avoid.
  describe('self-checks', () => {
    it('resolves the manifest directory and finds manifests to check', () => {
      expect(texts.length).toBeGreaterThan(0);
    });

    it('resolves every framework manifest with no parse or registry diagnostics', () => {
      expect(parsedFramework.diagnostics).toEqual([]);
      expect(registry.diagnostics).toEqual([]);
      expect(registry.tags.length).toBe(texts.length);
    });

    it('extracts named draw functions from u8g2gl_draw.h, parameters included', () => {
      const box = drawFunctions.get('u8g2gl_draw_box');
      expect(box?.params.map((p) => p.name)).toEqual(['display', 'x', 'y', 'width', 'height', 'filled', 'radius']);
      expect(box?.params[0]?.type).toBe('U8G2&');
    });

    it('extracts public methods only, with parameter types, from a real header', () => {
      const obj = publicMethodsOf(headerFor('u8g2gl_obj') ?? '', 'u8g2gl_obj');
      const names = (obj ?? []).map((m) => m.name);
      const setCoords = obj?.find((m) => m.name === 'set_coords');
      expect(setCoords?.params.map((p) => p.name)).toEqual(['x', 'y', 'w', 'h']);
      expect(names).toContain('bind_text');
      expect(names).not.toContain('add_flag_binding'); // private
      expect(names).not.toContain('add_value_binding'); // protected
    });

    it('honours access specifiers, a class default of private, and inline bodies', () => {
      const header = `
        class wd_probe : public u8g2gl_obj {
            void hidden_by_default();
        public:
            // void commented_out();
            int inline_body(int a) { if (a) { return 1; } return 0; }
            void after_inline(const char* text, int count = 3);
        protected:
            void not_public();
        public:
            void public_again();
        };`;
      const methods = publicMethodsOf(header, 'wd_probe');
      expect(methods?.map((m) => m.name)).toEqual(['inline_body', 'after_inline', 'public_again']);
      expect(methods?.[1]?.params).toEqual([
        { type: 'const char*', name: 'text' },
        { type: 'int', name: 'count' },
      ]);
      expect(publicMethodsOf(header, 'wd_absent')).toBeUndefined();
    });

    it('reads the subject types u8g2gl_subject.h defines (§8.1)', () => {
      expect(subjectTypes).toEqual(['int', 'string', 'bool', 'time']);
    });
  });

  // --- Per file, as declared ---
  for (const { path: file, xml } of texts) {
    describe(file, () => {
      const result = parseWidgetManifestFile(xml, file, { mayDeclareVariants: () => true });

      it('should parse with zero error diagnostics', () => {
        const errors = result.diagnostics.filter((d) => d.severity === 'error');
        expect(errors).toEqual([]);
      });

      it('should produce a valid WidgetManifest', () => {
        expect(result.value).toBeDefined();
        expect(result.value!.name).toBeTruthy();
        expect(result.value!.api).toBeDefined();
      });

      it('declares extends if and only if it is a class-backed element other than the root', () => {
        // PR-04 WO3: `extends` is real C++ inheritance (§6.5). A drawing
        // element has no class ([D-18]) and the root class manifest is the base,
        // so neither declares one; every other class-backed element must.
        const manifest = result.value!;
        const classBacked = manifest.api.props.some((p) => p.setter !== undefined);
        if (classBacked && manifest.name !== ROOT_CLASS_MANIFEST) {
          expect(manifest.extends).toBeTruthy();
        } else {
          expect(manifest.extends).toBeUndefined();
        }
      });

      it('should carry no [D-18] fossil `animated` attribute', () => {
        // [D-18] removed the widget-level `animated` attribute entirely — it is not
        // merely unread by the parser (see parse-widget-manifest.ts), the shipped
        // manifests must not carry it at all. A raw-text check, not a WidgetManifest
        // assertion, because the model no longer has anywhere to put the value.
        expect(xml).not.toMatch(/\sanimated\s*=/);
      });

      it('should have valid PropDefs, each resolving to a setter= or a real draw= target', () => {
        for (const prop of result.value!.api.props) {
          expect(prop.name).toBeTruthy();
          expect(prop.type).toBeTruthy();

          // [D-18]: exactly one of the two emission targets applies per property.
          const hasSetter = Boolean(prop.setter);
          const hasDraw = Boolean(prop.draw);
          expect(hasSetter !== hasDraw).toBe(true);

          if (prop.draw) {
            // A `draw=` target must resolve to a function this header actually
            // declares; a missing one would compile right up until link.
            expect(drawFunctions.has(prop.draw)).toBe(true);
          }
        }
      });

      it('should have valid BindDefs', () => {
        for (const bind of result.value!.api.bindings) {
          expect(bind.name).toBeTruthy();
          expect(bind.type).toBeTruthy();
          expect(bind.setter).toBeTruthy();
        }
      });
    });
  }

  // --- Per element, effective manifest against the C++ ---
  describe('manifest ↔ runtime parity', () => {
    for (const tag of registry.tags) {
      const manifest = registry.get(tag)!;

      describe(tag, () => {
        it('every <prop setter=> is a public method along the extends chain', () => {
          // A class that declares its own setter props must have a header that
          // declares the class — otherwise nothing below could ever find them.
          if (manifest.declared.api.props.some((p) => p.setter !== undefined)) {
            expect(publicMethodsOf(headerFor(tag) ?? '', tag), `class ${tag} in ${tag}.h`).toBeDefined();
          }
          const methods = new Set(methodsAlongChain(manifest).map((m) => m.name));
          const missing = manifest.api.props
            .filter((p) => p.setter !== undefined && !(stylePropertyOf(p) === undefined ? methods : styleMethods).has(p.setter))
            .map((p) => `${p.name} -> ${p.setter}()`);
          expect(missing).toEqual([]);
        });

        // The class choice is only as good as this declaration: a scrolling
        // value it omitted would put a mode on a class that cannot compile it.
        it('every <variant> names a class derived from the element, props with their values, and exactly the props it adds, and the last has them all', () => {
          const own = new Set([...manifest.chain, runtimeBase(tag) ?? tag].flatMap((cls) => publicMethodsOf(headerFor(cls) ?? '', cls) ?? []).map((m) => m.name));
          const conditions = new Map<string, string>();
          for (const variant of manifest.declared.api.variants ?? []) {
            // --- Step 1: Derived from the element, perhaps through another of its classes ---
            const methods = new Set(own);
            for (let cls: string = variant.className; cls !== tag; ) {
              const header = headerFor(cls) ?? '';
              for (const method of publicMethodsOf(header, cls) ?? []) methods.add(method.name);
              const named = new RegExp(`class ${cls}[^{;]*: public (\\w+)`).exec(header)?.[1];
              // A base the editor widens is an alias, whose last meaning is the firmware's.
              const base = [...header.matchAll(new RegExp(`using ${named} = (\\w+);`, 'g'))].at(-1)?.[1] ?? named;
              expect(base, variant.className).toBeDefined();
              cls = base ?? tag;
            }
            // --- Step 2: Each condition, the same wherever it is repeated ---
            for (const condition of variant.conditions) {
              const chooser = manifest.api.props.find((p) => p.name === condition.when);
              expect(chooser?.default).toBeDefined();
              const known = (chooser?.values ?? '').split(',');
              expect(condition.values.filter((value) => !known.includes(value))).toEqual([]);
              expect(condition.values).not.toContain(chooser?.default);
              // A value belongs to one condition, so an instance asks for one thing.
              for (const value of condition.values) {
                const all = condition.values.join();
                expect(conditions.get(`${condition.when}=${value}`) ?? all).toBe(all);
                conditions.set(`${condition.when}=${value}`, all);
              }
              if (condition.values.length === 0) conditions.set(condition.when, '');
            }
            // --- Step 3: Exactly the props whose setters it adds ---
            const added = manifest.api.props
              .filter((p) => p.setter !== undefined && stylePropertyOf(p) === undefined && !own.has(p.setter) && methods.has(p.setter))
              .map((p) => p.name);
            expect([...new Set(variant.conditions.flatMap((condition) => condition.props))].sort()).toEqual(added.sort());
          }
          // --- Step 4: The last answers every prop that asks ---
          // That the editor's is each of the other classes is for the compiler:
          // test_label_fixture_editor.cpp.
          const whens = new Set((manifest.declared.api.variants ?? []).flatMap((variant) => variant.conditions.map(({ when }) => when)));
          const widest = manifest.declared.api.variants?.at(-1);
          expect((widest?.conditions ?? []).map(({ when }) => when).sort()).toEqual([...whens].sort());
        });

        // The generator leaves off trailing settings at the manifest's defaults,
        // so the template's own have to be the same, in the same order.
        it('a <constant> names a struct of its props in order, whose template has their defaults', () => {
          const constant = manifest.declared.api.constant;
          if (constant === undefined) return;
          const header = headerFor(tag) ?? '';
          const members = new RegExp(`struct ${constant.type} \\{([^}]*)\\}`).exec(header)?.[1] ?? '';
          expect([...members.matchAll(/^\s*\w+ (\w+);/gm)].map((match) => match[1])).toEqual(['draw', ...constant.props]);
          const template = new RegExp(`template <([^>]*)>\\s*struct ${constant.type}_of`).exec(header)?.[1] ?? '';
          const defaults = constant.props.map((name) => manifest.api.props.find((prop) => prop.name === name)?.default);
          expect([...template.matchAll(/= (\w+)/g)].map((match) => match[1])).toEqual(defaults);
          const styles = manifest.api.props.find((prop) => prop.name === constant.draw);
          for (const value of styles?.values?.split(',') ?? []) expect(header).toContain(`void ${styles!.emit!.replace('{VALUE}', value)}(U8G2& display`);
        });

        // A drawing element has no class ([D-18]), so its bindings cannot name
        // a C++ method. The predicate is the registry's, so this cross-test and
        // the validator cannot drift apart (PR-04 WO8a).
        if (isDrawingElement(manifest.declared)) {
          // PR-04 WO3: a drawing element's <bind setter=> names the draw= prop
          // whose argument the bound subject supplies at draw time (§13.5,
          // "Bindings without an object"), since there is no method to name.
          it('every <bind setter=> names one of its draw= props, of the bound type', () => {
            const drawn = new Map(drawProps(manifest.api.props).map((p) => [p.name, p]));
            const wrong = manifest.api.bindings
              .filter((b) => drawn.get(b.setter)?.type !== b.type)
              .map((b) => `${b.name} -> ${b.setter}: ${b.type}`);
            expect(wrong).toEqual([]);
          });
        } else it('every <bind setter=> has a public overload taking the declared subject type', () => {
          const methods = methodsAlongChain(manifest);
          const missing = manifest.api.bindings
            .filter((b) => {
              const subjectParam = `${subjectClass(b.type)}*`;
              return !methods.some((m) => m.name === b.setter && m.params[0]?.type === subjectParam);
            })
            .map((b) => `${b.name} -> ${b.setter}(${subjectClass(b.type)}*)`);
          expect(missing).toEqual([]);
        });

        it('every <bind type=> is a subject type', () => {
          const invalid = manifest.api.bindings
            .filter((b) => b.type !== 'series' && !subjectTypes.includes(b.type))
            .map((b) => `${b.name}: ${b.type}`);
          expect(invalid).toEqual([]);
        });

        const ownDraw = drawProps(manifest.declared.api.props);
        if (ownDraw.length > 0) {
          const target = ownDraw[0]!.draw!;

          it('names one draw function, taking U8G2& then the draw= props in declaration order', () => {
            expect(new Set(ownDraw.map((p) => p.draw))).toEqual(new Set([target]));
            const params = drawFunctions.get(target)?.params ?? [];
            expect(params[0]?.type).toBe('U8G2&');
            expect(params.slice(1).map((p) => p.name)).toEqual(ownDraw.map((p) => p.name));
          });

          it('draw= props in effective (inherited) order match the draw function', () => {
            const params = drawFunctions.get(target)?.params ?? [];
            expect(params.slice(1).map((p) => p.name)).toEqual(drawProps(manifest.api.props).map((p) => p.name));
          });
        }
      });
    }
  });
});
