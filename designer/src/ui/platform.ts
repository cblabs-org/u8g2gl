/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/platform.ts
 * Purpose: Whether to name a Mac's keys in the interface. Only for what is
 *          shown: the keys themselves answer to either modifier
 *          (`editing/edit-keys.ts`), since a browser can report another
 *          platform than the keyboard's.
 * Description: One constant, read once; false outside a browser.
 *
 * Exports:
 * - IS_MAC:  Whether the browser says it runs on Apple's platforms
 */

/** Whether the browser says it runs on a Mac, an iPhone or an iPad. */
export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
