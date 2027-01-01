/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/realise/buffer-storage.ts
 * Purpose: How many bytes each instance's `<buffer>`s take (schema 0.7,
 *          design_spec §9.7, §18). A `<buffer>` is working memory a widget's
 *          class needs at a size its instance declares — a console's
 *          character grid, `columns × rows` bytes — so the framework, not the
 *          widget, allocates it: one static array per buffer per instance,
 *          handed over through `u8g2gl_obj::attach_buffer()`. This module is
 *          the **one** place a buffer is sized, so the firmware emitter, §18's
 *          report and its derivation line cannot disagree about a byte.
 *
 *          It sits in `realise/` beside `collection-storage.ts` because it is
 *          the same kind of thing: a static size counted from the document
 *          ([D-21]), never guessed and never the widget's `sizeof` (§13.7).
 *          It shares that module's per-instance count resolution, so a factor
 *          prop resolves exactly as a `<data>`'s capacity does.
 *
 * Description: `bufferStorage()` sizes every `<buffer>` of every object in the
 *              document: the product of its `bytes` factors, each a literal or
 *              the instance's value of an int prop (else the prop's default).
 *              A factor that cannot be resolved for an instance has no size,
 *              so its buffer is omitted and a `U8G2GL_UNSIZED_DATA` diagnostic
 *              says why, naming the widget, the buffer and the factor. Pass 9
 *              reports those at the refusal policy, as it does a collection's;
 *              `generate` therefore never emits a build with an omitted buffer.
 *
 * Exports:
 * - BufferStorage:        One instance's one `<buffer>`, sized
 * - BufferFactorValue:    One factor as written and as this instance resolves it
 * - BufferStorageInput, BufferStorageResult
 * - bufferStorage():      Size every buffer of a document
 * - bufferDerivation():   How a buffer's bytes follow, as §18 prints it
 */

import { DIAGNOSTIC_CODES, type Diagnostic } from '../schema/diagnostic.js';
import { seriesStorage, type SubjectDecl } from '../schema/globals.js';
import { bufferFactorsOf, type WidgetBuffer } from '../schema/widget-manifest.js';
import type { ManifestRegistry } from '../manifest/manifest-registry.js';
import type { ResolvedScreen } from '../resolver/index.js';
import { countFor, resolvedByNode } from './collection-storage.js';
import type { RealisedElement, RealisedScreen } from './model.js';

/** One factor of a buffer, as written and as this instance resolves it. */
export interface BufferFactorValue {
  /** As the manifest writes it: a literal, or the prop's or binding's name. */
  readonly text: string;
  /** True when it names one of those rather than being a literal. */
  readonly isProp: boolean;
  /** This instance's value. */
  readonly value: number;
}

/** One instance's one `<buffer>`, sized. */
export interface BufferStorage {
  /** The screen it is on, as written. */
  readonly screen: string;
  /** The object it belongs to. */
  readonly element: RealisedElement;
  /** The `<buffer>`, from the object's manifest. */
  readonly buffer: WidgetBuffer;
  /** Its declaration index in the manifest: what `attach_buffer()` is keyed by. */
  readonly index: number;
  /** Its factors for this instance, in the order written. */
  readonly factors: readonly BufferFactorValue[];
  /** The product of the factors: the bytes the generator allocates. */
  readonly bytes: number;
}

/** Everything {@link bufferStorage} reads. */
export interface BufferStorageInput {
  /** The realised screens, in load order. */
  readonly realised: readonly RealisedScreen[];
  /** The same screens resolved, in the same order: each instance's int props. */
  readonly resolved: readonly ResolvedScreen[];
  readonly manifests: ManifestRegistry;
  /** The project's subjects, for a buffer sized by the series an instance binds. */
  readonly subjects: readonly SubjectDecl[];
}

/** Every buffer sized, and what could not be. */
export interface BufferStorageResult {
  /** In document order: screens, then objects, then each `<buffer>` in declaration order. */
  readonly buffers: readonly BufferStorage[];
  /** One `U8G2GL_UNSIZED_DATA` per buffer that could not be sized. */
  readonly diagnostics: readonly Diagnostic[];
}

/**
 * @brief Sizes every `<buffer>` of every object in a document (§9.7).
 *
 * @param input The realised screens, their resolution and the manifests.
 * @return Every buffer that could be sized, in document order, and a
 *         `U8G2GL_UNSIZED_DATA` per buffer that could not. Never throws for
 *         user input.
 */
export function bufferStorage(input: BufferStorageInput): BufferStorageResult {
  const buffers: BufferStorage[] = [];
  const diagnostics: Diagnostic[] = [];
  for (const [index, screen] of input.realised.entries()) {
    const byNode = resolvedByNode(input.resolved[index]?.elements ?? []);
    for (const element of screen.objects) {
      const manifest = input.manifests.get(element.element.node.tag);
      const declared = manifest?.api.buffers ?? [];
      if (manifest === undefined || declared.length === 0) continue;
      const resolved = byNode.get(element.element.node);
      const props = manifest.declared.api.props;
      for (const [bufferIndex, buffer] of declared.entries()) {
        // --- Step 1: The factors as written; Pass 1 refuses a bad one ---
        const parsed = bufferFactorsOf(buffer.bytes, props, manifest.declared.api.bindings);
        if (!('factors' in parsed)) continue;
        // One that is for something switched off is not there at all.
        const written = element.element.node.attributes;
        const isOn = (name: string, value: number): boolean => (written[name] === undefined ? value === 1 : written[name] === 'true');
        if (parsed.factors.some((factor) => factor.kind === 'switch' && !isOn(factor.prop.name, factor.value))) continue;

        // --- Step 2: Each factor's value for this instance ---
        const factors: BufferFactorValue[] = [];
        let problem: string | undefined;
        for (const factor of parsed.factors) {
          if (factor.kind === 'switch') continue; // on, so 1
          if (factor.kind === 'series') {
            const series = input.subjects.find((subject) => subject.name === written[factor.binding.name]);
            factors.push({ text: factor.text, isProp: true, value: (series && seriesStorage(series)?.length) ?? factor.value });
            continue;
          }
          const outcome = countFor(factor.text, props, resolved);
          if ('problem' in outcome) {
            problem = outcome.problem;
            break;
          }
          factors.push({ text: factor.text, isProp: factor.kind === 'prop', value: outcome.value });
        }
        if (problem !== undefined) {
          const loc = element.element.source.attributeLocs?.name ?? element.element.source.loc;
          diagnostics.push({
            code: DIAGNOSTIC_CODES.UNSIZED_DATA,
            severity: 'error',
            file: loc?.file ?? '',
            line: loc?.line ?? 1,
            column: loc?.column ?? 1,
            message:
              `<${element.element.node.tag}> '${element.identifier}' <buffer name="${buffer.name}">: its bytes ` +
              `cannot be sized: ${problem}.`,
            offendingText: element.identifier,
          });
          continue;
        }

        // --- Step 3: The product is the buffer ---
        buffers.push({
          screen: screen.screen.name,
          element,
          buffer,
          index: bufferIndex,
          factors,
          bytes: factors.reduce((product, factor) => product * factor.value, 1),
        });
      }
    }
  }
  return { buffers, diagnostics };
}

/**
 * @brief How a buffer's bytes follow from its factors, as §18 prints it and
 *        the generated storage comment states it: `columns 25 × rows 8`, a
 *        literal factor written as itself.
 *
 * @param storage A sized buffer.
 */
export function bufferDerivation(storage: BufferStorage): string {
  return storage.factors.map((factor) => (factor.isProp ? `${factor.text} ${factor.value}` : `${factor.value}`)).join(' × ');
}
