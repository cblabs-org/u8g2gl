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
 *              designer has no bar to put an outcome in: the status bar has
 *              it, in few words, and a refusal brings Output to the front.
 *
 * Exports:
 * - GenerateOutcome:    What Generate did
 * - refused():          An outcome with nothing written
 * - keptChanges():      The outcome when the author kept the files they had edited
 * - saveForGenerate():  Save every unsaved edit, or say why Generate must stop
 * - generatedSummary(): What was written, counted by action
 * - generatedBriefly(): The same in a few words, for the status bar
 * - logOutcome():       An outcome in Output, a line for each file changed
 * - LocalGenerate:      Generate behind `u8g2gl design`
 *
 *     - busy:           Whether one is running
 *     - outcome:        What the last one did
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
  /** Whether the author stopped it, which is no failure to show them. */
  readonly cancelled?: true;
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

/** @brief The outcome when the author chose to keep the generated files they had edited. */
export function keptChanges(): GenerateOutcome {
  return { ...refused('Generate cancelled: your changes are kept, and nothing was generated.'), cancelled: true };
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

/**
 * @brief What was written, in a few words: how many files, or that nothing changed.
 * @param outcome A success; the full counts are its message.
 */
export function generatedBriefly({ changes }: Pick<GenerateOutcome, 'changes'>): string {
  const deleted = changes.filter((change) => change.action === 'deleted').length;
  const written = changes.filter((change) => change.action === 'created' || change.action === 'updated').length;
  const parts = [
    ...(written > 0 ? [`${written} ${written === 1 ? 'file' : 'files'} written`] : []),
    ...(deleted > 0 ? [`${deleted} ${written > 0 ? '' : deleted === 1 ? 'file ' : 'files '}deleted`] : []),
  ];
  return `Generated: ${parts.length === 0 ? 'nothing changed' : parts.join(', ')}`;
}

/** @brief Puts an outcome in Output: each file changed, each diagnostic, then the sentence. */
export function logOutcome(log: (line: string) => void, outcome: GenerateOutcome): void {
  for (const change of outcome.changes) if (change.action !== 'unchanged') log(`${change.action} ${outcome.outputDir}/${change.path}`);
  for (const { file, line, column, severity, message } of outcome.diagnostics) log(`${file}:${line}:${column}: ${severity}: ${message}`);
  log(outcome.message);
}

/** What Generate needs of the workspace. */
type GeneratingWorkspace = Pick<Workspace, 'documents' | 'saveAll' | 'log' | 'showOutput' | 'replaceGuard'>;

/** Generate behind `u8g2gl design`: one at a time, and never lost without a word. */
export class LocalGenerate {
  /** Whether one is running; the button and the menu's entry are disabled while it is. */
  readonly busy = new Observable(false);
  /** What the last one did; undefined before the first, and while one is running. */
  readonly outcome = new Observable<GenerateOutcome | undefined>(undefined);

  private readonly workspace: GeneratingWorkspace;
  private readonly generator: ProjectGenerator;

  /**
   * @param workspace The project's workspace, on the server's file system.
   * @param generator The server's Generate.
   */
  constructor(workspace: GeneratingWorkspace, generator: ProjectGenerator) {
    this.workspace = workspace;
    this.generator = generator;
  }

  /** @brief Saves, generates, and says what happened, in Output and as `outcome`. Does nothing while one is running. */
  async run(): Promise<void> {
    if (this.busy.get()) return;
    this.busy.set(true);
    this.outcome.set(undefined);
    let outcome: GenerateOutcome;
    try {
      outcome = await this.generate();
    } catch (error) {
      // The server went away or refused: it may have written, so nothing is claimed.
      outcome = refused(`Generate stopped: ${error instanceof Error ? error.message : String(error)}`);
    }
    logOutcome((line) => this.workspace.log(line), outcome);
    this.busy.set(false);
    this.outcome.set(outcome);
    if (!outcome.ok && outcome.cancelled === undefined) this.workspace.showOutput();
  }

  // generate
  // One run, from the save to the server's answer.
  private async generate(): Promise<GenerateOutcome> {
    const stopped = await saveForGenerate(this.workspace, 'on disk');
    if (stopped !== undefined) return refused(stopped);
    const waiting = (): void => this.workspace.log('Generate is waiting for the build that is running…');
    const result = await this.workspace.replaceGuard.replacing(async (agreed) => {
      const answer = await this.generator.generate(agreed, waiting);
      return answer.ok ? answer : (answer.ask ?? answer);
    });
    if (result === undefined) return keptChanges();
    if (!result.ok) return refused(result.message, result.diagnostics);
    const { outputDir, target, changes, warnings } = result;
    return { ok: true, message: generatedSummary(`${outputDir}/ for target '${target}'`, changes, warnings), changes, outputDir, diagnostics: [] };
  }
}
