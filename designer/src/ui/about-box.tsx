/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/about-box.tsx
 * Purpose: Help's "About U8G2GL" (ui_spec §6): which build of the designer
 *          this is, so that somebody testing one can say, and where its
 *          release notes, licence and source are.
 * Description: Modal, with the keyboard of the page's other boxes
 *              (`use-modal.ts`). Copy details copies the facts as Feedback
 *              puts them in an issue, and says so, or that the browser
 *              refused; the facts are text that can be selected instead.
 *
 * Exports:
 * - AboutBox:  The box
 */

import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { documentUrl, MAIN, REPOSITORY } from '@u8g2gl/core/version/documents.js';
import { factsText, type BuildFact } from '../host/build-facts';
import { useModal } from './use-modal';

/** The box's title, and the Help entry that opens it. */
const TITLE = 'About U8G2GL';

/** What it links to. The release notes are every release's: a build between two has none of its own. */
const LINKS: ReadonlyArray<readonly [label: string, href: string]> = [
  ['Release notes', `${REPOSITORY}/releases`],
  ['Licence', documentUrl('LICENSE', MAIN)],
  ['GitHub', REPOSITORY],
];

/** U8g2, which draws every pixel. */
const U8G2 = 'https://github.com/olikraus/u8g2';

/** What is said once Copy details has been pressed. */
const COPY_SAYS = { copied: 'Copied to the clipboard.', refused: 'The clipboard refused the copy; select the text instead.' } as const;

/**
 * @brief The box.
 * @param facts   The build's facts.
 * @param onClose Close it.
 */
export function AboutBox({ facts, onClose }: { readonly facts: readonly BuildFact[]; readonly onClose: () => void }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const [copy, setCopy] = useState<keyof typeof COPY_SAYS | undefined>(undefined);
  useModal(box, 'about', onClose);

  const copyDetails = (): void => {
    navigator.clipboard.writeText(factsText(facts)).then(
      () => setCopy('copied'),
      () => setCopy('refused'),
    );
  };

  // On the body, as the other boxes are, so nothing of the shell can cover it.
  return createPortal(
    <div className="hand-off-backdrop">
      <div ref={box} className="hand-off about-box" role="dialog" aria-modal="true" aria-label={TITLE}>
        <h4>{TITLE}</h4>
        <dl>
          {facts.map(({ name, value }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="about-links">
          {LINKS.map(([label, href]) => (
            <a key={label} href={href} target="_blank" rel="noopener noreferrer">
              {label}
            </a>
          ))}
        </p>
        <p>
          Drawing by{' '}
          <a href={U8G2} target="_blank" rel="noopener noreferrer">
            U8g2
          </a>
          , by olikraus.
        </p>
        <div className="hand-off-actions">
          <span className="about-copied" role="status">
            {copy === undefined ? '' : COPY_SAYS[copy]}
          </span>
          <button type="button" className="action" onClick={onClose}>
            Close
          </button>
          <button type="button" className="action primary" onClick={copyDetails}>
            Copy details
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
