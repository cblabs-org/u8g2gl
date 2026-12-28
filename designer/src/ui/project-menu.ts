/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/project-menu.ts
 * Purpose: What the side bar's Menu holds (ui_spec §6): what can be done with
 *          the whole project, in one place, and only what works where the
 *          project is — in the demo's tab, in a folder of the author's, or
 *          behind `u8g2gl design`. One pure function, so what each place
 *          offers is a table a unit test reads.
 * Description: Each place says what it offers as data and commands
 *              (`ProjectOffer`), published by whatever holds them: the demo's
 *              bar, the folder's bar, or nothing for the local designer,
 *              whose offer the button makes itself. The commands are the ones
 *              those places already had, with their own warnings. An entry
 *              that would do nothing now, such as Save all with nothing
 *              unsaved, keeps its place, disabled.
 *
 * Exports:
 * - Openings:             The other projects a place can open
 * - ProjectOffer:         What a place offers
 * - PROJECT_MENU:         The entries' words
 * - generateLabel():      Generate's own, which says when it saves first
 * - projectMenu():        The menu for an offer
 * - ProjectOfferContext:  Where the shown bar publishes its offer
 * - useProjectOffer():    Publish it
 */

import { createContext, useContext, useEffect } from 'react';
import type { Observable } from '../state/observable';
import { EMPTY_PROJECT } from '../static/static-start';
import { DOWNLOAD_GENERATED, OPEN_FOLDER, OPEN_ZIP } from './demo-text';
import type { MenuItem } from './menu-item';

/** The other projects a place can open; each leaves this one, which asks first if work would be lost. */
export interface Openings {
  /** The bundled samples, the empty project among them. */
  readonly samples: ReadonlyArray<{ readonly id: string; readonly name: string }>;
  readonly openSample: (id: string) => void;
  readonly openZip: () => void;
  /** Undefined where the host does not offer folders. */
  readonly openFolder: (() => void) | undefined;
}

/** What every place offers. */
interface Saving {
  /** Whether any file has unsaved changes. */
  readonly unsaved: boolean;
  readonly saveAll: () => void;
}

/** What a place offers: the demo's tab, a folder of the author's, or the local designer. */
export type ProjectOffer =
  | (Saving & {
      readonly place: 'local';
      /** Undefined where the host cannot generate; the command, itself undefined while one is running. */
      readonly generate: { readonly label: string; readonly run: (() => void) | undefined } | undefined;
    })
  | (Saving & {
      readonly place: 'demo';
      readonly openings: Openings;
      /** Undefined while a download is being made. */
      readonly download: (() => void) | undefined;
    })
  | (Saving & {
      readonly place: 'folder';
      readonly openings: Openings;
      /** The folder's name. */
      readonly folder: string;
      /** Undefined while the folder is in use by another command. */
      readonly reopen: (() => void) | undefined;
      /** Undefined once the browser has been told to forget it. */
      readonly forget: (() => void) | undefined;
      /** Why there is no Generate, or the command, itself undefined while it cannot run. */
      readonly generate: 'read-only' | { readonly label: string; readonly run: (() => void) | undefined };
    });

/** The entries' words, where no other control has them already. */
export const PROJECT_MENU = {
  name: 'Project menu',
  create: 'New',
  sample: 'Open a sample',
  saveAll: 'Save all',
  forget: 'Forget this folder',
  generate: 'Generate',
  saveAndGenerate: 'Save and generate',
} as const;

/**
 * @brief Generate's label: with unsaved edits, it says it saves them first.
 * @param unsaved Whether any file has unsaved changes.
 */
export function generateLabel(unsaved: boolean): string {
  return unsaved ? PROJECT_MENU.saveAndGenerate : PROJECT_MENU.generate;
}

/**
 * @brief The menu for what a place offers, top to bottom: open something else,
 *        save this, then what makes code of it.
 */
export function projectMenu(offer: ProjectOffer): readonly MenuItem[] {
  const save: MenuItem = { id: 'save-all', label: PROJECT_MENU.saveAll, disabled: !offer.unsaved, onSelect: offer.saveAll };
  if (offer.place === 'local') return offer.generate === undefined ? [save] : [save, generateItem(offer.generate)];

  // --- Step 1: The openings, the same in every place that has them ---
  const { samples, openSample, openZip, openFolder } = offer.openings;
  const items: MenuItem[] = [{ id: 'new', label: PROJECT_MENU.create, onSelect: () => openSample(EMPTY_PROJECT) }];
  // The empty project is New. Without the others' list there is nothing to choose from.
  const named = samples.filter((sample) => sample.id !== EMPTY_PROJECT);
  if (named.length > 0) {
    items.push({
      id: 'open-sample',
      label: PROJECT_MENU.sample,
      items: named.map((sample) => ({ id: `sample-${sample.id}`, label: sample.name, onSelect: () => openSample(sample.id) })),
    });
  }
  items.push({ id: 'open-zip', label: OPEN_ZIP.action, onSelect: openZip });
  if (openFolder !== undefined) items.push({ id: 'open-folder', label: OPEN_FOLDER, onSelect: openFolder });

  // --- Step 2: What this project's own place adds ---
  if (offer.place === 'demo') {
    return [...items, { ...save, startsGroup: true }, { id: 'download', label: DOWNLOAD_GENERATED, ...command(offer.download) }];
  }
  items.push({ id: 'reopen', label: `Reopen ${offer.folder}`, startsGroup: true, ...command(offer.reopen) });
  if (offer.forget !== undefined) items.push({ id: 'forget', label: PROJECT_MENU.forget, onSelect: offer.forget });
  items.push({ ...save, startsGroup: true });
  if (offer.generate !== 'read-only') items.push(generateItem(offer.generate));
  return items;
}

/** Where the bar on screen publishes its offer; it stays undefined in the local designer, which has no bar. */
export const ProjectOfferContext = createContext<Observable<ProjectOffer | undefined> | undefined>(undefined);

/**
 * @brief Publishes what a bar offers to the project menu, while the bar shows.
 * @param offer The offer as of this render.
 */
export function useProjectOffer(offer: ProjectOffer): void {
  const target = useContext(ProjectOfferContext);
  // After every render: a bar renders only when something it offers may have changed.
  useEffect(() => target?.set(offer));
  useEffect(() => () => target?.set(undefined), [target]);
}

// generateItem
// Generate's entry, in the places that have it.
function generateItem(generate: { readonly label: string; readonly run: (() => void) | undefined }): MenuItem {
  return { id: 'generate', label: generate.label, ...command(generate.run) };
}

// command
// An entry's command, or an entry disabled for want of one.
//   run — the command, undefined while it cannot run
function command(run: (() => void) | undefined): Pick<MenuItem, 'onSelect' | 'disabled'> {
  return run === undefined ? { disabled: true } : { onSelect: run };
}
