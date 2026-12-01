/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/preview/index.ts
 * Purpose: The widget preview model (ui_spec §7.2): how a widget is drawn
 *          on its own, in a frame that is not its own, through the pipeline a
 *          screen takes. It sits above the generator, whose validation and
 *          scene description it reuses, and nothing in core depends on it.
 * Description: Re-exports widget-usages.ts (where the project uses a widget)
 *              and widget-preview.ts (the synthetic screen). Isomorphic.
 *
 * Exports:
 * - WidgetUsage, widgetUsages():                     from ./widget-usages.js
 * - PREVIEW_SCREEN_NAME, PREVIEW_INSTANCE_NAME, FALLBACK_FRAME_CAP,
 *   WidgetFrame, PreviewElement, WidgetPreviewInput, WidgetPreview,
 *   previewFrameCap(), clampFrame(), previewWidget(),
 *   ContentExtent, contentExtent():                  from ./widget-preview.js
 */

export { widgetUsages, type WidgetUsage } from './widget-usages.js';
export {
  clampFrame,
  contentExtent,
  FALLBACK_FRAME_CAP,
  PREVIEW_INSTANCE_NAME,
  PREVIEW_SCREEN_NAME,
  previewFrameCap,
  previewWidget,
  type ContentExtent,
  type PreviewElement,
  type WidgetFrame,
  type WidgetPreview,
  type WidgetPreviewInput,
} from './widget-preview.js';
