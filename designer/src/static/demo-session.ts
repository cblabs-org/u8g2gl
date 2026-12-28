/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/static/demo-session.ts
 * Purpose: Demo mode's state (H-1 H4, hosting_design §4, §8.3, §10): which
 *          sample is open, whether the visitor has changed it since it was
 *          opened or last downloaded (nothing is kept, so a change is at risk
 *          until then), the three downloads, the project with its generated
 *          code, the same as an Arduino sketch, and the project alone, and the
 *          box that offers them, which is what Generate and Save can do here.
 * Description: A project's files are read from the in-memory file system,
 *              after saving every unsaved buffer into it, so a download holds
 *              what the visitor sees and leaves nothing unsaved; a buffer that
 *              could not be saved is read as it is. The generated code
 *              comes from `generateProject()`, the CLI's own pipeline, and is
 *              written under the project's `<output dir>`, as `generate`
 *              writes it. Each archive has one top folder, named after the
 *              project, so it unpacks into one folder. Every download leaves
 *              the generated directories of the project itself out, so the
 *              files in it are the ones generation made now.
 *
 * Exports:
 * - DemoSample:        One sample the chooser offers
 * - DemoBoxKind:       What the visitor pressed that opened the box
 * - DownloadOutcome:   A download made, or why not
 * - DemoSession:       The demo's state and downloads
 *
 *     - edited:            Changed since it was opened or last downloaded
 *     - lastDownload:      How the last download asked for went
 *     - box:               The box on screen, if any
 *     - save():            Save in the tab, then open the box
 *     - projectFiles():    The project's files, unsaved edits included
 *     - downloadWithGenerated(): The project and its generated code, as a zip
 *     - downloadSketch():  The same, as a sketch for the Arduino IDE
 *     - downloadProject(): The project's own files, as a zip
 *
 * - archiveName():     The top folder and file name for a project name
 */

import type { ProjectFileSystem } from '@u8g2gl/core/project-fs/project-file-system.js';
import type { Diagnostic } from '@u8g2gl/core/schema/diagnostic.js';
import type { ProjectDocuments } from '../documents/project-documents';
import { Observable } from '../state/observable';
import { generatedPaths, generateProject, type GenerationOutcome } from './demo-generate';
import { writeZip, type ZipEntry } from './zip-writer';

/** One sample the chooser offers. */
export interface DemoSample {
  readonly id: string;
  readonly name: string;
}

/** What the visitor pressed that opened the box, which chooses its words. */
export type DemoBoxKind = 'keep' | 'generate' | 'save';

/** A download made, with its file name, or why there is none. */
export type DownloadOutcome =
  | { readonly ok: true; readonly fileName: string; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly message: string; readonly diagnostics: readonly Diagnostic[] };

/** UTF-8's byte order mark, kept on a file that had one when its buffer is written. */
const BOM = [0xef, 0xbb, 0xbf];

/**
 * @brief The archive's top folder and file stem for a project name: letters,
 *        digits, `-` and `_` kept, anything else a `_`; `project` when empty.
 */
export function archiveName(projectName: string): string {
  const cleaned = projectName.trim().replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned === '' ? 'project' : cleaned;
}

/** The demo's state and downloads. */
export class DemoSession {
  /** The sample opened, `empty`, or OPENED_PROJECT for the visitor's own zip. */
  readonly sampleId: string;
  /** The samples the chooser offers, the empty project last. */
  readonly samples: readonly DemoSample[];
  /** How many files of the visitor's zip were outside the project, and so are not here. */
  readonly leftOut: number;
  /** True once the project changed since it was opened or last downloaded. */
  readonly edited = new Observable<boolean>(false);
  /** Whether the last download asked for was made or refused: a new object each time, so each one notifies. */
  readonly lastDownload = new Observable<{ readonly ok: boolean } | undefined>(undefined);

  /** The box on screen, if any (ui/demo-box.tsx). */
  readonly box = new Observable<DemoBoxKind | undefined>(undefined);

  /** Counts the changes, so that one made while a download is being built is not taken for downloaded. */
  private changes = 0;
  private readonly fs: ProjectFileSystem;
  private readonly documents: ProjectDocuments;
  private readonly projectName: () => string;

  /**
   * @param fs          The in-memory project.
   * @param documents   Its documents, for unsaved buffers and changes.
   * @param sampleId    The sample it was opened from.
   * @param samples     What the chooser offers.
   * @param projectName The project's current name, for the archive's.
   * @param leftOut     How many files of the visitor's zip are not in the project.
   */
  constructor(
    fs: ProjectFileSystem,
    documents: ProjectDocuments,
    sampleId: string,
    samples: readonly DemoSample[],
    projectName: () => string,
    leftOut: number,
  ) {
    this.fs = fs;
    this.documents = documents;
    this.sampleId = sampleId;
    this.samples = samples;
    this.projectName = projectName;
    this.leftOut = leftOut;
    // Any edit, and any file made or removed (a new screen, a deleted set).
    const changed = (): void => {
      this.changes += 1;
      this.edited.set(true);
    };
    documents.onDidChangeContent(changed);
    documents.files.subscribe(changed);
  }

  /**
   * @brief Every general Save in the demo: into the tab, as elsewhere, and
   *        then the box, because the tab is not a place that keeps it. With
   *        nothing changed since the last download it does nothing.
   * @param intoTab The save itself.
   */
  async save(intoTab: () => Promise<unknown>): Promise<void> {
    if (!this.edited.get() || this.box.get() !== undefined) return;
    await intoTab();
    if (this.box.get() === undefined) this.box.set('save');
  }

  /**
   * @brief The project's files, each unsaved buffer's text in place of its
   *        saved one, the generated directories left out.
   * @throws Error if the in-memory project cannot be listed or read.
   */
  async projectFiles(): Promise<Map<string, Uint8Array>> {
    const listing = await this.fs.list();
    if (!listing.ok) throw new Error(`could not list the project: ${listing.message}`);
    const encoder = new TextEncoder();
    const dirty = this.documents.dirty.get();
    const files = new Map<string, Uint8Array>();
    for (const path of listing.files) {
      const read = await this.fs.readBytes(path);
      if (!read.ok) throw new Error(`could not read ${path}: ${read.message}`);
      const text = dirty.has(path) ? this.documents.textOf(path) : undefined;
      if (text === undefined) {
        files.set(path, read.bytes);
      } else {
        const hadBom = BOM.every((byte, i) => read.bytes[i] === byte);
        const body = encoder.encode(text);
        files.set(path, hadBom ? Uint8Array.from([...BOM, ...body]) : body);
      }
    }
    for (const dir of generatedPaths(files)) {
      for (const path of [...files.keys()]) if (path.startsWith(`${dir}/`)) files.delete(path);
    }
    return files;
  }

  /**
   * @brief The project and the code `u8g2gl generate` would write for it, as
   *        one zip; nothing when the generator refuses the project, as the
   *        CLI writes nothing then.
   */
  async downloadWithGenerated(): Promise<DownloadOutcome> {
    const { changes, files, generated } = await this.generate();
    if (!generated.ok) return this.refuse(generated);
    return this.archive(archiveName(this.projectName()), files, '', changes);
  }

  /**
   * @brief The project and its generated code as a sketch the Arduino IDE
   *        opens, with the starter and what to install; nothing when the
   *        generator refuses the project.
   */
  async downloadSketch(): Promise<DownloadOutcome> {
    const { changes, files, generated } = await this.generate();
    if (!generated.ok) return this.refuse(generated);
    // Its own chunk: most visitors never ask for a sketch.
    const { sketchFiles, sketchNameOf } = await import('./sketch-zip');
    const name = sketchNameOf(archiveName(this.projectName()));
    return this.archive(name, sketchFiles(name, generated, files), '-arduino', changes);
  }

  /** @brief The project's own files, as a zip, with no generated code. */
  async downloadProject(): Promise<DownloadOutcome> {
    const changes = await this.saveIntoTab();
    return this.archive(archiveName(this.projectName()), await this.projectFiles(), '-project', changes);
  }

  // generate
  // Saves into the tab and generates. `files` is the project's own files with,
  // when the generator took it, the generated ones in its output directory.
  private async generate(): Promise<{ readonly changes: number; readonly files: Map<string, Uint8Array>; readonly generated: GenerationOutcome }> {
    const changes = await this.saveIntoTab();
    const files = await this.projectFiles();
    const generated = await generateProject(files);
    const encoder = new TextEncoder();
    if (generated.ok) for (const file of generated.files) files.set(`${generated.outputDir}/${file.path}`, encoder.encode(file.content));
    return { changes, files, generated };
  }

  // refuse
  // A download the generator refused.
  private refuse(generated: Extract<GenerationOutcome, { readonly ok: false }>): DownloadOutcome {
    this.lastDownload.set({ ok: false });
    return {
      ok: false,
      message: `Generation refused: ${generated.errors} error(s). Nothing was downloaded; see Problems.`,
      diagnostics: generated.diagnostics,
    };
  }

  // saveIntoTab
  // Saves every unsaved buffer, so that nothing says "unsaved" of work the
  // download holds. Returns the count of changes the download will hold.
  private async saveIntoTab(): Promise<number> {
    for (const path of [...this.documents.dirty.get()].sort()) await this.documents.save(path);
    return this.changes;
  }

  // archive
  // The zip of some files under one top folder, and its file name. Taking it
  // keeps the work, so the leave-page warning stands down until the next edit.
  //   top    — the folder's name, and the file name's stem
  //   files  — path and bytes, in archive order after sorting
  //   suffix — after the stem in the file name
  //   changes — the count of changes the files hold
  private archive(top: string, files: ReadonlyMap<string, Uint8Array>, suffix: string, changes: number): DownloadOutcome {
    const entries: ZipEntry[] = [...files]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([path, bytes]) => ({ path: `${top}/${path}`, bytes }));
    const bytes = writeZip(entries);
    if (changes === this.changes) this.edited.set(false);
    this.lastDownload.set({ ok: true });
    return { ok: true, fileName: `${top}${suffix}.zip`, bytes };
  }
}
