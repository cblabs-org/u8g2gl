/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/validator/validate-identifiers.ts
 * Purpose: Pass 7 — Validates naming rules, reserved identifiers, C++ keywords,
 *          duplicate names, duplicate manifests, and composite-inlining collisions (§13.4, §15.1).
 * Description: Checks that identifier names conform to [a-z][a-z0-9_]*, contain no
 *              double underscores, avoid reserved prefixes (u8g2gl_, ui_),
 *              and do not collide with C++ keywords. Enforces [U-1] element identity
 *              (every widget element must possess a valid, non-empty name).
 *              Detects duplicate identifiers within screen/composite scopes, duplicate manifest declarations, and flags
 *              composite-inlining collisions.
 *
 *              **One name is exempt: a `<builtin>` font's** (PR-04 WO14, owner's
 *              ruling 2026-09-28). It is a U8G2 symbol rather than a name the
 *              author chose, and 522 of the fonts U8G2 bundles carry capitals.
 *              Pass 2 checks it against the U8G2 catalogue instead. A `<bdf>`'s
 *              name is the author's and keeps §13.4 in full. The exemption is
 *              written at the font loop, with its reasoning.
 *
 * Exports:
 * - validateIdentifiers(input): Runs Pass 7 identifier validation
 * - checkNameRule():            §13.4's rule for one author-chosen name, so a
 *                               tool proposing a name (the designer's rename)
 *                               refuses exactly what this pass reports
 * - checkScreenName():          The same for a screen's, with the names kept for
 *                               U8G2GL's own functions
 */

import { CPP_KEYWORDS } from '../schema/cpp-keywords.js';
import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import type { SourceLocation } from '../schema/source-location.js';
import { isElementNode, type WidgetNode, type WidgetNodeChild } from '../schema/widget-node.js';
import { mangleIdentifiers, RESERVED_IDENTIFIER_PREFIXES, RESERVED_SCREEN_NAMES } from '../resolver/index.js';
import type { ValidateInput } from './validate.js';
import { pipelineOf } from './shared-model.js';

function createIdDiagnostic(
  code: string,
  message: string,
  loc: SourceLocation | undefined,
  offendingText: string,
): Diagnostic {
  return {
    code,
    severity: 'error',
    file: loc?.file ?? '',
    line: loc?.line ?? 1,
    column: loc?.column ?? 1,
    message,
    offendingText,
  };
}

/**
 * @brief §13.4's rule for one author-chosen name: `[a-z][a-z0-9_]*`, no `__`,
 *        no reserved prefix, no C++ keyword.
 *
 * @param name    The name; an empty one is not this rule's to report.
 * @param loc     Where it is written, for the diagnostic.
 * @param context What it names, in the message ('subject', 'style').
 * @return `U8G2GL_INVALID_NAME` saying which part of the rule it breaks, or
 *         undefined when it keeps it.
 */
export function checkNameRule(
  name: string,
  loc: SourceLocation | undefined,
  context: string,
): Diagnostic | undefined {
  if (!name) {
    return undefined;
  }

  // Must match [a-z][a-z0-9_]*
  if (!/^[a-z][a-z0-9_]*$/.test(name)) {
    return createIdDiagnostic(
      DIAGNOSTIC_CODES.INVALID_NAME,
      `Invalid name '${name}' for ${context}. Names must match [a-z][a-z0-9_]* (lowercase, no leading digits).`,
      loc,
      name,
    );
  }

  // No double underscores
  if (name.includes('__')) {
    return createIdDiagnostic(
      DIAGNOSTIC_CODES.INVALID_NAME,
      `Invalid name '${name}' for ${context}. Names cannot contain double underscores ('__').`,
      loc,
      name,
    );
  }

  // No reserved prefixes — §13.4's one list, shared with the mangler, which
  // applies it to the identifiers that only exist after prefixing.
  for (const prefix of RESERVED_IDENTIFIER_PREFIXES) {
    if (name.startsWith(prefix)) {
      return createIdDiagnostic(
        DIAGNOSTIC_CODES.INVALID_NAME,
        `Invalid name '${name}' for ${context}. Names cannot begin with reserved prefix '${prefix}'.`,
        loc,
        name,
      );
    }
  }

  // No C++ keywords
  if (CPP_KEYWORDS.has(name)) {
    return createIdDiagnostic(
      DIAGNOSTIC_CODES.INVALID_NAME,
      `Invalid name '${name}' for ${context}. Cannot use C++ reserved keyword as an identifier.`,
      loc,
      name,
    );
  }

  return undefined;
}

/**
 * @brief Checks a screen's name: {@link checkNameRule}'s rule, and none of the
 *        names kept for U8G2GL's own functions.
 *
 * @param name The name written.
 * @param loc  Where it is written, for the diagnostic.
 * @return `U8G2GL_INVALID_NAME`, or undefined when the name can be used.
 */
export function checkScreenName(name: string, loc: SourceLocation | undefined): Diagnostic | undefined {
  const broken = checkNameRule(name, loc, 'screen');
  if (broken !== undefined || !RESERVED_SCREEN_NAMES.includes(name)) return broken;
  return createIdDiagnostic(
    DIAGNOSTIC_CODES.INVALID_NAME,
    `Invalid name '${name}' for screen. It is reserved: 'ui_${name}_' starts names that U8G2GL keeps for its own ` +
      `functions. Add a word, such as '${name}_page'.`,
    loc,
    name,
  );
}

function walkNodes(
  children: readonly WidgetNodeChild[],
  visitor: (node: WidgetNode) => void,
): void {
  for (const child of children) {
    if (isElementNode(child)) {
      visitor(child);
      if (child.children && child.children.length > 0) {
        walkNodes(child.children, visitor);
      }
    }
  }
}

/**
 * Validates naming rules, duplicate identifiers, and inlining collisions.
 */
export function validateIdentifiers(input: ValidateInput): readonly Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const { globals, screens, manifests, project } = input;

  // --- 1. Validate targets in project ---
  for (const target of project?.targets ?? []) {
    const diag = checkNameRule(target.name, target.loc, 'target');
    if (diag) {
      diagnostics.push(diag);
    }
  }

  // --- 2. Validate globals: names and duplicates ---
  const seenSubjects = new Set<string>();
  for (const s of globals?.subjects ?? []) {
    const diag = checkNameRule(s.name, s.loc, 'subject');
    if (diag) {
      diagnostics.push(diag);
    }
    if (s.name && seenSubjects.has(s.name)) {
      diagnostics.push(
        createIdDiagnostic(
          DIAGNOSTIC_CODES.DUPLICATE_NAME,
          `Duplicate subject name '${s.name}' in globals.`,
          s.loc,
          s.name,
        ),
      );
    } else if (s.name) {
      seenSubjects.add(s.name);
    }
  }

  const seenConsts = new Set<string>();
  for (const c of globals?.consts ?? []) {
    const diag = checkNameRule(c.name, c.loc, 'constant');
    if (diag) {
      diagnostics.push(diag);
    }
    if (c.name && seenConsts.has(c.name)) {
      diagnostics.push(
        createIdDiagnostic(
          DIAGNOSTIC_CODES.DUPLICATE_NAME,
          `Duplicate constant name '${c.name}' in globals.`,
          c.loc,
          c.name,
        ),
      );
    } else if (c.name) {
      seenConsts.add(c.name);
    }
  }

  const seenStyles = new Set<string>();
  for (const st of globals?.styles ?? []) {
    const diag = checkNameRule(st.name, st.loc, 'style');
    if (diag) {
      diagnostics.push(diag);
    }
    if (st.name && seenStyles.has(st.name)) {
      diagnostics.push(
        createIdDiagnostic(
          DIAGNOSTIC_CODES.DUPLICATE_NAME,
          `Duplicate style name '${st.name}' in globals.`,
          st.loc,
          st.name,
        ),
      );
    } else if (st.name) {
      seenStyles.add(st.name);
    }
  }

  const seenFonts = new Set<string>();
  for (const f of globals?.fonts ?? []) {
    // A <builtin>'s `name` is exempt from §13.4's identifier rule, deliberately
    // and by the owner's ruling of 2026-09-28: "Fonts are input - we can't
    // expect them to follow our naming conventions we should use whatever is
    // provided and ensure ALL fonts are available." The name is not an
    // identifier the author chose; it *is* the U8G2 symbol the alias points at
    // (emit/fonts.ts), and 522 of the 2039 fonts U8G2 bundles carry capitals
    // (`u8g2_font_helvR08_tr`), which `[a-z][a-z0-9_]*` forbids. Refusing them
    // here made a fifth of the library unreachable.
    //
    // Nothing is loosened by the exemption, because Pass 2 checks the same name
    // against the catalogue derived from the pinned U8G2 source
    // (validate-references.ts, U8G2GL_UNKNOWN_FONT) — a strictly narrower test
    // than §13.4's: only a name U8G2 actually declares is accepted, and every
    // one of those is already a C identifier, so the alias stays legal.
    //
    // **Confined to <builtin>.** A <bdf>'s `name` *is* author-chosen (§14.2), so
    // §13.4 applies to it in full and `checkNameRule` still runs on it below.
    // PR-04 WO14 pins that difference with a test.
    //
    // §13.4's wording still says every name is lowercase, so this is
    // deliberately ahead of the spec; the amendment is the Chief Architect's.
    // Recorded in PROJECT.md, "Owner instruction — WO14, 2026-09-28".
    if (f.kind !== 'builtin') {
      const diag = checkNameRule(f.name, f.loc, 'font');
      if (diag) {
        diagnostics.push(diag);
      }
    }
    if (f.name && seenFonts.has(f.name)) {
      diagnostics.push(
        createIdDiagnostic(
          DIAGNOSTIC_CODES.DUPLICATE_NAME,
          `Duplicate font name '${f.name}' in globals.`,
          f.loc,
          f.name,
        ),
      );
    } else if (f.name) {
      seenFonts.add(f.name);
    }
  }

  const seenImages = new Set<string>();
  for (const img of globals?.images ?? []) {
    const diag = checkNameRule(img.name, img.loc, 'image');
    if (diag) {
      diagnostics.push(diag);
    }
    if (img.name && seenImages.has(img.name)) {
      diagnostics.push(
        createIdDiagnostic(
          DIAGNOSTIC_CODES.DUPLICATE_NAME,
          `Duplicate image name '${img.name}' in globals.`,
          img.loc,
          img.name,
        ),
      );
    } else if (img.name) {
      seenImages.add(img.name);
    }
  }

  // --- 3. Validate screens: names, duplicate elements, and inlining collisions ---
  const seenScreenNames = new Set<string>();

  for (const screen of screens ?? []) {
    const screenDiag = checkScreenName(screen.name, screen.loc);
    if (screenDiag) {
      diagnostics.push(screenDiag);
    }
    if (screen.name && seenScreenNames.has(screen.name)) {
      diagnostics.push(
        createIdDiagnostic(
          DIAGNOSTIC_CODES.DUPLICATE_NAME,
          `Duplicate screen name '${screen.name}'.`,
          screen.loc,
          screen.name,
        ),
      );
    } else if (screen.name) {
      seenScreenNames.add(screen.name);
    }

    const seenElementNames = new Set<string>();

    walkNodes(screen.view?.children ?? [], (node) => {
      const name = node.attributes.name;
      if (!name || typeof name !== 'string' || name.trim() === '') {
        diagnostics.push(
          createIdDiagnostic(
            DIAGNOSTIC_CODES.MISSING_NAME,
            `Element <${node.tag}> in screen '${screen.name}' is missing a required 'name' attribute.`,
            node.loc,
            node.tag,
          ),
        );
        return;
      }

      const nameLoc = node.attributeLocs?.name ?? node.loc;
      const diag = checkNameRule(name, nameLoc, 'element');
      if (diag) {
        diagnostics.push(diag);
      }

      if (seenElementNames.has(name)) {
        diagnostics.push(
          createIdDiagnostic(
            DIAGNOSTIC_CODES.DUPLICATE_NAME,
            `Duplicate element name '${name}' in screen '${screen.name}'.`,
            nameLoc,
            name,
          ),
        );
      } else {
        seenElementNames.add(name);
      }
    });
  }

  // --- 3a. §13.4 mangling: every generated identifier, collision-checked ---
  // One `mangleIdentifiers` call over the expanded tree, replacing the one-level
  // inlining check this pass used to run (PR-04 WO7 F1). That check compared a
  // screen-level name against the children of a directly instantiated composite
  // and nothing else: it never saw a nested composite (`bar_clk_digits`), never
  // saw two composite children colliding with each other or with a global
  // identifier, and named only one of the two sources. §13.4 requires a hard
  // error naming both, so the module that builds the identifiers is also the one
  // that checks them, and `generate` refuses on what it raises.
  const expansion = pipelineOf(input).expansion;
  diagnostics.push(...mangleIdentifiers({ globals, screens: expansion.screens }).diagnostics);

  // --- 4. Duplicate manifest declarations of one tag (F7, PR-04 WO3) ---
  // Every declared manifest, plain widget or composite: [D-18] has one element
  // vocabulary, and before WO3 only two composites sharing a tag were caught,
  // so two plain widgets did not even warn and the registry silently kept the
  // first. Framework shadowing is excluded upstream and reported by the
  // registry itself.
  const firstDeclaration = new Map<string, (typeof manifests.declaredWidgets)[number]>();
  for (const manifest of [...manifests.declaredWidgets, ...manifests.declaredComposites]) {
    if (!manifest.name) {
      continue;
    }
    const first = firstDeclaration.get(manifest.name);
    if (first === undefined) {
      firstDeclaration.set(manifest.name, manifest);
      continue;
    }
    const firstFile = first.loc?.file ?? '(unknown file)';
    const secondFile = manifest.loc?.file ?? '(unknown file)';
    diagnostics.push(
      createIdDiagnostic(
        DIAGNOSTIC_CODES.DUPLICATE_NAME,
        `Duplicate manifest for element <${manifest.name}>: declared by '${firstFile}' and '${secondFile}'.`,
        manifest.loc,
        manifest.name,
      ),
    );
  }

  // --- 5. Validate composites ---
  for (const comp of manifests.declaredComposites) {
    const compDiag = checkNameRule(comp.name, comp.loc, 'composite');
    if (compDiag) {
      diagnostics.push(compDiag);
    }

    for (const prop of comp.api?.props ?? []) {
      const propDiag = checkNameRule(prop.name, prop.loc, 'composite property');
      if (propDiag) {
        diagnostics.push(propDiag);
      }
    }

    const seenCompElementNames = new Set<string>();
    walkNodes(comp.view?.children ?? [], (node) => {
      const name = node.attributes.name;
      if (!name || typeof name !== 'string' || name.trim() === '') {
        diagnostics.push(
          createIdDiagnostic(
            DIAGNOSTIC_CODES.MISSING_NAME,
            `Element <${node.tag}> in composite '${comp.name}' is missing a required 'name' attribute.`,
            node.loc,
            node.tag,
          ),
        );
        return;
      }

      const nameLoc = node.attributeLocs?.name ?? node.loc;
      const diag = checkNameRule(name, nameLoc, 'element');
      if (diag) {
        diagnostics.push(diag);
      }

      if (seenCompElementNames.has(name)) {
        diagnostics.push(
          createIdDiagnostic(
            DIAGNOSTIC_CODES.DUPLICATE_NAME,
            `Duplicate element name '${name}' in composite '${comp.name}'.`,
            nameLoc,
            name,
          ),
        );
      } else {
        seenCompElementNames.add(name);
      }
    });
  }

  return diagnostics;
}
