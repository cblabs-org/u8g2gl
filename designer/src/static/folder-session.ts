/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/static/folder-session.ts
 * Purpose: A project open from a folder on the author's computer (H-1 B1,
 *          hosting_design §7): following what other programs do to it, asking
 *          again for a permission that was withdrawn, and Generate, which
 *          writes the C++ `u8g2gl generate` writes, where it writes it.
 * Description: Generate asks the documents first whether every unsaved edit
 *              can be saved. One that cannot, because its file changed on
 *              disk, stops everything before anything is written. Then it
 *              saves, reads the project back from the folder as the CLI
 *              would, generates, and hands the files to the folder's
 *              `writeOutput()`, which follows the CLI's own write plan. A
 *              project the generator refuses writes nothing, and a generated
 *              file the author has edited is replaced only once they agree.
 *
 *              Only what the generator reads is read: an author's folder can
 *              hold a build tree of any size beside the project.
 *
 * Exports:
 * - FolderSession:     The session
 *
 *     - name:          The folder chosen
 *     - within:        Where the project is in it
 *     - problem:       Why the folder cannot be used, while it cannot
 *     - start():       Follow the folder
 *     - reconnect():   Ask for the folder again
 *     - generate():    Save, generate, write
 */

import type { DirectoryProjectFileSystem, FolderProblem } from '@u8g2gl/core/project-fs/directory-project-file-system.js';
import type { EditedFile, StoppedToAsk } from '@u8g2gl/core/generator/write-plan.js';
import { PROJECT_FILE } from '@u8g2gl/core/project-fs/project-folder.js';
import { GLOBALS_PATH } from '../forms/globals-file';
import { generatedSummary, keptChanges, refused, saveForGenerate, type GenerateOutcome } from '../project/generate';
import { Observable } from '../state/observable';
import type { Workspace } from '../workspace';
import { assetPaths, generateProject } from './demo-generate';
import { allowFolder, type OpenedFolder } from './open-folder';

/** Whether the generator reads a file's content, declared assets apart. */
const READ_BY_GENERATOR = /^(?:u8g2gl\.xml|globals\.xml|(?:screens|widgets)\/.*)$/;

/** A project in a folder, once the workspace is up. */
export class FolderSession {
  /** The folder the author chose, by name: the browser never tells its path. */
  readonly name: string;
  /** Where the project is in it: `''`, or `src/u8g2gl`. */
  readonly within: string;
  /** What to do next, in a project made just now. */
  readonly nextStep: string | undefined;
  /** Why the folder cannot be used, while it cannot. */
  readonly problem: Observable<FolderProblem | undefined>;

  private readonly folder: OpenedFolder;
  private readonly fs: DirectoryProjectFileSystem;
  private readonly workspace: Workspace;

  /**
   * @param folder    The folder, opened.
   * @param workspace The workspace on its file system.
   */
  constructor(folder: OpenedFolder, workspace: Workspace) {
    this.folder = folder;
    this.fs = folder.fs;
    this.workspace = workspace;
    this.name = folder.chosen.name;
    this.within = folder.within;
    this.nextStep = folder.nextStep;
    this.problem = new Observable(this.fs.problem);
    this.fs.onProblemChange((problem) => {
      this.problem.set(problem);
      if (problem !== undefined) workspace.log(problem.message);
    });
  }

  /**
   * @brief Follows the folder for the page's life: by the browser's observer,
   *        or by looking again each time the author comes back to the page.
   */
  async start(): Promise<void> {
    const documents = this.workspace.documents;
    // git can bring a newer schema, or take it away, while the project is open.
    documents.onDidChangeOnDisk((path) => {
      if (path !== PROJECT_FILE) return;
      this.fs.readOnlyReason().then((reason) => documents.readOnly.set(reason), () => undefined);
    });
    const look = (): void => {
      if (document.visibilityState === 'visible' && !this.fs.observing) void this.fs.rescan();
    };
    window.addEventListener('focus', look);
    document.addEventListener('visibilitychange', look);
    await this.fs.follow();
  }

  /**
   * @brief Asks for the folder again, from a click, and catches up with it.
   * @return Why it still cannot be used, or undefined when it can.
   */
  async reconnect(): Promise<string | undefined> {
    const allowed = await allowFolder(this.folder.chosen);
    if (!allowed.ok) return allowed.message;
    if (this.fs.observing) await this.fs.rescan();
    else await this.fs.follow();
    return this.fs.problem?.message;
  }

  /** @brief Saves every unsaved edit, generates, and writes the result into the folder. */
  async generate(): Promise<GenerateOutcome> {
    const readOnly = this.workspace.documents.readOnly.get();
    if (readOnly !== undefined) return refused(readOnly);

    // --- Step 1: Save, but only if every edit can be ---
    const stopped = await saveForGenerate(this.workspace, 'in the folder');
    if (stopped !== undefined) return refused(stopped);

    // --- Step 2: Generate and write, asking before an edited file is replaced ---
    return (await this.workspace.replaceGuard.replacing((agreed) => this.generateAndWrite(agreed))) ?? keptChanges();
  }

  // generateAndWrite
  // One Generate from what is in the folder now, or what stopped it to ask.
  //   agreed — the edited files the author agreed to lose
  private async generateAndWrite(agreed: readonly EditedFile[]): Promise<GenerateOutcome | StoppedToAsk> {
    // --- Step 1: Generate from the folder's own files, as the CLI does ---
    const generated = await generateProject(await this.generatorFiles());
    if (!generated.ok) {
      return refused(`Generation refused: ${generated.errors} error(s). Nothing was written; see Problems.`, generated.diagnostics);
    }

    // --- Step 2: Write by the CLI's plan ---
    const { outputDir } = generated;
    const written = await this.fs.writeOutput(outputDir, generated.files, agreed);
    if (written.ok) return { ok: true, message: generatedSummary(`${outputDir}/`, written.changes, generated.warnings), changes: written.changes, outputDir, diagnostics: [] };
    if (written.edited !== undefined) return { outputDir, edited: written.edited };
    const done = written.changes.filter((change) => change.action !== 'unchanged').length;
    const partial = done === 0 ? '' : ` ${done} generated file(s) had been written before that; generate again to finish.`;
    return { ...refused(`Generate stopped. ${written.message}${partial}`), changes: written.changes, outputDir };
  }

  // generatorFiles
  // What the generator reads, from the folder: the project's XML and widgets,
  // and each declared asset. Every other file is there by name alone, with no
  // content, for the licence file a <bdf> needs beside it.
  private async generatorFiles(): Promise<Map<string, Uint8Array>> {
    const listing = await this.fs.list();
    if (!listing.ok) throw new Error(listing.message);
    const files = new Map<string, Uint8Array>(listing.files.map((path) => [path, new Uint8Array()]));
    const read = async (path: string): Promise<void> => {
      const result = await this.fs.readBytes(path);
      if (result.ok) files.set(path, result.bytes);
      // Not there is the generator's to report; anything else would be a wrong result.
      else if (result.code === 'not-found') files.delete(path);
      else throw new Error(result.message);
    };
    for (const path of listing.files) if (READ_BY_GENERATOR.test(path)) await read(path);
    const globals = files.get(GLOBALS_PATH);
    if (globals !== undefined) for (const path of assetPaths(new TextDecoder().decode(globals))) await read(path);
    return files;
  }
}
