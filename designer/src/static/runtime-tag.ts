/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/static/runtime-tag.ts
 * Purpose: The runtime's release this designer was built beside, so a project
 *          started here pins the one its generated code was written for, as a
 *          packed `u8g2gl init --platformio` does, and a sketch names it.
 * Description: From the build (vite.config.ts, scripts/runtime-tag.ts).
 *              Undefined for a build that is no release, and outside a build:
 *              the project then follows the repository, as a checkout's does.
 *
 * Exports:
 * - RUNTIME_TAG: The tag, e.g. `runtime-v0.29.10`, or undefined
 */

/** The runtime's release tag; undefined when this build is not a release's. */
export const RUNTIME_TAG: string | undefined = typeof __U8G2GL_RUNTIME_TAG__ === 'string' ? __U8G2GL_RUNTIME_TAG__ : undefined;
