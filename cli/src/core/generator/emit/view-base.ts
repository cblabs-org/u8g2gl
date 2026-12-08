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
 *              out that way already, a PlatformIO build puts that directory on
 *              the include path (`-I generated`, §16), and the file is named
 *              after its class as every runtime and widget header is ([D-12]).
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
 * Exports:
 * - viewBasePath():       The header's path in the output directory
 * - ViewBaseFile:         One emitted base class header
 * - ATTACH_VIEW_METHOD:   The method generated init hands a hybrid its elements through
 * - emitViewBaseHeaders(): Every hybrid's base class header, and any diagnostic
 */

import { DIAGNOSTIC_CODES, type Diagnostic } from '../../schema/diagnostic.js';
import type { WidgetManifest } from '../../schema/widget-manifest.js';
import { isHybrid, viewBaseClassName, viewMembers, type ManifestRegistry, type ViewMember } from '../../manifest/index.js';
import { classOf } from './screen-model.js';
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
function memberClass(member: ViewMember, manifests: ManifestRegistry): { readonly name: string; readonly include: string } {
  const manifest = manifests.get(member.tag);
  if (manifest === undefined) {
    throw new Error(`<${member.tag}> '${member.name}' has no manifest; viewMembers() lists only known tags.`);
  }
  return classOf(manifest);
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
function headerFor(manifest: WidgetManifest, manifests: ManifestRegistry, stamp: string): string {
  // --- Step 1: The class it extends, and each member's class ---
  const base = viewBaseClassName(manifest.name);
  const extended = manifests.get(manifest.extends ?? '');
  if (extended === undefined) {
    throw new Error(`<${manifest.name}> extends '${manifest.extends ?? ''}', which the registry refuses.`);
  }
  const baseClass = classOf(extended);
  const members = viewMembers(manifest, manifests).map((member) => ({ member, cls: memberClass(member, manifests) }));
  const guard = `${base.toUpperCase()}_HPP`;
  const source = manifest.loc?.file ?? `widgets/${manifest.name}/${manifest.name}.xml`;

  // --- Step 2: The header ---
  const lines: string[] = [stamp.trimEnd(), '', `#ifndef ${guard}`, `#define ${guard}`, ''];
  lines.push(includeBlock([baseClass.include, ...members.map(({ cls }) => cls.include)]), '');
  lines.push(
    section(`<${manifest.name}>'s <view>, as members (design_spec §6.5)`),
    `// The base class of the layout + C++ widget <${manifest.name}>: its class,`,
    `// declared in ${manifest.name}.hpp, derives from this one, and reaches each named`,
    `// element of the <view> in ${source}`,
    '// through the member of the same name, never by a lookup ([D-6]). Rewritten on',
    '// every build: an element added to the <view> is a member at once, and one',
    '// renamed or removed fails the C++ build where the class uses it.',
    `class ${base} : public ${baseClass.name} {`,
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
 * @return One header per hybrid, in declaration order, and a
 *         `U8G2GL_GENERATED_NAME_COLLISION` for each whose base class name is
 *         another element's tag (that hybrid then gets no header).
 */
export function emitViewBaseHeaders(
  manifests: ManifestRegistry,
  stampFor: (source: string) => string,
): { readonly files: readonly ViewBaseFile[]; readonly diagnostics: readonly Diagnostic[] } {
  const files: ViewBaseFile[] = [];
  const diagnostics: Diagnostic[] = [];
  for (const manifest of manifests.declaredComposites) {
    // Only the project's own: a framework element's C++ ships with the runtime.
    if (!isHybrid(manifest) || manifests.get(manifest.name)?.origin !== 'project') continue;
    const base = viewBaseClassName(manifest.name);
    if (manifests.has(base)) {
      diagnostics.push(collision(manifest, base));
      continue;
    }
    const source = manifest.loc?.file ?? `widgets/${manifest.name}/${manifest.name}.xml`;
    files.push({ path: viewBasePath(manifest.name), content: headerFor(manifest, manifests, stampFor(source)) });
  }
  return { files, diagnostics };
}
