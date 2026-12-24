/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/check-tutorial-anchors.mjs
 * Purpose: Holds the tutorials to the scenarios they are written from (D-1
 *          PLAN, principle 2: "Tutorials are the scenarios"). A tutorial step
 *          exists only where a scenario step does, and its screenshot is the
 *          one that scenario's run took, so a tutorial cannot describe a step
 *          the tests no longer take, and a scenario cannot gain a step its
 *          tutorial leaves out. This check is what makes that true both ways.
 * Description: A scenario marks a step a tutorial illustrates with
 *              `tutorialShot(scenario, '<anchor>')` (designer/e2e/support/
 *              scenario-steps.ts); a tutorial (`docs/tutorials/*.md`, not its
 *              README) marks each step `<!-- step: <scenario>/<anchor> -->`.
 *              Findings, each printed as `file:line: reason`, exit 1 on any:
 *              1. In a scenario: an anchor id that is not a string literal, is
 *                 not lowercase words and digits joined by hyphens, or is
 *                 anchored twice; a scenario with anchors whose `initProject`
 *                 name is not its file's, since the name is its image folder.
 *              2. In a tutorial: a malformed marker; a marker naming a
 *                 scenario or an anchor that does not exist; a marker used
 *                 twice; a marker whose shot
 *                 (`docs/tutorials/img/<scenario>/<nn>-<anchor>.png`) is not
 *                 there.
 *              3. Both ways: once any tutorial marks a step of a scenario,
 *                 every anchor in that scenario must be marked.
 *              4. In the images: a file in a scenario's image folder that is
 *                 no anchor's shot or vignette, left behind by a renamed or
 *                 removed anchor; or a vignette no tutorial shows, which a
 *                 shot run keeps only under `U8G2GL_TUTORIAL_VIGNETTES=all`.
 *              5. Vignettes (D-1 WO5): a tutorial's reference to
 *                 `img/<scenario>/<anchor>.v<N>.png` must name a vignette the
 *                 scenario's run wrote, of an anchor it has, and sit in that
 *                 anchor's step (after its marker, before the next).
 *                 Which vignettes a run takes depends on the steps it takes,
 *                 so the folder is the record: the run removes an anchor's
 *                 old ones and writes those the tutorials reference.
 *              With no tutorials and no images, as before D-1 WO4, it passes.
 *              `nn` is an anchor's place in its scenario from 01, read in the
 *              file's order, which is the run's: anchors are literal calls in
 *              the test's body, never in a loop or a helper.
 *              Usage: node scripts/check-tutorial-anchors.mjs
 *
 * Exports:
 * - anchorsOf():       A scenario file's anchors, in order, and its own findings
 * - markersOf():       A tutorial's step markers, and its malformed ones
 * - shotFile():        The image file an anchor's shot is saved as
 * - vignettesOf():     A tutorial's references to step vignettes
 * - checkAnchors():    Every finding, given the scenarios, tutorials and images
 * - readTree():        The scenarios, tutorials and images in the working tree
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The repository root. */
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** Where the scenarios live, and what a scenario file is called. */
const SCENARIOS = join(REPO, 'designer', 'e2e', 'scenarios');
const SCENARIO_FILE = /^(.+)\.scenario\.ts$/;
/** Where the tutorials and their images live. */
const TUTORIALS = join(REPO, 'docs', 'tutorials');
const IMAGES = join(TUTORIALS, 'img');

/** An anchor id: lowercase words and digits joined by hyphens (as scenario-steps.ts requires). */
const ANCHOR_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** A call that anchors a step, up to its second argument. */
const ANCHOR_CALL = /\btutorialShot\s*\(\s*[^,()]+,\s*/g;
/** A string literal at the start of a text. */
const LITERAL = /^(['"])([^'"\n]*)\1/;
/** The scenario's name, as initProject is given it. */
const INIT_NAME = /\binitProject\s*\(\s*[^,()]+,\s*(['"])([^'"\n]*)\1/;
/** Anything that starts a step marker, well-formed or not. */
const MARKER_START = /<!--\s*step\b/g;
/** A well-formed step marker, at the start of a text. */
const MARKER = /^<!--\s*step:\s*([a-z0-9-]+)\/([a-z0-9-]+)\s*-->/;
/** A reference to a step vignette in a tutorial: `img/<scenario>/<anchor>.v<N>.png`. */
const VIGNETTE_REF = /img\/([a-z0-9-]+)\/([a-z0-9]+(?:-[a-z0-9]+)*)\.v([1-9][0-9]*)\.png/g;
/** A vignette's file in a scenario's image folder: `<anchor>.v<N>.png`. */
const VIGNETTE_FILE = /^([a-z0-9]+(?:-[a-z0-9]+)*)\.v[1-9][0-9]*\.png$/;

// lineOf
// The 1-based line of an offset in a text.
function lineOf(text, offset) {
  return text.slice(0, offset).split('\n').length;
}

/**
 * @brief A scenario file's anchors, in the order they are taken, and the
 *        findings in the file itself: a non-literal or malformed id, a
 *        duplicate, an initProject name that is not the scenario's.
 *
 * @param text The scenario file's text.
 * @param name The scenario's name: its file's, before `.scenario.ts`.
 * @return `anchors`, each `{ id, line }`, and `findings`, each `{ line, reason }`.
 */
export function anchorsOf(text, name) {
  const anchors = [];
  const findings = [];
  for (const match of text.matchAll(ANCHOR_CALL)) {
    const at = (match.index ?? 0) + match[0].length;
    const line = lineOf(text, match.index ?? 0);
    const literal = LITERAL.exec(text.slice(at));
    if (literal === null) {
      findings.push({ line, reason: 'an anchor id must be a string literal, so a tutorial can be checked against it' });
      continue;
    }
    const id = literal[2];
    if (!ANCHOR_ID.test(id)) findings.push({ line, reason: `'${id}' is not an anchor id (lowercase words and digits joined by hyphens)` });
    else if (anchors.some((a) => a.id === id)) findings.push({ line, reason: `'${id}' is anchored twice; anchor ids are unique per scenario` });
    else anchors.push({ id, line });
  }
  const init = INIT_NAME.exec(text);
  if (anchors.length > 0 && init !== null && init[2] !== name) {
    findings.push({
      line: lineOf(text, init.index),
      reason: `initProject names the scenario '${init[2]}', but its file names it '${name}': its shots are saved under the first, its tutorial markers name the second`,
    });
  }
  return { anchors, findings };
}

/**
 * @brief A tutorial's step markers, in order, and its malformed ones.
 *
 * @param text The tutorial's Markdown.
 * @return `markers`, each `{ scenario, anchor, line }`, and `findings`, each `{ line, reason }`.
 */
export function markersOf(text) {
  const markers = [];
  const findings = [];
  for (const match of text.matchAll(MARKER_START)) {
    const line = lineOf(text, match.index ?? 0);
    const marker = MARKER.exec(text.slice(match.index ?? 0));
    if (marker === null) findings.push({ line, reason: 'a step marker is written <!-- step: <scenario>/<anchor> -->' });
    else markers.push({ scenario: marker[1], anchor: marker[2], line });
  }
  return { markers, findings };
}

/**
 * @brief A tutorial's references to step vignettes, in order.
 *
 * @param text The tutorial's Markdown.
 * @return Each `{ scenario, anchor, file, line }`, once per line; `file` as it is in the image folder.
 */
export function vignettesOf(text) {
  // A vignette is shown as an image wrapped in a link to itself, so a line
  // names its file twice: it is one reference.
  const refs = [];
  for (const match of text.matchAll(VIGNETTE_REF)) {
    const ref = { scenario: match[1], anchor: match[2], file: `${match[2]}.v${match[3]}.png`, line: lineOf(text, match.index ?? 0) };
    if (!refs.some((r) => r.line === ref.line && r.scenario === ref.scenario && r.file === ref.file)) refs.push(ref);
  }
  return refs;
}

/**
 * @brief The file an anchor's shot is saved as in its scenario's image
 *        folder: `<nn>-<anchor>.png`, `nn` its place from 01.
 *
 * @param index  The anchor's 0-based place among its scenario's anchors.
 * @param anchor The anchor's id.
 */
export function shotFile(index, anchor) {
  return `${String(index + 1).padStart(2, '0')}-${anchor}.png`;
}

/**
 * @brief Every finding, as `file:line: reason`, sorted.
 *
 * @param scenarios Each scenario's file text, by scenario name.
 * @param tutorials Each tutorial's Markdown, by its path from the repository root.
 * @param images    The file names in each scenario's image folder, by scenario name.
 * @param paths     Display paths: `scenario(name)` and `images(name)`, for the findings.
 * @return The findings; empty when tutorials and scenarios agree.
 */
export function checkAnchors(scenarios, tutorials, images = new Map(), paths = DEFAULT_PATHS) {
  const out = [];

  // --- Step 1: Each scenario's anchors, and the findings in its own file ---
  const anchors = new Map();
  for (const [name, text] of [...scenarios].sort(([a], [b]) => a.localeCompare(b))) {
    const parsed = anchorsOf(text, name);
    anchors.set(name, parsed.anchors);
    for (const { line, reason } of parsed.findings) out.push(`${paths.scenario(name)}:${line}: ${reason}`);
  }

  // --- Step 2: Each marker names an anchor that exists, once, whose shot is there ---
  const marked = new Map();
  for (const [file, text] of [...tutorials].sort(([a], [b]) => a.localeCompare(b))) {
    const parsed = markersOf(text);
    for (const { line, reason } of parsed.findings) out.push(`${file}:${line}: ${reason}`);
    for (const { scenario, anchor, line } of parsed.markers) {
      const step = `${scenario}/${anchor}`;
      const ofScenario = anchors.get(scenario);
      if (ofScenario === undefined) {
        out.push(`${file}:${line}: ${step}: there is no scenario '${scenario}' (${paths.scenario(scenario)})`);
        continue;
      }
      const index = ofScenario.findIndex((a) => a.id === anchor);
      if (index < 0) {
        out.push(`${file}:${line}: ${step}: the ${scenario} scenario has no anchor '${anchor}': a tutorial step exists only where a scenario step does`);
        continue;
      }
      const seen = marked.get(step);
      if (seen !== undefined) {
        out.push(`${file}:${line}: ${step} is marked twice (first at ${seen}): each scenario step is one tutorial step`);
        continue;
      }
      marked.set(step, `${file}:${line}`);
      if (!(images.get(scenario) ?? []).includes(shotFile(index, anchor))) {
        out.push(`${file}:${line}: ${step}: its shot ${paths.images(scenario)}/${shotFile(index, anchor)} is not there (docs/tutorials/README.md, "Regenerating the shots")`);
      }
    }
  }

  // --- Step 3: Once a scenario has a tutorial, every anchor of it is marked ---
  const tutored = new Set([...marked.keys()].map((step) => step.split('/')[0]));
  for (const scenario of [...tutored].sort()) {
    for (const { id, line } of anchors.get(scenario) ?? []) {
      if (!marked.has(`${scenario}/${id}`)) {
        out.push(`${paths.scenario(scenario)}:${line}: anchor '${id}' is in no tutorial, but the ${scenario} scenario has one: mark it <!-- step: ${scenario}/${id} -->`);
      }
    }
  }

  // --- Step 4: Every image is some anchor's shot, or a vignette a tutorial shows ---
  const shown = new Set([...tutorials.values()].flatMap((text) => vignettesOf(text).map((ref) => `${ref.scenario}/${ref.file}`)));
  for (const [scenario, files] of [...images].sort(([a], [b]) => a.localeCompare(b))) {
    const ids = (anchors.get(scenario) ?? []).map((a) => a.id);
    const expected = new Set(ids.map((id, index) => shotFile(index, id)));
    for (const file of [...files].sort()) {
      const vignette = VIGNETTE_FILE.exec(file);
      if (expected.has(file)) continue;
      if (vignette === null || !ids.includes(vignette[1])) {
        out.push(`${paths.images(scenario)}/${file}: no anchor of the ${scenario} scenario saves this file: remove it, or regenerate the shots`);
      } else if (!shown.has(`${scenario}/${file}`)) {
        out.push(`${paths.images(scenario)}/${file}: no tutorial shows this vignette: regenerate the shots without U8G2GL_TUTORIAL_VIGNETTES=all, which keeps only the ones shown`);
      }
    }
  }

  // --- Step 5: Every vignette a tutorial shows is one its run wrote, in its anchor's step ---
  for (const [file, text] of [...tutorials].sort(([a], [b]) => a.localeCompare(b))) {
    const steps = markersOf(text).markers;
    for (const ref of vignettesOf(text)) {
      const shown = `${paths.images(ref.scenario)}/${ref.file}`;
      if (!(anchors.get(ref.scenario) ?? []).some((a) => a.id === ref.anchor)) {
        out.push(`${file}:${ref.line}: ${shown}: the ${ref.scenario} scenario has no anchor '${ref.anchor}'`);
        continue;
      }
      if (!(images.get(ref.scenario) ?? []).includes(ref.file)) {
        out.push(`${file}:${ref.line}: ${shown} is not a vignette the ${ref.scenario} scenario's run wrote (docs/tutorials/README.md, "Regenerating the shots")`);
        continue;
      }
      const step = steps.filter((m) => m.line <= ref.line).at(-1);
      if (step === undefined || step.scenario !== ref.scenario || step.anchor !== ref.anchor) {
        const where = step === undefined ? 'before any step' : `in step ${step.scenario}/${step.anchor}`;
        out.push(`${file}:${ref.line}: ${shown} is ${where}: a vignette belongs to the step of its anchor, ${ref.scenario}/${ref.anchor}`);
      }
    }
  }
  return out;
}

/** The display paths of the working tree, from the repository root. */
const DEFAULT_PATHS = {
  scenario: (name) => `designer/e2e/scenarios/${name}.scenario.ts`,
  images: (name) => `docs/tutorials/img/${name}`,
};

/**
 * @brief The scenarios, tutorials and images in the working tree, as
 *        {@link checkAnchors} takes them. The tutorials' README describes the
 *        markers and is not a tutorial.
 */
export function readTree() {
  const scenarios = new Map();
  for (const file of existsSync(SCENARIOS) ? readdirSync(SCENARIOS).sort() : []) {
    const match = SCENARIO_FILE.exec(file);
    if (match !== null) scenarios.set(match[1], readFileSync(join(SCENARIOS, file), 'utf8'));
  }
  const tutorials = new Map();
  for (const file of existsSync(TUTORIALS) ? readdirSync(TUTORIALS).sort() : []) {
    if (file.endsWith('.md') && file !== 'README.md') tutorials.set(`docs/tutorials/${file}`, readFileSync(join(TUTORIALS, file), 'utf8'));
  }
  const images = new Map();
  for (const name of existsSync(IMAGES) ? readdirSync(IMAGES).sort() : []) {
    const dir = join(IMAGES, name);
    if (statSync(dir).isDirectory()) images.set(name, readdirSync(dir).filter((file) => !file.startsWith('.')).sort());
  }
  return { scenarios, tutorials, images };
}

// main
// Checks the working tree; exit 1 on any finding.
function main() {
  const { scenarios, tutorials, images } = readTree();
  const findings = checkAnchors(scenarios, tutorials, images);
  if (findings.length > 0) {
    console.error('Tutorials and scenarios must pair step for step (docs/tutorials/README.md):');
    for (const finding of findings) console.error(`  ${finding}`);
    process.exit(1);
  }
  const anchors = [...scenarios.values()].reduce((sum, text) => sum + anchorsOf(text, '').anchors.length, 0);
  console.log(`check-tutorial-anchors: ${tutorials.size} tutorial(s) and ${scenarios.size} scenarios (${anchors} anchors) pair step for step.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
