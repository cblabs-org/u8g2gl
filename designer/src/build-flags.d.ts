/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/build-flags.d.ts
 * Purpose: Declares the constants `vite.config.ts` defines at build time, so
 *          the code that branches on them is typed.
 *
 * Exports:
 * - __U8G2GL_TEST_HOOKS__:  True only in the end-to-end test build (`--mode e2e`)
 * - __U8G2GL_STATIC__:      True only in the static build (`--mode static`)
 * - __U8G2GL_CLI_VERSION__: The CLI version the designer was built beside
 * - __U8G2GL_BUILD__:       The release and commit the designer was built from
 * - __U8G2GL_RUNTIME_TAG__: The runtime release a static build pins, in a release
 */

/**
 * True only in the end-to-end test build. A production build replaces it with
 * `false`, so everything behind it is removed from the bundle.
 */
declare const __U8G2GL_TEST_HOOKS__: boolean;

/**
 * True only in the static build, which runs with no design server
 * (`npm run build:static`). Each build removes the other's start-up.
 */
declare const __U8G2GL_STATIC__: boolean;

/**
 * The version in `cli/package.json` when the designer was built: what
 * `u8g2gl generate` from the same checkout stamps into generated files.
 */
declare const __U8G2GL_CLI_VERSION__: string;

/**
 * The release and the commit this build was made from (`scripts/build-id.ts`):
 * for a person to read, never for generated files or usage events, which carry
 * `__U8G2GL_CLI_VERSION__`.
 */
declare const __U8G2GL_BUILD__: { readonly release?: string; readonly commit?: string };

/**
 * The runtime's release tag beside the CLI release being built, for the
 * projects the static designer starts; undefined in any other build.
 */
declare const __U8G2GL_RUNTIME_TAG__: string | undefined;
