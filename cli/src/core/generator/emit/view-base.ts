/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/generator/emit/view-base.ts
 * Purpose: The generated base class of a layout + C++ widget (design_spec
 *          §6.5): `<name>_view.hpp`, which gives the author's class a typed
 *          pointer to each named element of its `<view>`, so the class drives
 *          its designed layout the way a VB6 form drives its controls — as
 *          members, never by name ([D-6]). It is generated, not a stub: it is
 *          rewritten on every build, so adding an element to the `<view>` adds
 *          its member at once, and renaming or removing one the class uses
 *          fails the C++ build at the use rather than silently.
 * Description: One header per hybrid manifest the project declares, in the
 *              registry's declaration order, flat in the output directory
 *              beside `ui.hpp` and the screen units: generated units are laid
 *              out that way already, and the file is named after its class as
 *              every runtime and widget header is ([D-12]). The author's class
 *              includes it by its path from the class's folder
 *              (`../../generated/<name>_view.hpp`), and it includes a project
 *              class by the path from the output directory, so no build needs
 *              `-I` for either (A-1 WO3: the Arduino IDE has none).
 *              The members are `hybrid.ts`'s viewMembers(), the same list
 *              realisation marks `typed_child_pointer` and the screen unit's
 *              `u8g2gl_attach_view()` call passes, in the same order.
 *
 *              The pointers are protected and null until generated init calls
 *              `u8g2gl_attach_view()`, which it does before configuring
 *              anything, so the class's own setters may reach its elements;
 *              `on_view_ready()`, declared on `u8g2gl_obj`, runs after the
 *              whole of init. The attach method carries the reserved `u8g2gl_`
 *              prefix (§13.4), so no element name can collide with it.
 *
 *              Each `<bind prop="x">` the manifest declares (§13.1) is written
 *              here too: a public `bind_x()` that registers a value binding,
 *              and a private observer that calls prop x's setter on the class
 *              with the subject's value. The class declares neither. The
 *              class derives from this base, so it is incomplete here; both
 *              are therefore templates on the class (defaulted to it), and
 *              are instantiated only where generated init calls `bind_x()`,
 *              which includes the class's header. That keeps the whole base
 *              in one header, with no generated `.cpp` and no virtual call.
 *
 * Exports:
 * - viewBasePath():       The header's path in the output directory
 * - ViewBaseFile:         One emitted base class header
 * - ATTACH_VIEW_METHOD:   The method generated init hands a hybrid its elements through
 * - emitViewBaseHeaders(): Every hybrid's base class header, and any diagnostic
 */

import { DIAGNOSTIC_CODES, type Diagnostic } from '../../schema/diagnostic.js';
import type { BindDef, PropDef, WidgetManifest } from '../../schema/widget-manifest.js';
import {
  baseVariantOf,
  isHybrid,
  variantOf,
  variantSourceOf,
  viewBaseClassName,
  viewMembers,
  widestVariantOf,
  type ManifestRegistry,
  type VariantInstance,
  type ViewMember,
} from '../../manifest/index.js';
import { walkRealised, type RealisedScreen } from '../../realise/index.js';
import { classInclude, classOf } from './screen-model.js';
import { includeBlock, section } from './unit.js';

/** The method generated init calls to hand a hybrid its `<view>`'s elements. */
export const ATTACH_VIEW_METHOD = 'u8g2gl_attach_view';

/** @brief The base class header's path in the output directory: `<name>_view.hpp`. */
export function viewBasePath(name: string): string {
  return `${viewBaseClassName(name)}.hpp`;
}

/** One emitted base class header. */
export interface ViewBaseFile {
  readonly path: string;
  readonly content: string;
}

// memberClass
// A member's pointee class and the include that declares it.
//   member    — the element
//   manifests — the registry; viewMembers() listed only tags it knows
//   outputDir — the directory the header is written to, for the include
function memberClass(
  member: ViewMember,
  manifests: ManifestRegistry,
  outputDir: string,
): { readonly name: string; readonly include: string } {
  const manifest = manifests.get(member.tag);
  if (manifest === undefined) {
    throw new Error(`<${member.tag}> '${member.name}' has no manifest; viewMembers() lists only known tags.`);
  }
  const variant = variantOf(manifest, member.written);
  return { name: classOf(manifest, variant).name, include: classInclude(manifest, outputDir, variant) };
}

/** One `<bind prop="x">`, with the prop whose setter its observer calls. */
interface PropBinding {
  readonly bind: BindDef;
  readonly prop: PropDef & { readonly setter: string };
}

// propBindings
// The manifest's `prop=` bindings, in declaration order, each with its prop.
// Pass 1 refuses one whose prop is unknown or has no setter, so a generation
// that reaches here never sees one; it is skipped rather than guessed at.
//   manifest — the hybrid, as declared
function propBindings(manifest: WidgetManifest): readonly PropBinding[] {
  const found: PropBinding[] = [];
  for (const bind of manifest.api.bindings) {
    if (bind.prop === undefined) continue;
    const prop = manifest.api.props.find((candidate) => candidate.name === bind.prop);
    if (prop?.setter !== undefined) found.push({ bind, prop: { ...prop, setter: prop.setter } });
  }
  return found;
}

// observerName
// The private observer a `prop=` binding registers: `u8g2gl_on_<binding>`,
// in the reserved prefix (§13.4), so no element member can take its name.
function observerName(bind: BindDef): string {
  return `u8g2gl_on_${bind.name}`;
}

// bindMethodLines
// One `prop=` binding's public bind method, as the class's other public
// members are indented.
//   cls     — the hybrid's own class, which the template defaults to
//   binding — the binding and its prop
function bindMethodLines(cls: string, { bind, prop }: PropBinding): string[] {
  const subject = `u8g2gl_subject_${bind.type}_base`;
  return [
    '    /**',
    `     * @brief Bind the \`${prop.name}\` prop to ${bind.type === 'int' ? 'an' : 'a'} ${bind.type} subject: ${prop.setter}() is`,
    "     *        called with the subject's value now and on every change.",
    `     * @param subject Must outlive the widget; generated subjects do.`,
    "     * @return false when the binding pool or the subject's observers are full.",
    '     */',
    `    template <typename Self = ${cls}>`,
    `    bool ${bind.name}(${subject}* subject) {`,
    `        return add_value_binding(subject, U8G2GL_SUBJECT_${bind.type.toUpperCase()}, &${observerName(bind)}<Self>);`,
    '    }',
  ];
}

// observerLines
// One `prop=` binding's private observer: the handle back to the widget and
// the subject, then the prop's setter with the value.
//   binding — the binding and its prop
function observerLines({ bind, prop }: PropBinding): string[] {
  const subject = `u8g2gl_subject_${bind.type}_base`;
  return [
    `    template <typename Self>`,
    `    static void ${observerName(bind)}(void* binding) {`,
    '        Self* self = static_cast<Self*>(binding_object(binding));',
    `        auto* subject = static_cast<${subject}*>(binding_subject(binding));`,
    '        if (self == nullptr || subject == nullptr) {',
    '            return;',
    '        }',
    `        self->${prop.setter}(subject->get());`,
    '    }',
  ];
}

// collision
// The diagnostic for a base class whose name another element already takes:
// `<name>_view` would then be two classes, and the build could not say which.
function collision(manifest: WidgetManifest, base: string): Diagnostic {
  return {
    code: DIAGNOSTIC_CODES.GENERATED_NAME_COLLISION,
    severity: 'error',
    file: manifest.loc?.file ?? '',
    line: manifest.loc?.line ?? 1,
    column: manifest.loc?.column ?? 1,
    message:
      `<${manifest.name}> has a <view> and a C++ class, so its generated base class is '${base}', ` +
      `but an element of that name is already declared (§13.4). Rename one of the two.`,
    offendingText: manifest.name,
  };
}

// headerFor
// One hybrid's base class header.
//   manifest  — the hybrid, as declared
//   manifests — the registry, for each member's class and the base's header
//   stamp     — the header stamp, already rendered for the manifest's file
//   outputDir — the directory the header is written to, for its includes
//   instances — every element the screens use, which decide the base's variant
function headerFor(
  manifest: WidgetManifest,
  manifests: ManifestRegistry,
  stamp: string,
  outputDir: string,
  instances: readonly VariantInstance[],
): string {
  // --- Step 1: The class it extends, and each member's class ---
  const base = viewBaseClassName(manifest.name);
  const extended = manifests.get(manifest.extends ?? '');
  if (extended === undefined) {
    throw new Error(`<${manifest.name}> extends '${manifest.extends ?? ''}', which the registry refuses.`);
  }
  // Only a base that is itself the framework element takes a variant: a base
  // that is another widget is that widget's class, and its own header chose.
  const effective = manifests.get(manifest.name);
  const direct = effective !== undefined && variantSourceOf(effective, manifests) === extended;
  const variant = direct ? baseVariantOf(effective, manifests, instances) : undefined;
  const baseClass = { name: classOf(extended, variant).name, include: classInclude(extended, outputDir, variant) };
  // The editor compiles this same header, and there the base must be able to
  // take any value; the firmware's base stays the one its screens need.
  const widest = direct ? widestVariantOf(extended) : undefined;
  const editorBase =
    widest === undefined || widest === variant
      ? undefined
      : { name: classOf(extended, widest).name, include: classInclude(extended, outputDir, widest) };
  const members = viewMembers(manifest, manifests).map((member) => ({ member, cls: memberClass(member, manifests, outputDir) }));
  const bound = propBindings(manifest);
  const guard = `${base.toUpperCase()}_HPP`;
  const source = manifest.loc?.file ?? `widgets/${manifest.name}/${manifest.name}.xml`;

  // --- Step 2: The header ---
  const lines: string[] = [stamp.trimEnd(), '', `#ifndef ${guard}`, `#define ${guard}`, ''];
  const subjectInclude = bound.length > 0 ? ['#include "binding/u8g2gl_subject.h"'] : [];
  lines.push(includeBlock([baseClass.include, ...members.map(({ cls }) => cls.include), ...subjectInclude]), '');
  if (editorBase !== undefined) {
    lines.push('#ifdef U8G2GL_EDITOR', editorBase.include, '#endif', '');
  }
  if (bound.length > 0) {
    lines.push(
      `class ${manifest.name};  // The class its bindings call; it derives from ${base}`,
      '',
    );
  }
  lines.push(
    section(`<${manifest.name}>'s <view>, as members (design_spec §6.5)`),
    `// The base class of the layout + C++ widget <${manifest.name}>: its class,`,
    `// declared in ${manifest.name}.hpp, derives from this one, and reaches each named`,
    `// element of the <view> in ${source}`,
    '// through the member of the same name, never by a lookup ([D-6]). Rewritten on',
    '// every build: an element added to the <view> is a member at once, and one',
    '// renamed or removed fails the C++ build where the class uses it.',
    ...(editorBase === undefined
      ? [`class ${base} : public ${baseClass.name} {`]
      : [
          '#ifdef U8G2GL_EDITOR',
          '// The designer sets any value while it runs, so its base has every setter.',
          `class ${base} : public ${editorBase.name} {`,
          '#else',
          `class ${base} : public ${baseClass.name} {`,
          '#endif',
        ]),
    'public:',
    '    /**',
    "     * @brief Hand the widget its <view>'s elements. Generated init calls this",
    '     *        once, after the objects are constructed and before any is',
    "     *        configured, so the class's own setters may reach them; never",
    '     *        call it yourself.',
    '     */',
  );
  if (members.length === 0) {
    lines.push(`    void ${ATTACH_VIEW_METHOD}() {}`);
  } else {
    lines.push(`    void ${ATTACH_VIEW_METHOD}(`);
    members.forEach(({ member, cls }, index) => {
      lines.push(`        ${cls.name}* ${member.name}${index === members.length - 1 ? ') {' : ','}`);
    });
    for (const { member } of members) lines.push(`        this->${member.name} = ${member.name};`);
    lines.push('    }');
  }
  if (bound.length > 0) {
    lines.push(
      '',
      "    // --- Bindings the manifest declares with prop= (design_spec §13.1) ---",
      '    // Templates on the class, which is incomplete here: each is instantiated',
      '    // where generated init calls it, after the class header is included.',
    );
    for (const binding of bound) lines.push('', ...bindMethodLines(manifest.name, binding));
  }
  lines.push('');
  if (members.length === 0) {
    lines.push('    // The <view> has no named element with a class, so no member.');
  } else {
    lines.push(
      'protected:',
      "    // Null while the widget's constructor runs: never touch them there. Set",
      '    // before any setter is called; on_view_ready() is the first hook at which',
      '    // every element is also configured.',
      ...members.map(({ member, cls }) => `    ${cls.name}* ${member.name} = nullptr;  // <${member.tag} name="${member.name}">${member.loc !== undefined ? `, line ${member.loc.line}` : ''}`),
    );
  }
  if (bound.length > 0) {
    lines.push('', 'private:', "    // Each binding's observer: the prop's setter, called with the subject's value.");
    bound.forEach((binding, index) => lines.push(...(index > 0 ? [''] : []), ...observerLines(binding)));
  }
  lines.push('};', '', `#endif  // ${guard}`, '');
  return lines.join('\n');
}

/**
 * @brief Emits the base class header of every layout + C++ widget the project
 *        declares (design_spec §6.5).
 *
 * @param manifests The registry; its `declaredComposites`, in declaration
 *                  order, are the candidates, so the file order is stable
 *                  (§13.9).
 * @param stampFor  The header stamp for a manifest's file.
 * @param outputDir The project's output directory, which the headers are
 *                  written to: a project class a header names is included
 *                  by its path relative to it (A-1 WO3).
 * @param realised  The project's realised screens: a widget extending an
 *                  element with more than one class has the base its instances
 *                  need (class-variant.ts).
 * @return One header per hybrid, in declaration order, and a
 *         `U8G2GL_GENERATED_NAME_COLLISION` for each whose base class name is
 *         another element's tag (that hybrid then gets no header).
 */
export function emitViewBaseHeaders(
  manifests: ManifestRegistry,
  stampFor: (source: string) => string,
  outputDir: string,
  realised: readonly RealisedScreen[],
): { readonly files: readonly ViewBaseFile[]; readonly diagnostics: readonly Diagnostic[] } {
  const files: ViewBaseFile[] = [];
  const diagnostics: Diagnostic[] = [];
  const instances: VariantInstance[] = [];
  for (const screen of realised) {
    walkRealised(screen.elements, ({ element }) => instances.push({ tag: element.node.tag, written: element.source.attributes }));
  }
  for (const manifest of manifests.declaredComposites) {
    // Only the project's own: a framework element's C++ ships with the runtime.
    if (!isHybrid(manifest) || manifests.get(manifest.name)?.origin !== 'project') continue;
    const base = viewBaseClassName(manifest.name);
    if (manifests.has(base)) {
      diagnostics.push(collision(manifest, base));
      continue;
    }
    const source = manifest.loc?.file ?? `widgets/${manifest.name}/${manifest.name}.xml`;
    files.push({ path: viewBasePath(manifest.name), content: headerFor(manifest, manifests, stampFor(source), outputDir, instances) });
  }
  return { files, diagnostics };
}
