/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2027 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/image-import/image-import-host.tsx
 * Purpose: Where the import window is mounted. The window, its picture reading
 *          and its adjustments are a script of their own, fetched the first
 *          time it opens, because most visits to the online designer never
 *          import a picture and every visit pays for what the page loads first
 *          (e2e/static/bundle-size.static.ts).
 * Description: Shows nothing while that script is on its way, which is a moment.
 *              If it cannot be fetched, the request is closed and the author is
 *              told, so the next try starts afresh. The question box is part of
 *              the page, as it also speaks when no window is open.
 *
 * Exports:
 * - ImageImportDialog: The import window while it is open, and its questions
 */

import { useCallback, useEffect, useState } from 'react';
import { useObservable } from '../ui/use-observable';
import { useWorkspace } from '../ui/workspace-context';
import { LOAD_AGAIN, NOT_LOADED } from './image-import';
import type { ImportWindow } from './image-import-dialog';
import { ImageQuestionBox } from './image-question';

/** @brief The import window, or nothing while it is closed; and any question about an image. */
export function ImageImportDialog(): React.JSX.Element {
  const { imageImport } = useWorkspace();
  const request = useObservable(imageImport.request);
  const close = useCallback(() => imageImport.close(), [imageImport]);
  const [Window, setWindow] = useState<typeof ImportWindow>();
  const wanted = request !== undefined && Window === undefined;

  useEffect(() => {
    if (!wanted) return;
    let mounted = true;
    import('./image-import-dialog').then(
      // A function given to a state setter is called, so the component is wrapped.
      (script) => mounted && setWindow(() => script.ImportWindow),
      () => {
        imageImport.close();
        imageImport.tell(NOT_LOADED, LOAD_AGAIN);
      },
    );
    return () => {
      mounted = false;
    };
  }, [wanted, imageImport]);

  return (
    <>
      {request !== undefined && Window !== undefined && <Window request={request} close={close} />}
      <ImageQuestionBox />
    </>
  );
}
