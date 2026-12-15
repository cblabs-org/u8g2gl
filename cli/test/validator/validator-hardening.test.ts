/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: test/validator/validator-hardening.test.ts
 * Purpose: Pins PR-04 WO11b: `validate` never passes a document `generate`
 *          refuses, never refuses one `generate` can build, and no mistake reaches
 *          emission silently. Each gap was found by WO9, WO10, WO10b or WO11, and
 *          two are the Chief Architect's rulings of 2026-09-19 (1c and 6).
 * Description: One describe per WORKORDER line item. Every case that concerns the
 *              journey split runs **both** journeys over one in-memory project —
 *              `checkProject` at the authoring policy, exactly as `validate` runs,
 *              and `generate` itself — so the assertion is that they agree, not
 *              merely that one of them says something. Real XML is parsed, so
 *              every diagnostic carries a real location.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  parseGlobalsFile,
  parseScreenFile,
  parseWidgetManifestFile,
} from '../../src/core/parser/index.js';
import { validate, type ValidateResult } from '../../src/core/validator/index.js';
import { checkProject, generate, type GenerateResult, type ProjectModel } from '../../src/core/generator/index.js';
import { expandScreens, GEOMETRY_BINDINGS, mangleIdentifiers } from '../../src/core/resolver/index.js';
import { POSITION_BINDINGS } from '../../src/core/generator/emit/placement.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../../src/core/schema/diagnostic.js';
import type { WidgetManifest } from '../../src/core/schema/widget-manifest.js';
import { CATALOGUE } from '../../src/data/catalogue.js';
import { frameworkRegistry } from '../helpers/manifest-registry.js';
import { parseFontSymbols } from '../../src/node/font-symbol-builder.js';

const NARROW = 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C';
const SCREEN_FILE = 'screens/screen_home.xml';
const CLI_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The globals every case starts from; `extra` is spliced into `<globals>`. */
const DEFAULT_SUBJECTS =
  '<int name="level" value="0" /><int name="offset" value="3" /><string name="station" max_len="16" />' +
  '<bool name="wifi" value="true" /><time name="clock" value="0" />';

interface ProjectOptions {
  /** Replaces the default `<subjects>` body. */
  readonly subjects?: string;
  /** `<styles>` body. */
  readonly styles?: string;
  /** `<fonts>` body; defaults to one real U8G2 built-in. */
  readonly fonts?: string;
  /** Composite manifests, as XML text keyed by name. */
  readonly composites?: readonly WidgetManifest[];
  /** The screen's own `<styles>` block, if any. */
  readonly screenStyles?: string;
}

/** A composite at widgets/<name>/<name>.xml. */
function composite(name: string, props: string, view: string): WidgetManifest {
  const parsed = parseWidgetManifestFile(
    [`<widget name="${name}">`, `    <api>${props}</api>`, '    <view>', view, '    </view>', '</widget>'].join('\n'),
    `widgets/${name}/${name}.xml`,
  );
  expect(parsed.diagnostics).toEqual([]);
  return parsed.value!;
}

/** A loaded project whose one screen's view holds `body`. */
function model(body: string, options: ProjectOptions = {}): ProjectModel {
  const globals = parseGlobalsFile(
    `<globals>\n    <subjects>${options.subjects ?? DEFAULT_SUBJECTS}</subjects>\n` +
      `    <styles>${options.styles ?? ''}</styles>\n` +
      `    <fonts>${options.fonts ?? '<builtin name="u8g2_font_6x10_mr" />'}</fonts>\n</globals>\n`,
    'globals.xml',
  );
  const screen = parseScreenFile(
    `<screen name="home">\n${options.screenStyles ?? ''}    <view>\n${body}\n    </view>\n</screen>\n`,
    SCREEN_FILE,
  );
  return {
    project: { schema: '0.7', name: 'hardening', version: '1.0.0', targets: [{ name: 'primary', setup: NARROW }] },
    globals: globals.value!,
    screens: [screen.value!],
    manifests: frameworkRegistry(options.composites ?? []),
    catalogue: CATALOGUE,
    loadDiagnostics: [...globals.diagnostics, ...screen.diagnostics],
    hasProjectManifest: true,
  };
}

/** Both journeys over one project: `validate` (authoring policy) and `generate`. */
interface Journeys {
  readonly validated: ValidateResult;
  readonly generated: GenerateResult;
}

function journeys(body: string, options: ProjectOptions = {}): Journeys {
  const project = model(body, options);
  return {
    validated: checkProject(project, 'warning'),
    generated: generate({ ...project, generatorVersion: '9.9.9' }),
  };
}

/** Errors only, as `code@line`, for compact assertions. */
function errorsOf(diagnostics: readonly Diagnostic[]): string[] {
  return diagnostics.filter((d) => d.severity === 'error').map((d) => `${d.code}@${d.line}`);
}

/** Error codes only. */
function errorCodes(diagnostics: readonly Diagnostic[]): string[] {
  return diagnostics.filter((d) => d.severity === 'error').map((d) => d.code);
}

/**
 * The journey split holds: `validate` refuses exactly when `generate` does, and
 * with the same error — so neither passes what the other refuses.
 */
function expectAgreement(result: Journeys): void {
  expect(errorsOf(result.validated.diagnostics)).toEqual(errorsOf(result.generated.diagnostics));
  if (result.validated.errors === 0) {
    expect(result.generated.files.length).toBeGreaterThan(0);
  }
}

/** Every `.ts` file under a directory, as paths relative to the CLI root. */
function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      out.push(...sourceFiles(path));
    } else if (path.endsWith('.ts')) {
      out.push(relative(CLI_ROOT, path));
    }
  }
  return out.sort();
}

// ---------------------------------------------------------------------------
// Two renames (WO9 f7, WO8c f3)
// ---------------------------------------------------------------------------

describe('two renames, codes stable (WO9 f7, WO8c f3)', () => {
  it('the constant is UNRESOLVED_VALUE, and the public code string is unchanged', () => {
    expect(DIAGNOSTIC_CODES.UNRESOLVED_VALUE).toBe('U8G2GL_UNRESOLVED_GEOMETRY');
    expect(Object.keys(DIAGNOSTIC_CODES)).not.toContain('UNRESOLVED_GEOMETRY');
  });

  it("refusalPolicy sets the severity of realisation's refusal; an event is no longer one", () => {
    const project = model(
      '        <u8g2gl_box name="b" x="0" y="0" width="4" height="4"><u8g2gl_box name="inner" x="0" y="0" width="1" height="1" /></u8g2gl_box>\n' +
        '        <u8g2gl_label name="l" x="0" y="10" width="20" height="10" font="u8g2_font_6x10_mr"><event_cb trigger="press" callback="on_press" /></u8g2gl_label>',
    );
    const severities = (policy: 'warning' | 'error'): string[] =>
      validate({ ...project, refusalPolicy: policy })
        .diagnostics.filter(
          (d) =>
            d.code === DIAGNOSTIC_CODES.NOT_YET_SUPPORTED || d.code === DIAGNOSTIC_CODES.DRAWING_ELEMENT_NEEDS_OBJECT,
        )
        .map((d) => `${d.code}:${d.severity}`)
        .sort();
    expect(severities('error')).toEqual(['U8G2GL_DRAWING_ELEMENT_NEEDS_OBJECT:error']);
    expect(severities('warning')).toEqual(['U8G2GL_DRAWING_ELEMENT_NEEDS_OBJECT:warning']);
  });
});

// ---------------------------------------------------------------------------
// One table of geometry bindings (WO10b f2)
// ---------------------------------------------------------------------------

describe('one table of geometry bindings (WO10b f2)', () => {
  it('names [D-20]’s four bindings, and placement’s position table is derived from it', () => {
    expect(GEOMETRY_BINDINGS.map((entry) => `${entry.binding}:${entry.attribute}:${entry.kind}`)).toEqual([
      'bind_x:x:position',
      'bind_y:y:position',
      'bind_width:width:size',
      'bind_height:height:size',
    ]);
    expect(POSITION_BINDINGS).toEqual({ bind_x: 'x', bind_y: 'y' });
  });

  it('no other core source spells the set: no binding-name literal, no `bind_${axis}` template', () => {
    const table = join('src', 'core', 'resolver', 'geometry-bindings.ts');
    const spellings = /'bind_(x|y|width|height)'|`bind_\$\{/;
    const offenders = sourceFiles(join(CLI_ROOT, 'src', 'core')).filter(
      (file) => file !== table && spellings.test(readFileSync(join(CLI_ROOT, file), 'utf8')),
    );
    expect(offenders).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// A missing size (WO10 SR2)
// ---------------------------------------------------------------------------

/** The emitted screen unit, from a successful generate. */
function screenUnit(result: Journeys): string {
  return result.generated.files.find((file) => file.path === 'ui_screen_home.cpp')?.content ?? '';
}

describe('a missing size is an error in validate, as in generate (WO10 SR2)', () => {
  it('a drawing element with no width and no bind_width: both journeys refuse it, alike', () => {
    const result = journeys('        <u8g2gl_box name="bar" x="4" y="20" height="6" />');
    expectAgreement(result);
    expect(errorCodes(result.validated.diagnostics)).toEqual([DIAGNOSTIC_CODES.MISSING_REQUIRED]);
    expect(result.validated.diagnostics[0]?.offendingText).toBe('width');
  });

  it('an object with no width: both refuse it (generate used to throw from the screen model)', () => {
    const result = journeys(
      '        <u8g2gl_label name="l" x="0" y="0" height="10" font="u8g2_font_6x10_mr" text="hi" />',
    );
    expectAgreement(result);
    expect(errorCodes(result.validated.diagnostics)).toEqual([DIAGNOSTIC_CODES.MISSING_REQUIRED]);
  });

  it('a composite instance with no height is a container with no size: refused', () => {
    const card = composite('card', '', '        <u8g2gl_box name="fill" x="0" y="0" width="4" height="4" />');
    const result = journeys('        <card name="c" x="0" y="0" width="20" />', { composites: [card] });
    expectAgreement(result);
    expect(errorCodes(result.validated.diagnostics)).toEqual([DIAGNOSTIC_CODES.MISSING_REQUIRED]);
  });

  it('a bound size, an anchor-derived size and a draw default all supply one (controls)', () => {
    const result = journeys(
      [
        '        <u8g2gl_box name="bound" x="4" y="20" height="6" bind_width="level" />',
        '        <u8g2gl_box name="anchored" x="4" right="4" y="30" height="6" />',
        '        <u8g2gl_hline name="rule" x="0" y="40" width="10" />',
      ].join('\n'),
    );
    expectAgreement(result);
    expect(result.validated.errors).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Bound or styled values satisfy `required` (WO10b f1)
// ---------------------------------------------------------------------------

describe('a binding or a named style satisfies required (WO10b f1)', () => {
  it('bind_x with no literal x: both journeys build it, and the draw call reads the subject', () => {
    const result = journeys('        <u8g2gl_box name="dot" bind_x="offset" y="40" width="2" height="2" />');
    expectAgreement(result);
    expect(result.validated.errors).toBe(0);
    expect(screenUnit(result)).toContain('u8g2gl_draw_box(display, u8g2gl_coord_bound(0, ui_subject_offset.get()), 40, 2, 2, true, 0);');
  });

  it('bind_y on an object with no literal y: built, the axis passed as 0 and set by its binding', () => {
    const result = journeys(
      '        <u8g2gl_label name="l" x="0" bind_y="offset" width="20" height="10" font="u8g2_font_6x10_mr" />',
    );
    expectAgreement(result);
    expect(result.validated.errors).toBe(0);
    expect(screenUnit(result)).toContain('ui_obj_l.set_coords(0, 0, 20, 10);  // y: set by its binding below');
    expect(screenUnit(result)).toContain('ui_obj_l.bind_y(&ui_subject_offset, 0);');
  });

  it("a named style's font satisfies a label's required font — by attribute, by <style> child, or style_font", () => {
    const result = journeys(
      [
        '        <u8g2gl_label name="a" x="0" y="0" width="20" height="10" style="loud" />',
        '        <u8g2gl_label name="b" x="0" y="10" width="20" height="10"><style name="loud" /></u8g2gl_label>',
        '        <u8g2gl_label name="c" x="0" y="20" width="20" height="10" style_font="u8g2_font_6x10_mr" />',
      ].join('\n'),
      { styles: '<style name="loud" font="u8g2_font_6x10_mr" />' },
    );
    expectAgreement(result);
    expect(result.validated.errors).toBe(0);
  });

  it("a screen's own style supplies it too, overriding a global one of the same name", () => {
    const result = journeys('        <u8g2gl_label name="a" x="0" y="0" width="20" height="10" style="loud" />', {
      styles: '<style name="loud" align="center" />',
      screenStyles: '    <styles><style name="loud" font="u8g2_font_6x10_mr" /></styles>\n',
    });
    expectAgreement(result);
    expect(result.validated.errors).toBe(0);
  });

  it('a style that sets no font does not (the control)', () => {
    const result = journeys('        <u8g2gl_label name="a" x="0" y="0" width="20" height="10" style="plain" />', {
      styles: '<style name="plain" align="center" />',
    });
    expect(errorCodes(result.validated.diagnostics)).toEqual([DIAGNOSTIC_CODES.MISSING_REQUIRED]);
  });

  it('a style passed into a composite is judged per instance, once its name is known', () => {
    const tag = composite(
      'tag',
      '<prop name="look" type="style" default="loud" />',
      '        <u8g2gl_label name="text" x="0" y="0" width="20" height="10"><style name="$look" /></u8g2gl_label>',
    );
    const options = {
      composites: [tag],
      styles: '<style name="loud" font="u8g2_font_6x10_mr" /><style name="plain" align="center" />',
    };
    const good = journeys('        <tag name="t" x="0" y="0" width="20" height="10" />', options);
    expectAgreement(good);
    expect(good.validated.errors).toBe(0);
    const bad = journeys('        <tag name="t" x="0" y="0" width="20" height="10" look="plain" />', options);
    expect(errorCodes(bad.validated.diagnostics)).toEqual([DIAGNOSTIC_CODES.MISSING_REQUIRED]);
  });
});

// ---------------------------------------------------------------------------
// Ruling 6 — bounds-check what is drawn (Chief Architect, 2026-09-19; §7.2)
// ---------------------------------------------------------------------------

/** OUT_OF_BOUNDS diagnostics, as `offendingText@line`. */
function outOfBounds(diagnostics: readonly Diagnostic[]): string[] {
  return diagnostics
    .filter((d) => d.code === DIAGNOSTIC_CODES.OUT_OF_BOUNDS)
    .map((d) => `${d.offendingText ?? ''}@${d.line}`);
}

// offPanel
// Each U8G2GL_OFF_PANEL warning as `<pixels past> <edge>@<line>` ([D-20]).
function offPanel(diagnostics: readonly Diagnostic[]): string[] {
  return diagnostics
    .filter((d) => d.code === DIAGNOSTIC_CODES.OFF_PANEL && d.severity === 'warning')
    .map((d) => {
      const [, past, edge] = /runs (\d+)px past the display's (\w+) edge/.exec(d.message) ?? [];
      return `${past} ${edge}@${d.line}`;
    });
}

describe('ruling 6: what is drawn is bounds-checked (§7.2)', () => {
  it('a quarter-circle at a display corner passes, in both journeys, at every corner', () => {
    const result = journeys(
      [
        '        <u8g2gl_circle name="tl" x="0" y="0" radius="10" segments="lower_right" />',
        '        <u8g2gl_circle name="br" x="127" y="63" radius="10" segments="upper_left" />',
        '        <u8g2gl_ellipse name="tr" x="127" y="0" rx="12" ry="6" segments="lower_left" />',
        '        <u8g2gl_ellipse name="bl" x="0" y="63" rx="12" ry="6" segments="upper_right" />',
      ].join('\n'),
    );
    expectAgreement(result);
    expect(result.validated.errors).toBe(0);
  });

  it('the whole circle at the same corner does not: it draws off the left and top edges', () => {
    const result = journeys('        <u8g2gl_circle name="tl" x="0" y="0" radius="10" />');
    expectAgreement(result);
    expect(outOfBounds(result.validated.diagnostics)).toEqual(['10@3', '10@3']);
    expect(result.validated.diagnostics[0]?.message).toContain("draws to x=-10 (x - radius");
  });

  it('a radius larger than the display is refused (closes WO8a finding 1): before the origin an error, past the far edges a warning', () => {
    const result = journeys('        <u8g2gl_circle name="c" x="64" y="32" radius="500" />');
    expectAgreement(result);
    expect(outOfBounds(result.validated.diagnostics)).toEqual(['500@3', '500@3']);
    expect(offPanel(result.validated.diagnostics)).toEqual(['437 right@3', '469 bottom@3']);
  });

  it('an ellipse is bounded per axis by rx and ry', () => {
    const result = journeys('        <u8g2gl_ellipse name="e" x="64" y="32" rx="10" ry="40" />');
    expectAgreement(result);
    expect(outOfBounds(result.validated.diagnostics)).toEqual(['40@3']);
    expect(offPanel(result.validated.diagnostics)).toEqual(['9 bottom@3']);
  });

  it('a pixel is a 1×1 box: one past the far edge is a warning, one before the origin refused, the last pixel neither', () => {
    const inside = journeys('        <u8g2gl_pixel name="p" x="127" y="63" />');
    expectAgreement(inside);
    expect(inside.validated.errors).toBe(0);
    const outside = journeys('        <u8g2gl_pixel name="p" x="128" y="20" />');
    expectAgreement(outside);
    expect(outOfBounds(outside.validated.diagnostics)).toEqual([]);
    expect(offPanel(outside.validated.diagnostics)).toEqual(['1 right@3']);
    const before = journeys('        <u8g2gl_pixel name="p" x="-1" y="20" />');
    expectAgreement(before);
    expect(outOfBounds(before.validated.diagnostics)).toEqual(['-1@3']);
  });

  it('an hline is one pixel high, so its y is bounded too', () => {
    const result = journeys('        <u8g2gl_hline name="h" x="0" y="64" width="10" />');
    expectAgreement(result);
    expect(outOfBounds(result.validated.diagnostics)).toEqual([]);
    expect(offPanel(result.validated.diagnostics)).toEqual(['1 bottom@3']);
  });

  it('a line and a triangle are bounded by the box around their points', () => {
    const result = journeys(
      [
        '        <u8g2gl_line name="l" x1="0" y1="0" x2="127" y2="63" />',
        '        <u8g2gl_triangle name="t" x0="0" y0="0" x1="130" y1="0" x2="2" y2="4" />',
      ].join('\n'),
    );
    expectAgreement(result);
    expect(outOfBounds(result.validated.diagnostics)).toEqual([]);
    expect(offPanel(result.validated.diagnostics)).toEqual(['3 right@4']);
  });

  it('is measured against the containing element, for the target generated', () => {
    const badge = composite('badge', '', '        <u8g2gl_circle name="dot" x="10" y="10" radius="12" />');
    const result = journeys('        <badge name="b" x="0" y="0" width="20" height="20" />', { composites: [badge] });
    expectAgreement(result);
    expect(result.validated.diagnostics.filter((d) => d.code === DIAGNOSTIC_CODES.OUT_OF_BOUNDS)).toHaveLength(4);
    expect(result.validated.diagnostics[0]?.message).toContain("containing element '<badge>' is 20px");
  });

  it('a bound centre is not measured at build time (the control)', () => {
    const result = journeys('        <u8g2gl_circle name="c" bind_x="level" y="32" radius="10" />');
    expectAgreement(result);
    expect(result.validated.errors).toBe(0);
  });

  it('the segment table exists once: no other core source spells a segment name', () => {
    const table = join('src', 'core', 'resolver', 'drawn-extent.ts');
    const offenders = sourceFiles(join(CLI_ROOT, 'src', 'core')).filter(
      (file) => file !== table && /'(upper|lower)_(left|right)'/.test(readFileSync(join(CLI_ROOT, file), 'utf8')),
    );
    expect(offenders).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Q-16 lifted — a container whose position is bound may have children
// ---------------------------------------------------------------------------

describe('Q-16 lifted: a container whose position is bound may have children (§7.2)', () => {
  const panel = composite('panel', '', '        <u8g2gl_box name="fill" x="0" y="0" width="4" height="4" />');

  /** No diagnostic in either journey, and generate writes its files. */
  function expectAccepted(result: Journeys): void {
    expectAgreement(result);
    expect(result.validated.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(result.generated.errors).toBe(0);
    expect(result.generated.files.length).toBeGreaterThan(0);
    const retired = DIAGNOSTIC_CODES.BOUND_POSITION_HAS_CHILDREN;
    expect([...result.validated.diagnostics, ...result.generated.diagnostics].map((d) => d.code)).not.toContain(retired);
  }

  /** The generated home screen unit. */
  function homeUnit(result: Journeys): string {
    const unit = result.generated.files.find((f) => f.path === 'ui_screen_home.cpp');
    expect(unit).toBeDefined();
    return unit!.content;
  }

  it('a composite instance with bind_x is a container with children: both journeys accept it', () => {
    const result = journeys('        <panel name="p" x="0" bind_x="offset" y="0" width="20" height="20" />', {
      composites: [panel],
    });
    expectAccepted(result);
  });

  it('so does an object with bind_y and an element written inside it', () => {
    const result = journeys(
      '        <u8g2gl_label name="l" x="0" bind_y="offset" width="40" height="20" font="u8g2_font_6x10_mr">\n' +
        '            <u8g2gl_box name="b" x="0" y="0" width="2" height="2" />\n' +
        '        </u8g2gl_label>',
    );
    expectAccepted(result);
  });

  it('inside a template, for two instances: accepted', () => {
    const frame = composite(
      'frame',
      '',
      '        <panel name="inner" x="0" bind_x="offset" y="0" width="10" height="10" />',
    );
    const result = journeys(
      [
        '        <frame name="a" x="0" y="0" width="20" height="20" />',
        '        <frame name="b" x="30" y="0" width="20" height="20" />',
      ].join('\n'),
      { composites: [panel, frame] },
    );
    expectAccepted(result);
  });

  it('with no literal beside the binding, the container is built at 0 on that axis and its children placed there', () => {
    const result = journeys(
      '        <u8g2gl_obj name="tray" bind_x="offset" y="10" width="40" height="20">\n' +
        '            <u8g2gl_label name="tag" x="3" y="2" width="12" height="10" font="u8g2_font_6x10_mr" text="T" />\n' +
        '            <u8g2gl_box name="mark" x="5" y="14" width="2" height="2" />\n' +
        '        </u8g2gl_obj>',
    );
    expectAccepted(result);
    const unit = homeUnit(result);
    expect(unit).toContain('    ui_obj_tray.set_coords(0, 10, 40, 20);  // x: set by its binding below');
    expect(unit).toContain('    ui_obj_tag.set_coords(3, 12, 12, 10);');
    expect(unit).toContain('u8g2gl_draw_box(display, u8g2gl_coord_bound(ui_obj_tray.get_x(), 5), u8g2gl_coord_bound(ui_obj_tray.get_y(), 14), 2, 2');
    // The binding registers after every child is placed, so its move carries them (§7.1, §13.7).
    expect(unit.indexOf('ui_obj_tray.bind_x(&ui_subject_offset, 0);')).toBeGreaterThan(unit.indexOf('ui_obj_tag.set_coords('));
  });

  it('anchored and centred children of a bound position resolve against its fixed size', () => {
    const result = journeys(
      '        <u8g2gl_obj name="tray" bind_x="offset" y="10" width="40" height="20">\n' +
        '            <u8g2gl_box name="corner" right="2" bottom="2" width="3" height="3" />\n' +
        '            <u8g2gl_box name="mid" hcenter="true" vcenter="true" width="6" height="2" />\n' +
        '        </u8g2gl_obj>',
    );
    expectAccepted(result);
    const unit = homeUnit(result);
    expect(unit).toContain('u8g2gl_coord_bound(ui_obj_tray.get_x(), 35), u8g2gl_coord_bound(ui_obj_tray.get_y(), 15), 3, 3');
    expect(unit).toContain('u8g2gl_coord_bound(ui_obj_tray.get_x(), 17), u8g2gl_coord_bound(ui_obj_tray.get_y(), 9), 6, 2');
  });

  it('a bound size keeps the anchored-child rule, beside a bound position too', () => {
    const result = journeys(
      [
        '        <u8g2gl_obj name="sized" bind_x="offset" y="0" bind_width="level" height="20">',
        '            <u8g2gl_box name="edge" right="0" y="0" width="2" height="2" />',
        '        </u8g2gl_obj>',
      ].join('\n'),
    );
    expectAgreement(result);
    const found = result.validated.diagnostics.filter((d) => d.severity === 'error');
    const anchored = found.filter((d) => d.code === DIAGNOSTIC_CODES.BOUND_GEOMETRY_ANCHORED_CHILD);
    expect(anchored.map((d) => d.offendingText)).toEqual(['right']);
    expect(anchored[0]?.message).toContain("'bind_width'");
  });

  it('a bound size with unanchored children and a childless bound position are fine (controls)', () => {
    const result = journeys(
      [
        '        <panel name="sized" x="0" y="0" bind_width="level" height="20" />',
        '        <u8g2gl_box name="alone" bind_x="offset" y="30" width="2" height="2" />',
      ].join('\n'),
      { composites: [panel] },
    );
    expectAccepted(result);
  });
});

// ---------------------------------------------------------------------------
// Flag directives (WO10 f9)
// ---------------------------------------------------------------------------

/** A label carrying one directive. */
function flagged(directive: string): string {
  return `        <u8g2gl_label name="l" x="0" y="0" width="40" height="10" font="u8g2_font_6x10_mr">${directive}</u8g2gl_label>`;
}

describe('flag directives are validated as emission refuses them (WO10 f9)', () => {
  it('a directive with no ref_value: MISSING_REQUIRED in both journeys', () => {
    const result = journeys(flagged('<bind_flag_if_eq subject="level" flag="hidden" />'));
    expectAgreement(result);
    expect(result.validated.diagnostics.map((d) => `${d.code}:${d.offendingText ?? ''}`)).toEqual([
      `${DIAGNOSTIC_CODES.MISSING_REQUIRED}:ref_value`,
    ]);
  });

  it.each([
    ['gt', 'wifi', 'bool'],
    ['lt', 'station', 'string'],
    ['gt', 'clock', 'time'],
    ['eq', 'station', 'string'],
  ])('bind_flag_if_%s on a %s subject (%s) has no runtime overload: TYPE_MISMATCH', (op, subject, type) => {
    const result = journeys(flagged(`<bind_flag_if_${op} subject="${subject}" ref_value="1" flag="hidden" />`));
    expectAgreement(result);
    expect(errorCodes(result.validated.diagnostics)).toEqual([DIAGNOSTIC_CODES.TYPE_MISMATCH]);
    expect(result.validated.diagnostics[0]?.message).toContain(`(${type})`);
  });

  it('an unknown bind_flag_if_* suffix: UNKNOWN_ATTRIBUTE, with the closest variant suggested', () => {
    const result = journeys(flagged('<bind_flag_if_ge subject="level" ref_value="1" flag="hidden" />'));
    expectAgreement(result);
    const found = result.validated.diagnostics.filter((d) => d.severity === 'error');
    expect(found.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE]);
    expect(found[0]?.suggestions).toContain('bind_flag_if_gt');
  });

  it('the same rules hold on a drawing element, whose directive is a draw-time guard', () => {
    const result = journeys(
      '        <u8g2gl_box name="b" x="0" y="0" width="4" height="4"><bind_flag_if_lt subject="wifi" ref_value="1" flag="hidden" /></u8g2gl_box>',
    );
    expectAgreement(result);
    expect(errorCodes(result.validated.diagnostics)).toEqual([DIAGNOSTIC_CODES.TYPE_MISMATCH]);
  });

  it('every comparison the runtime has, on the subject types it has it for, builds (controls)', () => {
    const result = journeys(
      flagged(
        [
          '<bind_flag_if_eq subject="wifi" ref_value="true" flag="hidden" />',
          '<bind_flag_if_not_eq subject="level" ref_value="2" flag="hidden" />',
          '<bind_flag_if_gt subject="level" ref_value="3" flag="disabled" />',
          '<bind_flag_if_lt subject="level" ref_value="-1" flag="hidden" />',
        ].join(''),
      ),
    );
    expectAgreement(result);
    expect(result.validated.errors).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// bind_text_fmt on a string subject (WO10 f10)
// ---------------------------------------------------------------------------

describe('bind_text_fmt on a string subject is refused, naming its type (WO10 f10)', () => {
  it('even %s, which the conversion check alone accepts — the emitted call would not compile', () => {
    const result = journeys(
      '        <u8g2gl_label name="l" x="0" y="0" width="40" height="10" font="u8g2_font_6x10_mr" bind_text="station" bind_text_fmt="%s" />',
    );
    expectAgreement(result);
    const found = result.validated.diagnostics.filter((d) => d.severity === 'error');
    expect(found.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.FORMAT_MISMATCH]);
    expect(found[0]?.message).toContain("which has type 'string'");
  });

  it('a format on an int subject still builds (the control)', () => {
    const result = journeys(
      '        <u8g2gl_label name="l" x="0" y="0" width="40" height="10" font="u8g2_font_6x10_mr" bind_text="level" bind_text_fmt="%d C" />',
    );
    expectAgreement(result);
    expect(result.validated.errors).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// style_* overrides (WO10 f8)
// ---------------------------------------------------------------------------

describe('each style_* override is validated against the property it overrides (WO10 f8)', () => {
  const label = (attributes: string): string =>
    `        <u8g2gl_label name="l" x="0" y="0" width="40" height="10" font="u8g2_font_6x10_mr" ${attributes} />`;

  it.each([
    ['style_invert="maybe"', 'maybe'],
    ['style_align="middle"', 'middle'],
    ['style_font_mode="opaque"', 'opaque'],
    ['style_draw_color="2"', '2'],
    ['style_padding="#pad"', '#pad'],
  ])('%s is refused in both journeys, with the code emission used', (attribute, value) => {
    const result = journeys(label(attribute));
    expectAgreement(result);
    const found = result.validated.diagnostics.filter((d) => d.severity === 'error');
    expect(found.map((d) => `${d.code}:${d.offendingText ?? ''}`)).toEqual([`${DIAGNOSTIC_CODES.TYPE_MISMATCH}:${value}`]);
  });

  it('suggests the members of an enum it overrides', () => {
    const result = journeys(label('style_align="rigth"'));
    expect(result.validated.diagnostics[0]?.suggestions).toContain('right');
  });

  it('an override of a property the element does not set: UNKNOWN_ATTRIBUTE', () => {
    const result = journeys(label('style_sparkle="true"'));
    expectAgreement(result);
    expect(errorCodes(result.validated.diagnostics)).toEqual([DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE]);
  });

  it('a drawing element has no object to style: an override or a named style is refused', () => {
    const result = journeys(
      [
        '        <u8g2gl_box name="b" x="0" y="0" width="4" height="4" style_radius="2" />',
        '        <u8g2gl_hline name="r" x="0" y="10" width="10" style="note" />',
      ].join('\n'),
      { styles: '<style name="note" align="right" />' },
    );
    expectAgreement(result);
    expect(errorsOf(result.validated.diagnostics)).toEqual([
      `${DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE}@3`,
      `${DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE}@4`,
    ]);
  });

  it('a value passed into a composite is checked where the template uses it, naming the instance', () => {
    const chip = composite(
      'chip',
      '<prop name="side" type="string" default="left" />',
      '        <u8g2gl_label name="text" x="0" y="0" width="20" height="10" font="u8g2_font_6x10_mr" style_align="$side" />',
    );
    const result = journeys('        <chip name="c" x="0" y="0" width="20" height="10" side="middle" />', {
      composites: [chip],
    });
    expectAgreement(result);
    const found = result.validated.diagnostics.filter((d) => d.severity === 'error');
    expect(found.map((d) => d.code)).toEqual([DIAGNOSTIC_CODES.TYPE_MISMATCH]);
    expect(found[0]?.message).toContain("instance 'c'");
  });

  it('every §10 property overridden with a value of its type builds (the control)', () => {
    const result = journeys(
      label(
        'style_align="right" style_invert="true" style_padding="2" style_draw_color="xor" style_border="false" ' +
          'style_radius="1" style_font_mode="transparent" style_font="u8g2_font_6x10_mr"',
      ),
    );
    expectAgreement(result);
    expect(result.validated.errors).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// <builtin> font names (WO9 f5)
// ---------------------------------------------------------------------------

const U8G2_CSRC = resolve(CLI_ROOT, '..', 'extern', 'u8g2', 'csrc');

describe('a <builtin> font must be one U8G2 bundles (WO9 f5)', () => {
  const label = '        <u8g2gl_label name="l" x="0" y="0" width="40" height="10" font="u8g2_font_6x10_mrr" />';

  it('a misspelt name is UNKNOWN_FONT in both journeys, with the real name suggested', () => {
    const result = journeys(label, { fonts: '<builtin name="u8g2_font_6x10_mrr" />' });
    expectAgreement(result);
    const found = result.validated.diagnostics.filter((d) => d.severity === 'error');
    expect(found.map((d) => `${d.code}:${d.file}:${d.offendingText ?? ''}`)).toEqual([
      `${DIAGNOSTIC_CODES.UNKNOWN_FONT}:globals.xml:u8g2_font_6x10_mrr`,
    ]);
    expect(found[0]?.suggestions).toContain('u8g2_font_6x10_mr');
    expect(found[0]?.message).toContain('U8G2 2.36.18');
  });

  it('a name U8G2 declares with either section macro is accepted (controls)', () => {
    const result = journeys(
      '        <u8g2gl_label name="l" x="0" y="0" width="40" height="10" font="u8g2_font_amstrad_cpc_extended_8f" />',
      { fonts: '<builtin name="u8g2_font_amstrad_cpc_extended_8f" /><builtin name="u8g2_font_6x10_mr" />' },
    );
    expectAgreement(result);
    expect(result.validated.errors).toBe(0);
  });

  it.runIf(existsSync(U8G2_CSRC))('the committed list is exactly what the pinned U8G2 source declares and defines', () => {
    const committed = JSON.parse(readFileSync(join(CLI_ROOT, 'src', 'data', 'u8g2-fonts.json'), 'utf8')) as string[];
    expect(committed).toEqual(parseFontSymbols(U8G2_CSRC));
    expect(committed.length).toBe(2039);
  });
});

// ---------------------------------------------------------------------------
// A <builtin> name may carry capitals; a <bdf> name may not (PR-04 WO14)
// ---------------------------------------------------------------------------

describe("a <builtin> font's name is exempt from §13.4, and only a <builtin>'s (PR-04 WO14)", () => {
  /** One of the 522 fonts U8G2 bundles whose name carries capitals. */
  const CAPITALISED = 'u8g2_font_helvR08_tr';

  const label = (font: string) =>
    `        <u8g2gl_label name="l" x="0" y="0" width="40" height="10" font="${font}" text="Hi" />`;

  /** The emitted text of one generated file. */
  const emitted = (result: Journeys, path: string): string =>
    result.generated.files.find((file) => file.path === path)?.content ?? '';

  it('accepts a capitalised U8G2 font in both journeys', () => {
    // The owner's ruling of 2026-09-28: a font name is input, not an identifier
    // the author chose, so all 2039 U8G2 fonts must be reachable.
    const result = journeys(label(CAPITALISED), { fonts: `<builtin name="${CAPITALISED}" />` });
    expectAgreement(result);
    expect(result.validated.errors).toBe(0);
    expect(result.generated.errors).toBe(0);
  });

  it('spells the alias identically in its declaration, its definition and its use', () => {
    // The end-to-end proof is the C++ suite compiling the fixture; this pins the
    // three spellings agreeing, which is what makes that compile possible.
    const result = journeys(label(CAPITALISED), { fonts: `<builtin name="${CAPITALISED}" />` });
    const alias = `ui_font_${CAPITALISED}`;
    expect(emitted(result, 'ui.hpp')).toContain(`extern const uint8_t* const ${alias};`);
    expect(emitted(result, 'ui_fonts.cpp')).toContain(`const uint8_t* const ${alias} = ${CAPITALISED};`);
    expect(emitted(result, 'ui_screen_home.cpp')).toContain(`.set_font(${alias});`);
  });

  it('still refuses a <builtin> U8G2 does not bundle, capitals and all, with suggestions', () => {
    // The exemption is from §13.4's shape rule only. Pass 2's catalogue check is
    // what a <builtin> name is held to, and it is the narrower of the two.
    const result = journeys(label('u8g2_font_helvR08_xx'), { fonts: '<builtin name="u8g2_font_helvR08_xx" />' });
    expectAgreement(result);
    const errors = result.validated.diagnostics.filter((d) => d.severity === 'error');
    expect(errors.map((d) => `${d.code}:${d.offendingText ?? ''}`)).toEqual([
      `${DIAGNOSTIC_CODES.UNKNOWN_FONT}:u8g2_font_helvR08_xx`,
    ]);
    expect(errors[0]?.suggestions).toContain(CAPITALISED);
  });

  it("refuses the same capitals in a <bdf> name, because that name is the author's (§13.4)", () => {
    // The pin that stops the exemption being read as a general relaxation: the
    // identical string is legal as a <builtin> and illegal as a <bdf>.
    const result = journeys(label('helvR08'), { fonts: '<bdf name="helvR08" src="fonts/helvR08.bdf" />' });
    const invalid = result.validated.diagnostics.filter((d) => d.code === DIAGNOSTIC_CODES.INVALID_NAME);
    expect(invalid.map((d) => d.offendingText)).toEqual(['helvR08']);
    expect(invalid[0]?.message).toContain('Names must match [a-z][a-z0-9_]*');
    expect(invalid[0]?.message).toContain("for font");
  });

  it('holds §13.4 for every other kind of name (controls)', () => {
    // Subjects, styles, images, screens and elements are unchanged: the
    // divergence is confined to a <builtin> font's name.
    const result = journeys('        <u8g2gl_box name="Box" x="0" y="0" width="4" height="4" />', {
      subjects: '<int name="Level" value="0" />',
      styles: '<style name="Loud" align="center" />',
    });
    const invalid = result.validated.diagnostics.filter((d) => d.code === DIAGNOSTIC_CODES.INVALID_NAME);
    expect(invalid.map((d) => d.offendingText).sort()).toEqual(['Box', 'Level', 'Loud']);
  });
});

// ---------------------------------------------------------------------------
// Subject values (WO9 f6) and truncate
// ---------------------------------------------------------------------------

describe("a subject's initial value is checked against its type and max_len (WO9 f6)", () => {
  const body = '        <u8g2gl_box name="b" x="0" y="0" width="4" height="4" />';

  it.each([
    ['<int name="n" value="lots" />', DIAGNOSTIC_CODES.TYPE_MISMATCH],
    ['<int name="n" value="3000000000" />', DIAGNOSTIC_CODES.TYPE_MISMATCH],
    ['<bool name="n" value="yes" />', DIAGNOSTIC_CODES.TYPE_MISMATCH],
    ['<time name="n" value="-1" />', DIAGNOSTIC_CODES.TYPE_MISMATCH],
    ['<time name="n" value="5000000000" />', DIAGNOSTIC_CODES.TYPE_MISMATCH],
    ['<string name="n" value="Euston Square" max_len="6" />', DIAGNOSTIC_CODES.STRING_TOO_LONG],
  ])('%s is refused in both journeys', (subject, code) => {
    const result = journeys(body, { subjects: subject });
    expectAgreement(result);
    const found = result.validated.diagnostics.filter((d) => d.severity === 'error');
    expect(found.map((d) => `${d.code}:${d.file}`)).toEqual([`${code}:globals.xml`]);
  });

  it('a string is measured in the UTF-8 bytes its buffer holds', () => {
    const result = journeys(body, { subjects: '<string name="unit" value="°C" max_len="2" />' });
    expectAgreement(result);
    expect(result.validated.diagnostics[0]?.message).toContain('3 bytes (2 characters, UTF-8)');
  });

  it('values of their types, and a string that exactly fits, build (controls)', () => {
    const result = journeys(body, {
      subjects:
        '<int name="a" value="-2147483648" /><bool name="b" value="false" /><time name="c" value="4294967295" />' +
        '<string name="d" value="Euston" max_len="6" /><string name="e" value="no limit declared" />',
    });
    expectAgreement(result);
    expect(result.validated.errors).toBe(0);
  });
});

describe('truncate is gone from the style model ([D-19], §10)', () => {
  it('a parsed <style> carries no truncate member', () => {
    const parsed = parseGlobalsFile(
      '<globals><styles><style name="s" align="left" truncate="true" /></styles></globals>',
      'globals.xml',
    );
    const style = parsed.value?.styles[0];
    expect(style?.name).toBe('s');
    expect(style !== undefined && 'truncate' in style).toBe(false);
  });

  it("the [D-19] migration message that tells an author why is kept", () => {
    const text = readFileSync(join(CLI_ROOT, 'src', 'core', 'validator', 'validate-schema.ts'), 'utf8');
    expect(text).toContain(`'truncate' is removed: use long_mode=\\"clip\\" ([D-19])`);
  });
});

// ---------------------------------------------------------------------------
// Screen-descriptor collision, ui_editor_registry, the ui_obj_ family (WO10 f5, WO11 f6)
// ---------------------------------------------------------------------------

/** A project with several screens, each holding one box. */
function screensModel(names: readonly string[]): ProjectModel {
  const base = model('        <u8g2gl_box name="b" x="0" y="0" width="4" height="4" />');
  const screens = names.map(
    (name) =>
      parseScreenFile(
        `<screen name="${name}">\n    <view>\n        <u8g2gl_box name="b" x="0" y="0" width="4" height="4" />\n    </view>\n</screen>\n`,
        `screens/screen_${name}.xml`,
      ).value!,
  );
  return { ...base, screens };
}

describe('the collision table is total (WO10 f5, WO11 f6)', () => {
  it.each([
    [['a', 'a_objs'], 'ui_screen_a_objs'],
    [['a', 'a_init'], 'ui_screen_a_init'],
  ])('screens %j: a descriptor colliding with a screen table or function is NAME_COLLISION in both journeys', (names, identifier) => {
    const project = screensModel(names);
    const result = {
      validated: checkProject(project, 'warning'),
      generated: generate({ ...project, generatorVersion: '9.9.9' }),
    };
    expectAgreement(result);
    const found = result.validated.diagnostics.filter((d) => d.code === DIAGNOSTIC_CODES.NAME_COLLISION);
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain(`'${identifier}'`);
  });

  it('holds every screen descriptor and the editor registry function', () => {
    const project = screensModel(['home', 'gauges']);
    const expansion = expandScreens({ globals: project.globals, screens: project.screens, manifests: project.manifests });
    const table = mangleIdentifiers({ globals: project.globals, screens: expansion.screens });
    const kinds = table.global.map((entry) => `${entry.identifier}:${entry.source.kind}`);
    expect(kinds).toContain('ui_screen_home:screen_descriptor');
    expect(kinds).toContain('ui_screen_gauges:screen_descriptor');
    expect(kinds).toContain('ui_editor_registry:fixed');
  });

  it('holds every fixed name in the ui_ namespace, each spelled once (follow-up, finding 9)', () => {
    const project = screensModel(['home']);
    const expansion = expandScreens({ globals: project.globals, screens: project.screens, manifests: project.manifests });
    const table = mangleIdentifiers({ globals: project.globals, screens: expansion.screens });
    const fixed = table.global.filter((entry) => entry.source.kind === 'fixed').map((entry) => entry.identifier);
    expect(fixed).toEqual([
      'ui_init',
      'ui_display_matches',
      'ui_subjects_init',
      'ui_styles_init',
      'ui_editor_registry',
      'ui_handler',
      'ui_dispatch',
    ]);
    // Spelled once: no core source but mangle.ts writes any of them as a literal.
    const mangle = join('src', 'core', 'resolver', 'mangle.ts');
    const offenders = sourceFiles(join(CLI_ROOT, 'src', 'core')).filter(
      (file) =>
        file !== mangle &&
        /'ui_(init|subjects_init|styles_init|editor_registry|handler)'/.test(readFileSync(join(CLI_ROOT, file), 'utf8')),
    );
    expect(offenders).toEqual([]);
  });

  it('checks the ui_obj_ family in each screen against everything ui.hpp declares (pinned; WO10b built it)', () => {
    const pair = composite('pair', '', '        <u8g2gl_box name="b" x="0" y="0" width="4" height="4" />');
    const result = journeys(
      [
        '        <pair name="a" x="0" y="0" width="10" height="10" />',
        '        <u8g2gl_box name="a_b" x="20" y="0" width="4" height="4" />',
      ].join('\n'),
      { composites: [pair] },
    );
    expectAgreement(result);
    const found = result.validated.diagnostics.filter((d) => d.code === DIAGNOSTIC_CODES.NAME_COLLISION);
    expect(found.map((d) => d.message.includes("'ui_obj_a_b'"))).toEqual([true]);
  });
});

// ---------------------------------------------------------------------------
// Invented template setters (WO10 f1)
// ---------------------------------------------------------------------------

describe("a composite's template parameters get no invented setter (WO10 f1)", () => {
  it('a composite prop declaring neither setter nor draw has no setter', () => {
    const card = composite('card', '<prop name="title" type="string" default="x" />', '        <u8g2gl_box name="b" x="0" y="0" width="4" height="4" />');
    expect(card.api.props.find((prop) => prop.name === 'title')?.setter).toBeUndefined();
  });

  it("a plain widget's prop keeps the pre-[D-18] set_<name> default (the control)", () => {
    const parsed = parseWidgetManifestFile(
      '<widget name="gizmo" extends="u8g2gl_obj"><api><prop name="level" type="int" /></api></widget>',
      'widgets/gizmo/gizmo.xml',
    );
    expect(parsed.value?.api.props[0]?.setter).toBe('set_level');
  });

  it('and nothing emits a call for one', () => {
    const card = composite(
      'card',
      '<prop name="caption" type="string" default="hi" />',
      '        <u8g2gl_label name="t" x="0" y="0" width="20" height="10" font="u8g2_font_6x10_mr" text="$caption" />',
    );
    const result = journeys('        <card name="c" x="0" y="0" width="20" height="10" caption="yo" />', { composites: [card] });
    expectAgreement(result);
    expect(screenUnit(result)).not.toContain('set_caption');
    expect(screenUnit(result)).toContain('ui_obj_c_t.set_text("yo");');
  });
});

// ---------------------------------------------------------------------------
// Follow-up 1 — unknown <style> attributes are reported (finding 3)
// ---------------------------------------------------------------------------

describe('an unknown attribute on a <style> is reported like one on an element (follow-up, finding 3)', () => {
  const body = '        <u8g2gl_box name="b" x="0" y="0" width="4" height="4" />';

  it("the PA's reproduction: truncate and bogus are each UNKNOWN_ATTRIBUTE, in both journeys", () => {
    const result = journeys(body, { styles: '<style name="note" align="right" truncate="true" bogus="1" />' });
    expectAgreement(result);
    const found = result.validated.diagnostics.filter((d) => d.severity === 'error');
    expect(found.map((d) => `${d.code}:${d.file}:${d.offendingText ?? ''}`)).toEqual([
      `${DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE}:globals.xml:truncate`,
      `${DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE}:globals.xml:bogus`,
    ]);
    expect(found[0]?.message).toBe(
      `Unknown attribute 'truncate' on <style>: 'truncate' is removed: use long_mode="clip" ([D-19]).`,
    );
    expect(found[1]?.message).toBe("Unknown attribute 'bogus' on <style>.");
  });

  it('suggests the closest style property, as for an element', () => {
    const result = journeys(body, { styles: '<style name="note" algin="right" />' });
    expect(result.validated.diagnostics[0]?.suggestions).toContain('align');
  });

  it("a screen's own <style> is checked the same way", () => {
    const result = journeys(body, { screenStyles: '    <styles><style name="local" boarder="true" /></styles>\n' });
    expectAgreement(result);
    expect(errorsOf(result.validated.diagnostics)).toEqual([`${DIAGNOSTIC_CODES.UNKNOWN_ATTRIBUTE}@2`]);
  });

  it('every §10 property, and the camelCase spellings always accepted, pass (the control)', () => {
    const result = journeys(body, {
      styles:
        '<style name="all" font="u8g2_font_6x10_mr" draw_color="xor" invert="true" padding="1" border="true" ' +
        'radius="2" align="center" font_mode="transparent" bitmap_mode="solid" />' +
        '<style name="camel" drawColor="1" fontMode="solid" bitmapMode="transparent" />',
    });
    expectAgreement(result);
    expect(result.validated.errors).toBe(0);
  });

  it('the style properties are one list: no other core source spells them', () => {
    const table = join('src', 'core', 'schema', 'globals.ts');
    const offenders = sourceFiles(join(CLI_ROOT, 'src', 'core')).filter(
      (file) => file !== table && /'(draw_color|font_mode|bitmap_mode)'/.test(readFileSync(join(CLI_ROOT, file), 'utf8')),
    );
    expect(offenders).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Follow-up 2 — a box's radius fits its own size (finding 5)
// ---------------------------------------------------------------------------

// PR-4R WO3 relaxed the bound from WO11b's 2*(r+1) to the measured 2*r (see
// checkCornerRadius()). The three cases that sat on the old boundary moved with
// it — each still one pixel over, or exactly at, the limit it names.
describe("a rounded box's radius is checked against its own size: 2*r <= w, h (follow-up, finding 5; PR-4R WO3)", () => {
  const box = (attributes: string): string => `        <u8g2gl_box name="b" x="0" y="0" ${attributes} />`;

  it('one pixel too large for the width is refused in both journeys, at the radius', () => {
    const result = journeys(box('width="10" height="20" radius="6"'));
    expectAgreement(result);
    const found = result.validated.diagnostics.filter((d) => d.severity === 'error');
    expect(found.map((d) => `${d.code}:${d.offendingText ?? ''}`)).toEqual([`${DIAGNOSTIC_CODES.OUT_OF_BOUNDS}:6`]);
    expect(found[0]?.message).toContain('2*radius = 12 <= width');
    expect(found[0]?.message).toContain('Use radius <= 5');
  });

  it("radius=500 on a 10×10 box (the PA's case) fails against both sizes", () => {
    const result = journeys(box('width="10" height="10" radius="500"'));
    expectAgreement(result);
    expect(errorCodes(result.validated.diagnostics)).toEqual([
      DIAGNOSTIC_CODES.OUT_OF_BOUNDS,
      DIAGNOSTIC_CODES.OUT_OF_BOUNDS,
    ]);
  });

  it('inside a template it is the template’s defect: reported once for two instances', () => {
    const pill = composite('pill', '', '        <u8g2gl_box name="shape" x="0" y="0" width="8" height="8" radius="5" filled="false" />');
    const result = journeys(
      [
        '        <pill name="a" x="0" y="0" width="10" height="10" />',
        '        <pill name="b" x="20" y="0" width="10" height="10" />',
      ].join('\n'),
      { composites: [pill] },
    );
    expectAgreement(result);
    expect(result.validated.diagnostics.map((d) => `${d.code}:${d.file}`)).toEqual([
      `${DIAGNOSTIC_CODES.OUT_OF_BOUNDS}:widgets/pill/pill.xml`,
      `${DIAGNOSTIC_CODES.OUT_OF_BOUNDS}:widgets/pill/pill.xml`,
    ]);
  });

  it('the exact limit, radius 0, and a bound size are not refused (controls)', () => {
    const result = journeys(
      [
        box('width="10" height="10" radius="5"'),
        '        <u8g2gl_box name="plain" x="20" y="0" width="1" height="1" radius="0" />',
        '        <u8g2gl_box name="grown" x="30" y="0" bind_width="level" height="40" radius="15" />',
      ].join('\n'),
    );
    expectAgreement(result);
    expect(result.validated.errors).toBe(0);
  });

  // PR-4R WO3: the measured boundary, both sides of it.
  it('a capsule, radius = min(w,h)/2, is accepted with no diagnostic of any severity', () => {
    const result = journeys(
      [
        box('width="10" height="10" radius="5"'),
        '        <u8g2gl_box name="pill" x="20" y="0" width="30" height="12" radius="6" filled="false" />',
        '        <u8g2gl_box name="tall" x="60" y="0" width="8" height="40" radius="4" />',
      ].join('\n'),
    );
    expectAgreement(result);
    expect(result.validated.diagnostics).toEqual([]);
  });

  it('radius = min(w,h)/2 + 1 is refused, against the smaller side only', () => {
    const result = journeys(box('width="30" height="12" radius="7"'));
    expectAgreement(result);
    const found = result.validated.diagnostics.filter((d) => d.severity === 'error');
    expect(found.map((d) => `${d.code}:${d.offendingText ?? ''}`)).toEqual([`${DIAGNOSTIC_CODES.OUT_OF_BOUNDS}:7`]);
    expect(found[0]?.message).toContain('2*radius = 14 <= height');
    expect(found[0]?.message).toContain('Use radius <= 6');
  });

  it('an odd size rounds down: 11 accepts radius 5 and refuses 6', () => {
    const accepted = journeys(box('width="11" height="11" radius="5"'));
    expectAgreement(accepted);
    expect(accepted.validated.diagnostics).toEqual([]);

    const refused = journeys(box('width="11" height="11" radius="6"'));
    expectAgreement(refused);
    const found = refused.validated.diagnostics.filter((d) => d.severity === 'error');
    expect(found.map((d) => `${d.code}:${d.offendingText ?? ''}`)).toEqual([
      `${DIAGNOSTIC_CODES.OUT_OF_BOUNDS}:6`,
      `${DIAGNOSTIC_CODES.OUT_OF_BOUNDS}:6`,
    ]);
    expect(found[0]?.message).toContain('Use radius <= 5');
  });
});

// ---------------------------------------------------------------------------
// Follow-up 3 — every style property's value is checked, on both kinds of style (finding 12)
// ---------------------------------------------------------------------------

describe("a <style>'s own property values are checked like an element's (follow-up, finding 12)", () => {
  const body = '        <u8g2gl_box name="b" x="0" y="0" width="4" height="4" />';

  it('invert="yes" is reported, not parsed as false, and both journeys refuse it', () => {
    const result = journeys(body, { styles: '<style name="note" invert="yes" />' });
    expectAgreement(result);
    const found = result.validated.diagnostics.filter((d) => d.severity === 'error');
    expect(found.map((d) => `${d.code}:${d.offendingText ?? ''}`)).toEqual([
      `${DIAGNOSTIC_CODES.INVALID_ENUM_VALUE}:yes`,
    ]);
    expect(found[0]?.message).toBe(
      "Invalid value 'yes' for 'invert' on <style> 'note': it is a boolean, 'true' or 'false' (§7.2).",
    );
    expect(found[0]?.suggestions).toEqual(['true', 'false']);
  });

  it('and the parser no longer turns it into false', () => {
    const parsed = parseGlobalsFile(
      '<globals><styles><style name="note" invert="yes" /></styles></globals>',
      'globals.xml',
    );
    expect(parsed.value?.styles[0]?.invert).toBeUndefined();
  });

  it.each([
    ['invert="yes"', 'yes'],
    ['border="1"', '1'],
    ['align="middle"', 'middle'],
    ['font_mode="opaque"', 'opaque'],
    ['bitmap_mode="clear"', 'clear'],
    ['draw_color="2"', '2'],
  ])("%s on a screen's own style is refused too", (attribute, value) => {
    const result = journeys(body, { screenStyles: `    <styles><style name="local" ${attribute} /></styles>\n` });
    expectAgreement(result);
    const found = result.validated.diagnostics.filter((d) => d.severity === 'error');
    expect(found.map((d) => `${d.code}:${d.file}:${d.offendingText ?? ''}`)).toEqual([
      `${DIAGNOSTIC_CODES.INVALID_ENUM_VALUE}:${SCREEN_FILE}:${value}`,
    ]);
  });

  it('names the spelling the author used, alias or not, and suggests the members', () => {
    const result = journeys(body, { styles: '<style name="note" drawColor="2" fontMode="soild" />' });
    expectAgreement(result);
    const found = result.validated.diagnostics.filter((d) => d.severity === 'error');
    expect(found[0]?.message).toContain("enum property 'drawColor' on <style> 'note'");
    expect(found[1]?.message).toContain("enum property 'fontMode' on <style> 'note'");
    expect(found[1]?.suggestions).toContain('solid');
  });

  it('an element and a style are held to one rule: the same code and wording for one bad value', () => {
    const style = journeys(body, { styles: '<style name="note" align="middle" />' });
    const element = journeys(
      '        <u8g2gl_label name="l" x="0" y="0" width="20" height="10" font="u8g2_font_6x10_mr" align="middle" />',
    );
    const messageOf = (result: Journeys): string =>
      result.validated.diagnostics.filter((d) => d.severity === 'error')[0]?.message ?? '';
    expect(messageOf(style)).toBe(
      "Invalid value 'middle' for enum property 'align' on <style> 'note'. Expected one of: left, center, right.",
    );
    expect(messageOf(element)).toBe(
      "Invalid value 'middle' for enum property 'align' on <u8g2gl_label>. Expected one of: left, center, right.",
    );
  });

  it('every §10 property with a value of its type still builds, on both kinds of style (controls)', () => {
    const result = journeys(body, {
      styles:
        '<style name="all" font="u8g2_font_6x10_mr" draw_color="xor" invert="true" padding="1" border="false" ' +
        'radius="2" align="right" font_mode="transparent" bitmap_mode="solid" />',
      screenStyles: '    <styles><style name="local" drawColor="0" invert="false" align="center" /></styles>\n',
    });
    expectAgreement(result);
    expect(result.validated.errors).toBe(0);
  });
});
