/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/generator/index.ts
 * Purpose: Public entry point for the generator — the shared validation both
 *          journeys run, the header stamp, and `generate()` itself. Isomorphic:
 *          no Node imports, no I/O; files are returned, never written.
 * Description: Re-exports check-project.ts, header.ts, fingerprint.ts and generate.ts.
 *
 * Exports:
 * - checkProject, finaliseDiagnostics, hasProjectModel, ProjectModel (check-project.ts)
 * - GENERATED_MARKER, HeaderStamp, formatHeaderStamp, isGeneratedContent (header.ts)
 * - isEdited, stampFingerprint (fingerprint.ts)
 * - generate, GenerateInput, GenerateResult, GeneratedFile,
 *   GENERATE_REFUSAL_POLICY (generate.ts)
 * - Realisation and capacities — §13.5, §13.3, [D-21] (re-exported from ../realise/,
 *   which the validator also reads, so it sits outside both layers — PR-4R WO1)
 * - Emission — §13.2's value spelling, the draw-argument order and the
 *   project-level units (emit/). WO10 and WO11 emit through these helpers
 *   rather than spelling a setter call or an argument list of their own.
 * - Reporting — §18's budget, §18.1's capacities and §13.5's realisation
 *   (report/). Exported because these are the types `generate --json` publishes
 *   ([D-16]): a contract a consumer cannot import is not typed.
 */

export { checkProject, finaliseDiagnostics, hasProjectModel, type ProjectModel } from './check-project.js';
export {
  GENERATED_MARKER,
  formatHeaderStamp,
  isGeneratedContent,
  type HeaderStamp,
} from './header.js';
export { isEdited, stampFingerprint } from './fingerprint.js';
export {
  generate,
  GENERATE_REFUSAL_POLICY,
  type GenerateInput,
  type GenerateResult,
  type GeneratedFile,
} from './generate.js';
export * from '../realise/index.js';
export * from './emit/index.js';
export * from './report/index.js';
