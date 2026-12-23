/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/validator/validate-font-widths.ts
 * Purpose: Pass 10b, the fixed-width font warning: a manifest's `font` prop
 *          may say `fixed_width="true"`, because its element lays text out in
 *          columns and steps each glyph by its own width, so a proportional
 *          font misaligns them (a console's grid, W-3 ruling 5). An instance
 *          whose font for that prop is a U8G2 built-in whose name does not
 *          mark it fixed-width is warned. Nothing here names an element: the
 *          manifest says which prop asks ([D-17]).
 * Description: Runs on the expanded tree, so a font a composite passes in is
 *              judged where it lands. An instance's font is the first of: its
 *              attribute, its `style_<prop>` override, or the last named style
 *              it applies that sets the property, as init applies them
 *              (§10). U8G2 marks a fixed-width font in its name's mode letter,
 *              `m` (monospace) or `8` (8x8), as the suffix `_mf`, `_mr`, `_8f`
 *              or `_m_symbols` does; anything else is taken as proportional.
 *              A `<bdf>` font is never warned: its name says nothing of its
 *              widths. A warning, not an error: the author may mean it.
 *
 * Exports:
 * - isFixedWidthBuiltinName(): Whether a U8G2 font's name marks it fixed-width
 * - validateFontWidths():      One warning per instance whose fixed-width font prop names a proportional built-in
 */

import { namedStyles } from '../schema/widget-node.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import { walkExpanded, withInstantiation } from '../resolver/index.js';
import { pipelineOf } from './shared-model.js';
import { styleScope } from './validate-widget-props.js';
import type { ValidateInput } from './validate.js';

/** U8G2's mode letter for a fixed-width font, last in its name: `_mf`, `_8r`, `_m_symbols`. */
const FIXED_WIDTH_NAME = /_[m8](?:[a-z]|_[a-z0-9]+)$/;

/**
 * @brief Whether a U8G2 built-in font's name marks it fixed-width.
 * @param name The font's name, e.g. `u8g2_font_5x7_mf`.
 * @return true for a monospace (`m`) or 8x8 (`8`) mode letter.
 */
export function isFixedWidthBuiltinName(name: string): boolean {
  return FIXED_WIDTH_NAME.test(name);
}

/**
 * @brief Pass 10b: a `fixed_width` font prop given a proportional built-in.
 *
 * @param input The project, globals, screens and manifests.
 * @return One `U8G2GL_PROPORTIONAL_FONT` warning per instance and prop, at
 *         the attribute (or the element when a style supplies the font).
 */
export function validateFontWidths(input: ValidateInput): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const fonts = new Map((input.globals?.fonts ?? []).map((font) => [font.name, font]));

  for (const screen of pipelineOf(input).expansion.screens) {
    const styles = styleScope(input.globals, screen.screen);
    walkExpanded(screen.elements, (element) => {
      const { node } = element;
      for (const prop of input.manifests.get(node.tag)?.api.props ?? []) {
        if (prop.type !== 'font' || prop.fixedWidth !== true) continue;

        // --- Step 1: The font this instance uses for the prop ---
        const text = (attribute: string): string | undefined => {
          const value = node.attributes[attribute];
          return typeof value === 'string' ? value : undefined;
        };
        let name = text(prop.name) ?? text(`style_${prop.name}`);
        if (name === undefined && prop.name === 'font') {
          for (const style of namedStyles(node)) {
            name = styles.get(style)?.font ?? name;
          }
        }
        const font = name !== undefined ? fonts.get(name) : undefined;

        // --- Step 2: Warn for a built-in whose name does not mark it fixed-width ---
        if (font === undefined || font.kind !== 'builtin' || isFixedWidthBuiltinName(font.name)) continue;
        const loc = node.attributeLocs?.[prop.name] ?? node.attributeLocs?.[`style_${prop.name}`] ?? node.loc;
        diagnostics.push(
          withInstantiation(
            {
              code: DIAGNOSTIC_CODES.PROPORTIONAL_FONT,
              severity: 'warning',
              file: loc?.file ?? '',
              line: loc?.line ?? 1,
              column: loc?.column ?? 1,
              message:
                `'${prop.name}' on <${node.tag}>${text('name') !== undefined ? ` '${text('name')}'` : ''} is ` +
                `'${font.name}', which U8G2's name does not mark fixed-width, and <${node.tag}> lays its text out ` +
                `in columns: a proportional font misaligns them. Use a fixed-width font, one whose name ends ` +
                `_m? or _8? (such as u8g2_font_5x7_mf).`,
              offendingText: font.name,
            },
            element.instantiation,
          ),
        );
      }
    });
  }
  return diagnostics;
}
