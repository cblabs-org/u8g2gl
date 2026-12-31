/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/use-project-offer.ts
 * Purpose: What the project's place offers (`project-menu.ts`), for the two
 *          controls that show it: the File menu and the side bar's Generate.
 * Description: What the bar beside the menus published or, in the local
 *              designer, which has no such bar, its own: Save all and
 *              Generate. Read by the components that show it, so an edit that
 *              makes a file unsaved re-renders them and not the shell.
 *
 * Exports:
 * - useShownOffer():  The offer
 */

import { useContext } from 'react';
import { Observable } from '../state/observable';
import { ProjectOfferContext, type ProjectOffer } from './project-menu';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** Stands in for a Generate that is never running, where the host has none. */
const NEVER_BUSY = new Observable(false);

/** Stands in for a bar's offer where there is no bar. */
const NO_OFFER = new Observable<ProjectOffer | undefined>(undefined);

/** @brief What the project's place offers now. */
export function useShownOffer(): ProjectOffer {
  const workspace = useWorkspace();
  const offer = useObservable(useContext(ProjectOfferContext) ?? NO_OFFER);
  const unsaved = useObservable(workspace.documents.dirty).size > 0;
  const { generate } = workspace;
  const busy = useObservable(generate?.busy ?? NEVER_BUSY);
  return (
    offer ?? {
      place: 'local',
      unsaved,
      saveAll: () => void workspace.saveAll(),
      generate: generate && (busy ? { state: 'busy' } : { state: 'ready', run: () => void generate.run() }),
    }
  );
}
