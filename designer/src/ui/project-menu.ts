/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/project-menu.ts
 * Purpose: What the side bar's Menu holds (ui_spec §6), and its Generate button: what can be done with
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
 *              unsaved, keeps its place, disabled. Generate is one offer with
 *              two controls: the menu's entry and the bar's button run the
 *              same command, and only the button has room to say why it can't.
 *
 * Exports:
 * - Openings:             The other projects a place can open
 * - GenerateOffer:        Generate, or why it cannot run now
 * - ProjectOffer:         What a place offers
 * - PROJECT_MENU:         The entries' words
 * - GENERATE_HINT:        The Generate button's tooltips
 * - GenerateButtonState:  What the Generate button shows
 * - generateButton():     That, for an offer
 * - projectMenu():        The menu for an offer
 * - ProjectOfferContext:  Where the shown bar publishes its offer
 * - useProjectOffer():    Publish it
 */

import { createContext, useContext, useEffect } from 'react';
import type { Observable } from '../state/observable';
import { EMPTY_PROJECT } from '../static/static-start';
import { DOWNLOAD_GENERATED, DOWNLOAD_SKETCH, NEW_IN_FOLDER, OPEN_FOLDER, OPEN_ZIP } from './demo-text';
import type { MenuItem } from './menu-item';

/** The other projects a place can open; each leaves this one, which asks first if work would be lost. */
export interface Openings {
  /** The bundled samples, the empty project among them. */
  readonly samples: ReadonlyArray<{ readonly id: string; readonly name: string }>;
  readonly openSample: (id: string) => void;
  readonly openZip: () => void;
  /** Undefined where the host does not offer folders. */
  readonly openFolder: (() => void) | undefined;
  /** A new project in a folder of the author's; undefined where the host does not offer folders. */
  readonly newFolder: (() => void) | undefined;
}

/** What every place offers. */
interface Saving {
  /** Whether there is anything to save: a file with unsaved changes or, in the demo, any change not downloaded. */
  readonly unsaved: boolean;
  readonly saveAll: () => void;
}

/** Generate, or why it cannot run now. */
export type GenerateOffer =
  | { readonly state: 'ready'; readonly run: () => void }
  /** It is running. */
  | { readonly state: 'busy' }
  /** Another command has the project for a moment. */
  | { readonly state: 'waiting' }
  /** It can't run until the author does something, which `why` says. */
  | { readonly state: 'no-access' | 'read-only'; readonly why: string };

/** What a place offers: the demo's tab, a folder of the author's, or the local designer. */
export type ProjectOffer =
  | (Saving & {
      readonly place: 'local';
      /** Undefined where the host cannot generate. */
      readonly generate: GenerateOffer | undefined;
    })
  | (Saving & {
      readonly place: 'demo';
      readonly openings: Openings;
      /** Both undefined while a download is being made. */
      readonly downloadSketch: (() => void) | undefined;
      readonly download: (() => void) | undefined;
      /** Opens the box that says the page cannot write, and offers the downloads. */
      readonly openGenerate: () => void;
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
      readonly generate: GenerateOffer;
    });

/** The entries' words, where no other control has them already. */
export const PROJECT_MENU = {
  name: 'Project menu',
  create: 'New',
  sample: 'Open a sample',
  saveAll: 'Save all',
  saveProject: 'Save project…',
  forget: 'Forget this folder',
  generate: 'Generate',
  saveAndGenerate: 'Save and generate',
  resetLayout: 'Reset layout',
} as const;

/** The Generate button's tooltips; a place that can't generate gives its own reason. */
export const GENERATE_HINT = {
  ready: 'Write the C++ into the project’s output folder, as u8g2gl generate does',
  unsaved: 'Save your unsaved edits, then write the C++ into the project’s output folder, as u8g2gl generate does',
  busy: 'Generating…',
  waiting: 'Available again in a moment',
  demo: 'Get the C++ your firmware compiles',
} as const;

/** What the side bar's Generate button shows. */
export interface GenerateButtonState {
  readonly hint: string;
  readonly busy: boolean;
  /** Whether it opens a box instead of generating. */
  readonly opensBox: boolean;
  /** Undefined while it cannot run. */
  readonly run: (() => void) | undefined;
}

/**
 * @brief The side bar's Generate button for what a place offers.
 *        In the demo, which has nowhere to write, it opens the box that says so.
 * @return Undefined where the host cannot generate.
 */
export function generateButton(offer: ProjectOffer): GenerateButtonState | undefined {
  if (offer.place === 'demo') return { hint: GENERATE_HINT.demo, busy: false, opensBox: true, run: offer.openGenerate };
  const { generate } = offer;
  if (generate === undefined) return undefined;
  const shown = { busy: generate.state === 'busy', opensBox: false, run: undefined };
  if (generate.state === 'ready') return { ...shown, hint: offer.unsaved ? GENERATE_HINT.unsaved : GENERATE_HINT.ready, run: generate.run };
  if (generate.state === 'busy' || generate.state === 'waiting') return { ...shown, hint: GENERATE_HINT[generate.state] };
  return { ...shown, hint: generate.why };
}

/**
 * @brief The menu for what a place offers, top to bottom: open something else,
 *        save this, what makes code of it, then, in every place, the window's
 *        own Reset layout, apart from what is done with the project.
 *
 * @param offer       What the place offers.
 * @param resetLayout Puts the editor area's panels back where they started.
 */
export function projectMenu(offer: ProjectOffer, resetLayout: () => void): readonly MenuItem[] {
  return [...projectItems(offer), { id: 'reset-layout', label: PROJECT_MENU.resetLayout, startsGroup: true, onSelect: resetLayout }];
}

// projectItems
// The entries about the project.
//   offer — what the place offers
function projectItems(offer: ProjectOffer): readonly MenuItem[] {
  const save: MenuItem = { id: 'save-all', label: offer.place === 'demo' ? PROJECT_MENU.saveProject : PROJECT_MENU.saveAll, disabled: !offer.unsaved, onSelect: offer.saveAll };
  if (offer.place === 'local') return offer.generate === undefined ? [save] : [save, generateItem(offer.generate, offer.unsaved)];

  // --- Step 1: The openings, the same in every place that has them ---
  const { samples, openSample, openZip, openFolder, newFolder } = offer.openings;
  const items: MenuItem[] = [{ id: 'new', label: PROJECT_MENU.create, onSelect: () => openSample(EMPTY_PROJECT) }];
  if (newFolder !== undefined) items.push({ id: 'new-folder', label: NEW_IN_FOLDER, onSelect: newFolder });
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
    return [
      ...items,
      { ...save, startsGroup: true },
      { id: 'download-sketch', label: DOWNLOAD_SKETCH, ...command(offer.downloadSketch) },
      { id: 'download', label: DOWNLOAD_GENERATED, ...command(offer.download) },
    ];
  }
  items.push({ id: 'reopen', label: `Reopen ${offer.folder}`, startsGroup: true, ...command(offer.reopen) });
  if (offer.forget !== undefined) items.push({ id: 'forget', label: PROJECT_MENU.forget, onSelect: offer.forget });
  items.push({ ...save, startsGroup: true });
  if (offer.generate.state !== 'read-only') items.push(generateItem(offer.generate, offer.unsaved));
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
// Generate's entry, in the places that have it. With unsaved edits, it says it saves them first.
//   generate — what the place offers
//   unsaved  — whether any file has unsaved changes
function generateItem(generate: GenerateOffer, unsaved: boolean): MenuItem {
  return { id: 'generate', label: unsaved ? PROJECT_MENU.saveAndGenerate : PROJECT_MENU.generate, ...command(generate.state === 'ready' ? generate.run : undefined) };
}

// command
// An entry's command, or an entry disabled for want of one.
//   run — the command, undefined while it cannot run
function command(run: (() => void) | undefined): Pick<MenuItem, 'onSelect' | 'disabled'> {
  return run === undefined ? { disabled: true } : { onSelect: run };
}
