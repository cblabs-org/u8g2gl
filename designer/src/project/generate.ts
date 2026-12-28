/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/project/generate.ts
 * Purpose: Generate, as the author meets it wherever the project is: it saves
 *          first, stops before any write when an edit cannot be saved, and
 *          says in Output what became of each file, or why there is nothing.
 *          Then the local designer's own Generate (U-5 WO2), which asks the
 *          design server to do what `u8g2gl generate` does.
 * Description: A project in a folder generates in the page
 *              (`static/folder-session.ts`); behind `u8g2gl design` the server
 *              does it, from the disk, so only the asking is here. The local
 *              designer has no bar to put an outcome in, so every outcome
 *              brings Output to the front.
 *
 * Exports:
 * - GenerateOutcome:    What Generate did
 * - refused():          An outcome with nothing written
 * - saveForGenerate():  Save every unsaved edit, or say why Generate must stop
 * - generatedSummary(): What was written, counted by action
 * - logOutcome():       An outcome in Output, a line for each file changed
 * - LocalGenerate:      Generate behind `u8g2gl design`
 *
 *     - busy:           Whether one is running
 *     - run():          Save, ask the server, and say what it did
 */

import type { FileChange } from '@u8g2gl/core/generator/write-plan.js';
import type { Diagnostic } from '@u8g2gl/core/schema/diagnostic.js';
import type { ProjectGenerator } from '../host/designer-host';
import { Observable } from '../state/observable';
import type { Workspace } from '../workspace';

/** What Generate did: every output file and its action, or why it stopped. */
export interface GenerateOutcome {
  readonly ok: boolean;
  readonly message: string;
  /** Written or found right, output-relative; on a failure, what was done before it. */
  readonly changes: readonly FileChange[];
  /** The output directory; empty when it was not reached. */
  readonly outputDir: string;
  /** Why the generator refused, if it did. */
  readonly diagnostics: readonly Diagnostic[];
}

/** @brief An outcome with nothing written. */
export function refused(message: string, diagnostics: readonly Diagnostic[] = []): GenerateOutcome {
  return { ok: false, message, changes: [], outputDir: '', diagnostics };
}

/**
 * @brief Saves every unsaved edit, but only if every one of them can be.
 *
 * @param workspace The project's workspace.
 * @param where     Where its files are, as the author knows it: "in the folder".
 * @return Why Generate must stop, or undefined when the disk holds what the author sees.
 */
export async function saveForGenerate(workspace: Pick<Workspace, 'documents' | 'saveAll'>, where: string): Promise<string | undefined> {
  const blocked = await workspace.documents.unsavedConflicts();
  if (blocked.length > 0) {
    return (
      `Nothing was written: ${blocked.join(', ')} changed or was deleted ${where} while you were editing. ` +
      'Open it and choose which version to keep, or save it, then generate again.'
    );
  }
  const unsaved = [...(await workspace.saveAll())].filter(([, outcome]) => outcome !== 'saved' && outcome !== 'unchanged');
  return unsaved.length === 0 ? undefined : `Nothing was generated: ${unsaved.map(([path]) => path).join(', ')} could not be saved; see Output.`;
}

/**
 * @brief What was written, counted by action.
 * @param into The output directory, and whatever else says which run this was.
 */
export function generatedSummary(into: string, changes: readonly FileChange[], warnings: number): string {
  const count = (action: FileChange['action']): string => `${changes.filter((change) => change.action === action).length} ${action}`;
  const tail = warnings === 0 ? '' : ` ${warnings} warning(s); see Problems.`;
  return `Generated into ${into}: ${count('created')}, ${count('updated')}, ${count('unchanged')}, ${count('deleted')}.${tail}`;
}

/** @brief Puts an outcome in Output: each file changed, each diagnostic, then the sentence. */
export function logOutcome(log: (line: string) => void, outcome: GenerateOutcome): void {
  for (const change of outcome.changes) if (change.action !== 'unchanged') log(`${change.action} ${outcome.outputDir}/${change.path}`);
  for (const { file, line, column, severity, message } of outcome.diagnostics) log(`${file}:${line}:${column}: ${severity}: ${message}`);
  log(outcome.message);
}

/** Generate behind `u8g2gl design`: one at a time, and never lost without a word. */
export class LocalGenerate {
  /** Whether one is running; the menu's entry is disabled while it is. */
  readonly busy = new Observable(false);

  private readonly workspace: Pick<Workspace, 'documents' | 'saveAll' | 'log' | 'showOutput'>;
  private readonly generator: ProjectGenerator;

  /**
   * @param workspace The project's workspace, on the server's file system.
   * @param generator The server's Generate.
   */
  constructor(workspace: Pick<Workspace, 'documents' | 'saveAll' | 'log' | 'showOutput'>, generator: ProjectGenerator) {
    this.workspace = workspace;
    this.generator = generator;
  }

  /** @brief Saves, generates, and says in Output what happened. Does nothing while one is running. */
  async run(): Promise<void> {
    if (this.busy.get()) return;
    this.busy.set(true);
    try {
      logOutcome((line) => this.workspace.log(line), await this.generate());
    } catch (error) {
      // The server went away or refused: it may have written, so nothing is claimed.
      this.workspace.log(`Generate stopped: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.busy.set(false);
      this.workspace.showOutput();
    }
  }

  // generate
  // One run, from the save to the server's answer.
  private async generate(): Promise<GenerateOutcome> {
    const stopped = await saveForGenerate(this.workspace, 'on disk');
    if (stopped !== undefined) return refused(stopped);
    const result = await this.generator.generate(() => this.workspace.log('Generate is waiting for the build that is running…'));
    if (!result.ok) return refused(result.message, result.diagnostics);
    const { outputDir, target, changes, warnings } = result;
    return { ok: true, message: generatedSummary(`${outputDir}/ for target '${target}'`, changes, warnings), changes, outputDir, diagnostics: [] };
  }
}
