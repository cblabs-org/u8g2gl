/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/design/generate-job.ts
 * Purpose: Generate in the local designer (U-5 WO2): `POST /api/build/generate`
 *          runs what `u8g2gl generate` runs on the project the server was
 *          started with, and writes what it writes. A web page is asking a
 *          program on the author's machine to write files, so the page
 *          supplies nothing but the wish, and which edited files its author
 *          agreed to lose: no path to write, no target, no content.
 * Description: A job on the server's build queue, so it is behind the token
 *              and Host checks of every route, one runs at a time, and none
 *              runs while a test run or an editor build reads the project.
 *              The page saves first, by the conditional write route; the job
 *              then reads the disk, through the command's own load, build and
 *              writer (`build-generated.ts`, `write-generated.ts`).
 *
 *              It is stricter than the command in three ways, because a click is
 *              easier to make by mistake, or to forge, than a command is to
 *              type. It never replaces a file with no GENERATED marker. It
 *              replaces a generated file somebody has edited only when the
 *              page names that file as it is now, having asked. And the
 *              output directory, which is the project file's own words,
 *              must really be inside the project, symlinks followed, and in no
 *              directory that belongs to another tool: the page can write the
 *              project file, so those words are not trusted.
 *
 *              A refusal is a succeeded job whose result says `ok: false`: the
 *              queue's failures carry a message alone, and this has
 *              diagnostics.
 *
 * Exports:
 * - GENERATE_JOB:          The job's name
 * - GenerateJobResult:     What it did, or why it did nothing
 * - generateProject():     Generate one project
 * - registerGenerateJob(): Register the job on a build queue
 */

import type { Diagnostic } from '../../core/schema/diagnostic.js';
import { allAgreed, authorFilesRefusal, editedFilesRefusal, type EditedFile, type StoppedToAsk } from '../../core/generator/write-plan.js';
import { outputDirOf } from '../../core/schema/project-layout.js';
import { buildGenerated } from '../build-generated.js';
import { getGeneratorVersion } from '../generator-version.js';
import { loadProject } from '../load-project.js';
import { authorFilesInTheWay, editedFilesReplaced, writeGenerated, type FileChange } from '../write-generated.js';
import type { BuildQueue } from './build-queue.js';
import { DiskProject } from './disk-project.js';

/** The job name the designer posts to: `POST /api/build/generate`. */
export const GENERATE_JOB = 'generate';

/** What Generate did, as the job's record serves it. */
export type GenerateJobResult =
  | {
      readonly ok: true;
      /** The output directory, project-relative. */
      readonly outputDir: string;
      /** The target generated for: the project's first, as the command's default. */
      readonly target: string;
      /** Every output file and what happened to it, the unchanged ones included. */
      readonly changes: readonly FileChange[];
      readonly warnings: number;
    }
  | {
      readonly ok: false;
      /** Why, in a sentence that also says whether anything was written. */
      readonly message: string;
      /** The project's diagnostics, when it is they that refused it. */
      readonly diagnostics: readonly Diagnostic[];
      /**
       * The generated files somebody has edited, when it is they that stopped
       * it: sent back as `replace`, once the author agrees, they no longer do.
       */
      readonly ask?: StoppedToAsk;
    };

/**
 * @brief Generates a project into its own output directory, as
 *        `u8g2gl generate <projectRoot>` does.
 *
 * @param projectRoot      Absolute project directory.
 * @param generatorVersion The version to stamp: this CLI's.
 * @param replace          The edited files the author agreed to lose.
 * @return What was written, or why nothing was.
 */
export async function generateProject(
  projectRoot: string,
  generatorVersion: string,
  replace: readonly EditedFile[] = [],
): Promise<GenerateJobResult> {
  // --- Step 1: Load and build from the disk, exactly as the command does ---
  let loaded: ReturnType<typeof loadProject>;
  try {
    loaded = loadProject(projectRoot);
  } catch (cause) {
    return refused(`Nothing was written: ${reasonOf(cause)}`);
  }
  const { result, diagnostics, errors, warnings } = await buildGenerated(loaded, { generatorVersion });
  if (errors > 0) {
    return refused(`Generation refused: ${errors} error(s). Nothing was written; see Problems.`, diagnostics);
  }

  // --- Step 2: The output directory, inside the project and nobody else's ---
  const outputDir = outputDirOf(loaded.model.project);
  const located = new DiskProject(projectRoot).locateOutput(outputDir);
  if (!located.ok) {
    return refused(`Nothing was written: ${located.message}`);
  }

  // --- Step 3: Nothing of the author's own may be in the way, nor an edit they have not agreed to lose ---
  // From here to the end nothing awaits, so no other request can come between
  // this look and the write.
  try {
    const own = authorFilesInTheWay(located.absolute, result.files);
    if (own.length > 0) {
      return refused(authorFilesRefusal(outputDir, own));
    }
    const edited = editedFilesReplaced(located.absolute, result.files);
    if (!allAgreed(edited, replace)) {
      return { ...refused(editedFilesRefusal(outputDir, edited)), ask: { outputDir, edited } };
    }
  } catch (cause) {
    return refused(`Nothing was written: ${reasonOf(cause)}`);
  }

  // --- Step 4: Write by the command's own plan ---
  try {
    const changes = writeGenerated(located.absolute, result);
    return { ok: true, outputDir, target: result.target ?? '', changes, warnings };
  } catch (cause) {
    return refused(`Generate stopped: ${reasonOf(cause)}. Some generated files may have been written; generate again to finish.`);
  }
}

/**
 * @brief Registers the `generate` job on a design server's build queue.
 *
 * The version is read now, not at each run: it must name the code that is
 * running, and a checkout can be updated and rebuilt under a server.
 *
 * @param queue `server.builds`, whose project is the one generated.
 * @throws Error if the CLI's version cannot be read, which it never guesses.
 */
export function registerGenerateJob(queue: BuildQueue): void {
  const generatorVersion = getGeneratorVersion();
  queue.register(GENERATE_JOB, async ({ projectRoot, params }) => {
    return generateProject(projectRoot, generatorVersion, replaceOf(params));
  });
}

// replaceOf
// The edited files a request agrees to lose: `{ "replace": [{ "path", "version" }] }`,
// or no body for none. They only ever permit what the plan would do anyway.
// Anything else is refused, not ignored: a page that sends a path to write
// believes it will be used.
//   params — the request's body
function replaceOf(params: unknown): readonly EditedFile[] {
  if (params === undefined) return [];
  if (hasExactly(params, ['replace']) && Array.isArray(params.replace)) {
    const files: readonly unknown[] = params.replace;
    if (files.every(isEditedFile)) return files;
  }
  throw new Error(
    "generate takes no parameters but 'replace', the edited files to replace: it writes the project this server was started with, into its own output directory",
  );
}

// isEditedFile
// Whether a request's value is one EditedFile and nothing more.
function isEditedFile(value: unknown): value is EditedFile {
  return hasExactly(value, ['path', 'version']) && typeof value.path === 'string' && typeof value.version === 'string';
}

// hasExactly
// Whether a value is an object with these members and no other.
function hasExactly<K extends string>(value: unknown, keys: readonly K[]): value is Record<K, unknown> {
  return typeof value === 'object' && value !== null && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

// refused
// A result with nothing written, or as its message says.
function refused(message: string, diagnostics: readonly Diagnostic[] = []): Extract<GenerateJobResult, { ok: false }> {
  return { ok: false, message, diagnostics };
}

// reasonOf
// A thrown value's message.
function reasonOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}
