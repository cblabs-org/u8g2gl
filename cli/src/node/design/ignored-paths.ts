/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/design/ignored-paths.ts
 * Purpose: The design server's name for the rule on which paths are not project
 *          source. The rule itself is `src/core/project-fs/ignored-paths.ts`,
 *          because the browser's folder access applies the same one and may not
 *          import from `src/node/`.
 * Description: Re-exports only.
 *
 * Exports:
 * - LOCK_FILE_NAME:   The design server's lock file, at the project root
 * - isIgnoredPath():  Whether a project-relative path is outside the project's source
 */

export { isIgnoredPath, LOCK_FILE_NAME } from '../../core/project-fs/ignored-paths.js';
