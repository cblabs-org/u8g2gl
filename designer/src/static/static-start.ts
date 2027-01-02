/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/static/static-start.ts
 * Purpose: Where the static designer gets its project from, with no server
 *          and no session: a bundled sample, or an empty project, held in
 *          memory. This is the one place the static designer starts, kept
 *          minimal on purpose: demo mode (H4) builds its choices, its
 *          download and its "Nothing is kept" on top of it.
 * Description: The static build writes the samples beside the page
 *              (`designer/scripts/static-assets.ts`): `samples/index.json`
 *              lists them, and `samples/<id>.json` holds one project's files,
 *              path to text, with any that are not text as base64. The empty project is `samples/empty.json`, what
 *              `u8g2gl init` writes. The page's `?sample=<id>` chooses one;
 *              without it, the first sample opens. An id is checked before it
 *              is fetched, so a request can only name a file of `samples/`.
 *              The index is returned with the project, the empty project
 *              added last, for demo mode's chooser (H4).
 *              A sample that cannot be had is said in a sentence, as the served
 *              designer says a lost session, never a blank page.
 *
 * Exports:
 * - SAMPLE_INDEX:          The sample list, relative to the page
 * - EMPTY_PROJECT:         The empty project's id
 * - OPENED_PROJECT:        The id of a project opened from the visitor's zip
 * - SampleEntry:           One listed sample
 * - SampleIndex:           The list
 * - SampleProject:         One project's files
 * - StaticProject:         An opened project: its file system, host and id
 * - chosenSample():        The sample a page URL asks for, if any
 * - asksForZip():          Whether a page URL asks for the visitor's own zip
 * - openZipUrl():          The address that does
 * - asksForFolder():       Whether a page URL asks for a folder on the author's computer
 * - openFolderUrl():       The address that does
 * - asksForNewFolder():    Whether a page URL asks for a new project in a folder
 * - newFolderUrl():        The address that does
 * - sampleUrl():           The address of a sample
 * - listSamples():         Every bundled sample, the empty project last
 * - openStaticProject():   Fetch and open the chosen project
 * - openZipProject():      Open a project the visitor's zip held
 */

import { InMemoryProjectFileSystem } from '@u8g2gl/core/project-fs/in-memory-project-file-system.js';
import { StaticHost } from '../host/static-host';
import { hostedUsage, thisPage } from '../host/usage-events';

/** The sample list the static build writes, relative to the page. */
export const SAMPLE_INDEX = './samples/index.json';

/** The id of the empty project (`u8g2gl init`'s files), which the index does not list. */
export const EMPTY_PROJECT = 'empty';

/** The id of a project from the visitor's own zip. Not a SAMPLE_ID, so no sample can have it. */
export const OPENED_PROJECT = '(zip)';

/** A sample id: what `samples/<id>.json` may be named. */
const SAMPLE_ID = /^[a-z0-9][a-z0-9-]*$/;

/** One sample as the index lists it. */
export interface SampleEntry {
  readonly id: string;
  /** What the demo calls it, in words: "Departures board", not the project's own `departures`. */
  readonly name: string;
  /** One line on what it shows. */
  readonly description: string;
  /** Its finished screen, a file of `samples/`; the empty project has none. */
  readonly picture?: string;
}

/** `samples/index.json`. */
export interface SampleIndex {
  readonly samples: readonly SampleEntry[];
}

/** `samples/<id>.json`: every file of one project, by project-relative path. */
export interface SampleProject {
  readonly files: Readonly<Record<string, string>>;
  /** The files that are not text, such as kept pictures, in base64. */
  readonly binary?: Readonly<Record<string, string>>;
}

/** A project opened in memory. */
export interface StaticProject {
  readonly fs: InMemoryProjectFileSystem;
  readonly host: StaticHost;
  /** The sample it was opened from, `empty`, or OPENED_PROJECT. */
  readonly id: string;
  /** Every sample the build bundles, the empty project last: what demo mode's chooser offers. */
  readonly samples: readonly SampleEntry[];
  /** How many files of the visitor's zip were outside the project; 0 for a sample. */
  readonly leftOut: number;
}

/**
 * @brief The sample a page URL asks for.
 *
 * @param href The page URL, `location.href` in the application.
 * @return The id in `?sample=`, or undefined when there is none.
 */
export function chosenSample(href: string): string | undefined {
  const id = new URL(href).searchParams.get('sample');
  return id === null || id === '' ? undefined : id;
}

/**
 * @brief Whether a page URL asks for a zip of the visitor's own (`?open=zip`).
 * @param href The page URL.
 */
export function asksForZip(href: string): boolean {
  return new URL(href).searchParams.get('open') === 'zip';
}

/**
 * @brief The address of the page that asks for a zip, campaign tags kept.
 * @param href The page URL.
 */
export function openZipUrl(href: string): string {
  return openUrl(href, 'zip');
}

/**
 * @brief Whether a page URL asks for a folder (`?open=folder`). Only a host
 *        that has accounts heeds it (`accounts/accounts-switch.ts`).
 * @param href The page URL.
 */
export function asksForFolder(href: string): boolean {
  return new URL(href).searchParams.get('open') === 'folder';
}

/**
 * @brief The address of the page that asks for a folder, campaign tags kept.
 * @param href The page URL.
 */
export function openFolderUrl(href: string): string {
  return openUrl(href, 'folder');
}

/**
 * @brief Whether a page URL asks for a new project in a folder
 *        (`?open=new-folder`), which the same hosts heed.
 * @param href The page URL.
 */
export function asksForNewFolder(href: string): boolean {
  return new URL(href).searchParams.get('open') === 'new-folder';
}

/**
 * @brief The address of the page that starts a project in a folder, campaign tags kept.
 * @param href The page URL.
 */
export function newFolderUrl(href: string): string {
  return openUrl(href, 'new-folder');
}

/**
 * @brief The address of a sample, campaign tags kept.
 * @param href The page URL.
 * @param id   The sample; the first one when omitted.
 */
export function sampleUrl(href: string, id?: string): string {
  const url = new URL(href);
  url.searchParams.delete('open');
  if (id === undefined) url.searchParams.delete('sample');
  else url.searchParams.set('sample', id);
  url.hash = '';
  return url.href;
}

/**
 * @brief Fetches the chosen project and opens it in memory.
 *
 * @param href The page URL, for `?sample=`.
 * @return The project, or the sentence to show instead of the designer.
 */
export async function openStaticProject(href: string): Promise<StaticProject | { readonly error: string }> {
  // --- Step 1: Which project: the one asked for, else the first sample ---
  const samples = await listSamples();
  const id = chosenSample(href) ?? samples[0]?.id ?? EMPTY_PROJECT;
  if (!SAMPLE_ID.test(id)) return { error: `There is no sample called '${id}'.` };

  // --- Step 2: Its files, into memory ---
  const project = await fetchJson<SampleProject>(`./samples/${id}.json`);
  if (project === undefined || typeof project.files !== 'object') return { error: `There is no sample called '${id}'.` };
  const binary = Object.entries(project.binary ?? {}).map(([path, base64]) => [path, Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))] as const);
  const fs = new InMemoryProjectFileSystem({ ...project.files, ...Object.fromEntries(binary) });
  return { fs, host: new StaticHost(fs, hostedUsage(thisPage())), id, samples, leftOut: 0 };
}

/**
 * @brief Opens a project the visitor's zip held, in memory.
 *
 * @param files   Its files, from projectFromZip(), which has checked every path.
 * @param leftOut How many of the zip's files are not in it.
 */
export async function openZipProject(files: Readonly<Record<string, Uint8Array>>, leftOut: number): Promise<StaticProject> {
  const fs = new InMemoryProjectFileSystem(files);
  return { fs, host: new StaticHost(fs, hostedUsage(thisPage())), id: OPENED_PROJECT, samples: await listSamples(), leftOut };
}

// openUrl
// The address of a page that asks for a project of the author's own.
//   href — the page URL
//   what — `?open=`'s value
function openUrl(href: string, what: 'zip' | 'folder' | 'new-folder'): string {
  const url = new URL(href);
  url.searchParams.delete('sample');
  url.searchParams.set('open', what);
  url.hash = '';
  return url.href;
}

/** @brief Every sample the build bundles, the empty project last; the empty project alone when the list cannot be had. */
export async function listSamples(): Promise<SampleEntry[]> {
  const index = await fetchJson<SampleIndex>(SAMPLE_INDEX);
  return [...(index?.samples ?? []), { id: EMPTY_PROJECT, name: 'Empty project', description: "u8g2gl init's project" }];
}

// fetchJson
// One JSON file beside the page; undefined when it is missing or not JSON.
//   path — relative to the page
async function fetchJson<T>(path: string): Promise<T | undefined> {
  try {
    const response = await fetch(path);
    if (!response.ok) return undefined;
    return (await response.json()) as T;
  } catch {
    return undefined;
  }
}
