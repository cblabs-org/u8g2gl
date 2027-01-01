/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/manifests/manifest-registry.test.ts
 * Purpose: Pins the manifest registry's contract (PR-04 WO1): one namespace for
 *          every element, `extends` resolved into effective manifests in a fixed
 *          declaration order, and diagnostics for shadowing, unknown `extends`
 *          targets and `extends` cycles ([D-17], [D-18]).
 * Description: Declaration order is asserted exactly, because later work orders
 *              emit setter calls in that order; a silent reorder would change
 *              generated code without an input change (§13.9).
 */

import { describe, expect, it } from 'vitest';
import { buildManifestRegistry } from '../../src/core/manifest/index.js';
import { DIAGNOSTIC_CODES } from '../../src/core/schema/diagnostic.js';
import type { BindDef, PropDef, WidgetManifest } from '../../src/core/schema/widget-manifest.js';
import { frameworkRegistry, registryOf } from '../helpers/manifest-registry.js';

/** A plain widget manifest with the given props (by name) and bindings. */
function widget(
  name: string,
  opts: { extends?: string; props?: readonly PropDef[]; bindings?: readonly BindDef[] } = {},
): WidgetManifest {
  return {
    name,
    ...(opts.extends !== undefined ? { extends: opts.extends } : {}),
    api: { props: opts.props ?? [], bindings: opts.bindings ?? [], elements: [] },
    loc: { file: `widgets/${name}/${name}.xml`, line: 2, column: 1 },
  };
}

function prop(name: string, extra: Partial<PropDef> = {}): PropDef {
  return { name, type: 'int', setter: `set_${name}`, ...extra };
}

function bind(name: string): BindDef {
  return { name, type: 'int', setter: name };
}

describe('buildManifestRegistry', () => {
  describe('lookup', () => {
    it('looks up widgets and composites in one namespace', () => {
      const composite: WidgetManifest = {
        name: 'status_bar',
        api: { props: [], bindings: [], elements: [] },
        view: { children: [] },
      };
      const registry = registryOf([widget('wd_meter'), composite]);

      expect(registry.get('wd_meter')?.name).toBe('wd_meter');
      expect(registry.get('status_bar')?.view).toBeDefined();
      expect(registry.has('status_bar')).toBe(true);
      expect(registry.has('nope')).toBe(false);
      expect(registry.tags).toEqual(['wd_meter', 'status_bar']);
      expect(registry.declaredComposites.map((m) => m.name)).toEqual(['status_bar']);
      expect(registry.declaredWidgets.map((m) => m.name)).toEqual(['wd_meter']);
    });

    it('treats a composite with no extends as a root when no u8g2gl_obj is registered', () => {
      const composite: WidgetManifest = {
        name: 'status_bar',
        api: { props: [prop('title')], bindings: [], elements: [] },
        view: { children: [] },
      };
      const registry = registryOf([composite]);
      expect(registry.get('status_bar')?.chain).toEqual(['status_bar']);
      expect(registry.diagnostics).toEqual([]);
    });
  });

  // --- PR-04 WO2 F2: the implicit `extends` default lives here, not in the parser ---
  describe('implicit extends', () => {
    it('gives a composite with no extends u8g2gl_obj as its parent (§13.12)', () => {
      const composite: WidgetManifest = {
        name: 'status_bar',
        api: { props: [prop('title')], bindings: [], elements: [] },
        view: { children: [] },
      };
      const registry = frameworkRegistry([composite]);
      const effective = registry.get('status_bar')!;
      expect(effective.chain).toEqual(['status_bar', 'u8g2gl_obj']);
      expect(effective.api.props.map((p) => p.name)).toContain('draw_color');
      expect(effective.api.props.at(-1)?.name).toBe('title');
      expect(registry.diagnostics).toEqual([]);
    });

    it('gives a plain widget with no extends no parent, leaving the schema pass to report it', () => {
      const registry = frameworkRegistry([widget('wd_meter', { props: [prop('level')] })]);
      expect(registry.get('wd_meter')?.chain).toEqual(['wd_meter']);
      expect(registry.get('wd_meter')?.api.props.map((p) => p.name)).toEqual(['level']);
      expect(registry.diagnostics).toEqual([]);
    });

    it('reports a project manifest that extends itself as a cycle, not a root', () => {
      const registry = registryOf([widget('wd_a', { extends: 'wd_a' })]);
      expect(registry.diagnostics).toHaveLength(1);
      expect(registry.diagnostics[0]).toMatchObject({
        code: DIAGNOSTIC_CODES.CIRCULAR_REFERENCE,
        message: "Manifest 'extends' cycle: wd_a -> wd_a.",
      });
    });

    it('reports u8g2gl_obj naming itself as a cycle too: the root declares no extends (PR-04 WO3)', () => {
      // WO1/WO2 read u8g2gl_obj's self-extends as "root". With the root
      // recognised by declaring nothing, no self-extends is special.
      const registry = registryOf([widget('u8g2gl_obj', { extends: 'u8g2gl_obj' })]);
      expect(registry.diagnostics.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.CIRCULAR_REFERENCE]);
    });
  });

  describe('extends resolution', () => {
    it('includes an inherited prop and records the chain', () => {
      const registry = registryOf([
        widget('wd_base', { props: [prop('speed')] }),
        widget('wd_child', { extends: 'wd_base', props: [prop('label')] }),
      ]);
      const child = registry.get('wd_child');
      expect(child?.api.props.map((p) => p.name)).toContain('speed');
      expect(child?.chain).toEqual(['wd_child', 'wd_base']);
      expect(child?.declared.api.props.map((p) => p.name)).toEqual(['label']);
      expect(registry.diagnostics).toEqual([]);
    });

    it('lets a child override win while keeping the parent position, then appends additions', () => {
      const registry = registryOf([
        widget('wd_base', { props: [prop('a'), prop('b'), prop('c')] }),
        widget('wd_child', {
          extends: 'wd_base',
          props: [prop('b', { required: true, setter: 'set_b_child' }), prop('d')],
        }),
      ]);
      const props = registry.get('wd_child')!.api.props;

      // Pinned exactly: parent order first, override in place, additions after.
      expect(props.map((p) => p.name)).toEqual(['a', 'b', 'c', 'd']);
      expect(props[1]?.required).toBe(true);
      expect(props[1]?.setter).toBe('set_b_child');
    });

    it('orders a three-level chain from the root down', () => {
      const registry = registryOf([
        widget('wd_child', { extends: 'wd_mid', props: [prop('c'), prop('b', { default: 'child' })] }),
        widget('wd_mid', { extends: 'wd_root', props: [prop('b'), prop('a', { default: 'mid' })] }),
        widget('wd_root', { props: [prop('a')] }),
      ]);
      const props = registry.get('wd_child')!.api.props;
      expect(props.map((p) => p.name)).toEqual(['a', 'b', 'c']);
      expect(props[0]?.default).toBe('mid');
      expect(props[1]?.default).toBe('child');
      expect(registry.get('wd_child')?.chain).toEqual(['wd_child', 'wd_mid', 'wd_root']);
    });

    // PR-04 WO5a: bindings merge by (name, type), not by name. Before WO5a this
    // test had the child's string `bind_x` replace the parent's int `bind_x`;
    // under the new key they are two overloads of one attribute.
    it('merges bindings by name and type: same pair overrides in place, a new type is appended', () => {
      const registry = registryOf([
        widget('wd_base', { bindings: [bind('bind_x'), bind('bind_y')] }),
        widget('wd_child', {
          extends: 'wd_base',
          bindings: [
            { name: 'bind_y', type: 'int', setter: 'bind_y_child' },
            { name: 'bind_x', type: 'string', setter: 'bind_x' },
            bind('bind_z'),
          ],
        }),
      ]);
      const bindings = registry.get('wd_child')!.api.bindings;
      expect(bindings.map((b) => `${b.name}:${b.type}`)).toEqual([
        'bind_x:int',
        'bind_y:int',
        'bind_x:string',
        'bind_z:int',
      ]);
      expect(bindings[1]?.setter).toBe('bind_y_child');
    });

    it('records which manifest declared each prop and binding, an override being the child', () => {
      const registry = registryOf([
        widget('wd_child', {
          extends: 'wd_mid',
          props: [prop('c'), prop('b', { default: 'child' })],
          bindings: [bind('bind_c')],
        }),
        widget('wd_mid', { extends: 'wd_root', props: [prop('b')], bindings: [bind('bind_b')] }),
        widget('wd_root', { props: [prop('a')], bindings: [bind('bind_a')] }),
      ]);
      const child = registry.get('wd_child')!;
      expect(child.api.props.map((p, i) => `${p.name}:${child.propSources[i]}`)).toEqual([
        'a:wd_root',
        'b:wd_child',
        'c:wd_child',
      ]);
      expect(child.api.bindings.map((b, i) => `${b.name}:${child.bindingSources[i]}`)).toEqual([
        'bind_a:wd_root',
        'bind_b:wd_mid',
        'bind_c:wd_child',
      ]);
      expect(registry.get('wd_root')!.propSources).toEqual(['wd_root']);
    });

    it('records the framework base as the source of what a project widget inherits from it', () => {
      const registry = frameworkRegistry([
        widget('wd_list', { extends: 'u8g2gl_obj', props: [prop('font', { type: 'font' }), prop('max_rows')] }),
      ]);
      const list = registry.get('wd_list')!;
      const sourceOf = (name: string): string | undefined => list.propSources[list.api.props.findIndex((p) => p.name === name)];
      expect(sourceOf('x')).toBe('u8g2gl_obj');
      expect(sourceOf('font')).toBe('wd_list');
      expect(sourceOf('max_rows')).toBe('wd_list');
      expect(list.propSources).toHaveLength(list.api.props.length);
      expect(list.bindingSources).toHaveLength(list.api.bindings.length);
      expect(new Set(list.bindingSources)).toEqual(new Set(['u8g2gl_obj']));
    });

    it('diagnoses an unknown extends target, naming it, with a suggestion', () => {
      const registry = registryOf([
        widget('wd_base'),
        widget('wd_child', { extends: 'wd_bse', props: [prop('own')] }),
      ]);
      const diag = registry.diagnostics.find((d) => d.code === DIAGNOSTIC_CODES.UNKNOWN_WIDGET);
      expect(diag).toBeDefined();
      expect(diag?.severity).toBe('error');
      expect(diag?.message).toContain('wd_child');
      expect(diag?.message).toContain("'wd_bse'");
      // The §6.5 remedy (Chief Architect ruling on WO1 F3, PR-04 WO5a).
      expect(diag?.message).toContain(
        "If 'wd_bse' is a C++ class, give it a manifest — an <api> with no new props is enough.",
      );
      expect(diag?.offendingText).toBe('wd_bse');
      expect(diag?.suggestions).toContain('wd_base');
      expect(diag?.file).toBe('widgets/wd_child/wd_child.xml');
      // The element is still usable with its own declarations.
      expect(registry.get('wd_child')?.api.props.map((p) => p.name)).toEqual(['own']);
    });

    it('diagnoses an extends cycle once, naming the chain', () => {
      const registry = registryOf([
        widget('wd_a', { extends: 'wd_b' }),
        widget('wd_b', { extends: 'wd_a' }),
      ]);
      const cycles = registry.diagnostics.filter(
        (d) => d.code === DIAGNOSTIC_CODES.CIRCULAR_REFERENCE,
      );
      expect(cycles).toHaveLength(1);
      expect(cycles[0]?.message).toContain('wd_a -> wd_b -> wd_a');
    });

    it('diagnoses a three-element extends cycle', () => {
      const registry = registryOf([
        widget('wd_a', { extends: 'wd_b' }),
        widget('wd_b', { extends: 'wd_c' }),
        widget('wd_c', { extends: 'wd_a' }),
      ]);
      const cycles = registry.diagnostics.filter(
        (d) => d.code === DIAGNOSTIC_CODES.CIRCULAR_REFERENCE,
      );
      expect(cycles).toHaveLength(1);
      expect(cycles[0]?.message).toContain('wd_a -> wd_b -> wd_c -> wd_a');
    });

    it('is deterministic for the same input', () => {
      const input = [widget('wd_a', { extends: 'wd_b' }), widget('wd_b', { extends: 'wd_a' })];
      expect(registryOf(input).diagnostics).toEqual(registryOf(input).diagnostics);
    });
  });

  // §6.5: a drawing element has no class, so a class cannot extend one ([D-18]).
  describe('extending a drawing element', () => {
    const drawProp = (name: string): PropDef => ({ name, type: 'int', draw: 'u8g2gl_draw_box' });
    const drawing = (name: string, extra: { extends?: string } = {}): WidgetManifest =>
      widget(name, { ...extra, props: [drawProp('x'), drawProp('y')] });
    const codeOf = (registry: ReturnType<typeof registryOf>) =>
      registry.diagnostics.map((d) => d.code);

    it('refuses a class extending a framework drawing element, naming both routes', () => {
      const registry = frameworkRegistry([widget('wd_b', { extends: 'u8g2gl_box' })]);

      const diag = registry.diagnostics.find(
        (d) => d.code === DIAGNOSTIC_CODES.EXTENDS_DRAWING_ELEMENT,
      );
      expect(registry.diagnostics).toHaveLength(1);
      expect(diag?.severity).toBe('error');
      expect(diag?.file).toBe('widgets/wd_b/wd_b.xml');
      expect(diag?.offendingText).toBe('u8g2gl_box');
      expect(diag?.message).toContain("<wd_b> extends drawing element 'u8g2gl_box'");
      expect(diag?.message).toContain('no class');
      expect(diag?.message).toContain('would call methods on a type with no such members. Declare a drawing element of your own');
      expect(diag?.message).toContain('draw=');
      expect(diag?.message).toContain('extends="u8g2gl_obj"');
      // The child still inherits the parent's props, so an instance's own
      // attributes are not also reported unknown.
      expect(registry.get('wd_b')?.api.props.map((p) => p.name)).toContain('width');
    });

    it('refuses a class extending a project drawing element', () => {
      const registry = registryOf([drawing('wd_frame'), widget('wd_b', { extends: 'wd_frame' })]);
      expect(codeOf(registry)).toEqual([DIAGNOSTIC_CODES.EXTENDS_DRAWING_ELEMENT]);
    });

    it('refuses a composite extending a drawing element', () => {
      const composite: WidgetManifest = {
        name: 'wd_panel',
        extends: 'u8g2gl_box',
        api: { props: [], bindings: [], elements: [] },
        view: { children: [] },
        loc: { file: 'widgets/wd_panel/wd_panel.xml', line: 2, column: 1 },
      };
      expect(codeOf(frameworkRegistry([composite]))).toEqual([
        DIAGNOSTIC_CODES.EXTENDS_DRAWING_ELEMENT,
      ]);
    });

    it('accepts extending u8g2gl_obj, a framework class, or declaring a drawing element', () => {
      expect(codeOf(frameworkRegistry([widget('wd_a', { extends: 'u8g2gl_obj' })]))).toEqual([]);
      expect(codeOf(frameworkRegistry([widget('wd_l', { extends: 'u8g2gl_label' })]))).toEqual([]);
      expect(codeOf(frameworkRegistry([drawing('wd_own')]))).toEqual([]);
    });

    it('leaves a drawing element that declares extends to the schema pass', () => {
      const registry = frameworkRegistry([drawing('wd_bad', { extends: 'u8g2gl_box' })]);
      expect(codeOf(registry)).toEqual([]);
    });
  });

  describe('framework manifests', () => {
    it('resolves the bundled framework manifests with no diagnostics', () => {
      // u8g2gl_obj.xml declares no `extends` — it is the root class manifest —
      // and the eight drawing manifests declare none because they have no
      // class (PR-04 WO3). Each resolves to a one-element chain.
      const registry = frameworkRegistry();
      expect(registry.diagnostics).toEqual([]);
      expect(registry.get('u8g2gl_obj')?.chain).toEqual(['u8g2gl_obj']);
    });

    it('gives u8g2gl_label the props it inherits from u8g2gl_obj, with its own overrides in place', () => {
      const registry = frameworkRegistry();
      const label = registry.get('u8g2gl_label')!;
      const obj = registry.get('u8g2gl_obj')!;
      const names = label.api.props.map((p) => p.name);

      expect(label.chain).toEqual(['u8g2gl_label', 'u8g2gl_obj']);
      expect(names).toContain('draw_color');
      // Inherited declarations come first, in u8g2gl_obj's order.
      expect(names.slice(0, obj.api.props.length)).toEqual(obj.api.props.map((p) => p.name));
      // The label's `font` (required) replaces the object's in the object's position.
      const fontIndex = obj.api.props.findIndex((p) => p.name === 'font');
      expect(label.api.props[fontIndex]?.required).toBe(true);
    });

    // PR-04 WO5a: `bind_text_int` is deleted; `bind_text` is declared once per
    // accepted subject type and both survive the (name, type) merge.
    it('declares bind_text once per subject type, only on the elements that draw bound text, and no bind_text_int', () => {
      const registry = frameworkRegistry();
      const withBindTextInt = registry.tags.filter((tag) =>
        registry.get(tag)!.api.bindings.some((b) => b.name === 'bind_text_int'),
      );
      expect(withBindTextInt).toEqual([]);

      // D-1 WO2b: u8g2gl_obj no longer declares it, so nothing else inherits it.
      const withBindText = registry.tags.filter((tag) => registry.get(tag)!.api.bindings.some((b) => b.name === 'bind_text'));
      expect(withBindText.sort()).toEqual(['u8g2gl_button', 'u8g2gl_checkbox', 'u8g2gl_label', 'u8g2gl_radio']);

      for (const tag of withBindText) {
        const bindText = registry.get(tag)!.api.bindings.filter((b) => b.name === 'bind_text');
        expect(bindText.map((b) => b.type), tag).toEqual(['string', 'int']);
        expect(new Set(bindText.map((b) => b.setter)), tag).toEqual(new Set(['bind_text']));
        expect(new Set(bindText.map((b) => b.fmt)), tag).toEqual(new Set(['bind_text_fmt']));
      }
    });

    it('makes a project manifest shadowing a framework tag a hard error naming both sources', () => {
      const copy = widget('u8g2gl_label', { extends: 'u8g2gl_obj', props: [prop('truncate')] });
      const registry = frameworkRegistry([copy]);

      const diag = registry.diagnostics.find(
        (d) => d.code === DIAGNOSTIC_CODES.SHADOWED_FRAMEWORK_MANIFEST,
      );
      expect(diag).toBeDefined();
      expect(diag?.severity).toBe('error');
      expect(diag?.file).toBe('widgets/u8g2gl_label/u8g2gl_label.xml');
      expect(diag?.message).toContain('widgets/u8g2gl_label/u8g2gl_label.xml');
      expect(diag?.message).toContain('u8g2gl/src/widgets/label/u8g2gl_label.xml');
      expect(diag?.message).toContain('delete');

      // The framework manifest wins lookup; the copy is not declared at all.
      expect(registry.get('u8g2gl_label')?.origin).toBe('framework');
      expect(registry.get('u8g2gl_label')?.api.props.map((p) => p.name)).not.toContain('truncate');
      expect(registry.declaredWidgets.filter((m) => m.name === 'u8g2gl_label')).toHaveLength(1);
    });
  });

  it('keeps project-only registration independent of framework manifests', () => {
    const registry = buildManifestRegistry({ framework: [], project: [widget('wd_x')] });
    expect(registry.get('wd_x')?.origin).toBe('project');
  });
});
