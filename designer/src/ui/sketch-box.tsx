/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/sketch-box.tsx
 * Purpose: What to install before a downloaded sketch compiles, shown once the
 *          download is made: the sketch's own comment and README say it too,
 *          but only to somebody who has opened them.
 * Description: Modal, as the demo's box is. The link is the ZIP itself in a
 *              release's build, and the releases page in any other. The steps
 *              are the sketch's (`arduino-libraries.ts`), laid out for a page.
 *
 * Exports:
 * - SketchBox:   The box
 */

import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { runtimeVersionNeeded, runtimeZip } from '@u8g2gl/core/catalogue/arduino-libraries.js';
import { RUNTIME_TAG } from '../static/runtime-tag';
import { SKETCH_BOX } from './demo-text';
import { useModal } from './use-modal';

/**
 * @brief The box.
 * @param onClose Close it.
 */
export function SketchBox({ onClose }: { readonly onClose: () => void }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  useModal(box, 'sketch', onClose);
  const zip = runtimeZip(RUNTIME_TAG);

  // On the body, as the other boxes are, so nothing of the shell can cover it.
  return createPortal(
    <div className="hand-off-backdrop">
      <div ref={box} className="hand-off sketch-box" role="dialog" aria-modal="true" aria-label={SKETCH_BOX.title} aria-describedby="sketch-box-body">
        <h4>{SKETCH_BOX.title}</h4>
        <div id="sketch-box-body">
          <p>{SKETCH_BOX.body}</p>
          <ol>
            <li>
              <strong>U8g2</strong>, by oliver: choose Tools › Manage Libraries…, search for U8g2 and install it.
            </li>
            <li>
              <strong>U8G2GL</strong>, {runtimeVersionNeeded()}:{' '}
              <a href={zip.url} target="_blank" rel="noopener noreferrer">
                download {zip.file}
              </a>{' '}
              and don’t unzip it, then choose Sketch › Include Library › Add .ZIP Library…
            </li>
          </ol>
          <p>{SKETCH_BOX.after}</p>
        </div>
        <div className="hand-off-actions">
          <button type="button" className="action primary" onClick={onClose}>
            {SKETCH_BOX.close}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
