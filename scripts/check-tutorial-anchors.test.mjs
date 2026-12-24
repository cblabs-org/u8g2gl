/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/check-tutorial-anchors.test.mjs
 * Purpose: Proves scripts/check-tutorial-anchors.mjs catches every way a
 *          tutorial and its scenario can stop pairing, and passes when they
 *          pair: a check is only worth having if each finding is known to
 *          fire, so every finding has its own case.
 * Description: The cases run checkAnchors() over planted scenarios, tutorials
 *              and image folders held in memory, so no file is written. The
 *              last runs the script on the working tree, which passes with
 *              no tutorials (as before D-1 WO4) and must keep passing after.
 *              Usage: node --test scripts/check-tutorial-anchors.test.mjs
 */

import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { anchorsOf, checkAnchors, markersOf, shotFile, vignettesOf } from './check-tutorial-anchors.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** A scenario file whose test body anchors the given ids, in order. */
function scenarioText(name, ids) {
  return [
    "import { test } from '@playwright/test';",
    "import { initProject, tutorialShot } from '../support/scenario-steps';",
    "test('x', async ({ page }) => {",
    `  const scenario = await initProject(page, '${name}');`,
    ...ids.map((id) => `  await tutorialShot(scenario, '${id}', { region: 'canvas' });`),
    '});',
    '',
  ].join('\n');
}

/** A tutorial marking the given steps, one per section. */
function tutorialText(steps) {
  return ['# A tutorial', '', ...steps.flatMap((step) => [`<!-- step: ${step} -->`, `## ${step}`, '']), ''].join('\n');
}

/** The image folder a run of the scenario writes: one shot per anchor. */
function shots(ids) {
  return ids.map((id, index) => shotFile(index, id));
}

const SMOKE = ['init', 'add-label', 'generate'];

/** Runs the check over a planted tree; the findings. */
function check({ scenarios = { smoke: scenarioText('smoke', SMOKE) }, tutorials = {}, images = {} } = {}) {
  return checkAnchors(new Map(Object.entries(scenarios)), new Map(Object.entries(tutorials)), new Map(Object.entries(images)));
}

/** Asserts exactly one finding, matching the pattern. */
function assertOne(findings, pattern) {
  assert.equal(findings.length, 1, `expected one finding, got ${JSON.stringify(findings, null, 2)}`);
  assert.match(findings[0], pattern);
}

describe('check-tutorial-anchors passes', () => {
  test('with scenarios and no tutorials (today, before D-1 WO4)', () => {
    assert.deepEqual(check(), []);
  });

  test('with a tutorial marking every anchor, its shots there', () => {
    assert.deepEqual(check({ tutorials: { 'docs/tutorials/01.md': tutorialText(SMOKE.map((id) => `smoke/${id}`)) }, images: { smoke: shots(SMOKE) } }), []);
  });

  test('with one scenario tutored and another not', () => {
    const scenarios = { smoke: scenarioText('smoke', SMOKE), departures: scenarioText('departures', ['header']) };
    assert.deepEqual(check({ scenarios, tutorials: { 'docs/tutorials/01.md': tutorialText(SMOKE.map((id) => `smoke/${id}`)) }, images: { smoke: shots(SMOKE) } }), []);
  });

  test('anchors read in order, numbered from 01', () => {
    assert.deepEqual(
      anchorsOf(scenarioText('smoke', SMOKE), 'smoke').anchors.map((a) => a.id),
      SMOKE,
    );
    assert.deepEqual(shots(SMOKE), ['01-init.png', '02-add-label.png', '03-generate.png']);
  });
});

describe('check-tutorial-anchors fails', () => {
  test('a marker naming an anchor the scenario does not have', () => {
    const tutorial = tutorialText([...SMOKE.map((id) => `smoke/${id}`), 'smoke/declare-subject']);
    assertOne(check({ tutorials: { 'docs/tutorials/01.md': tutorial }, images: { smoke: shots(SMOKE) } }), /docs\/tutorials\/01\.md:\d+: smoke\/declare-subject: the smoke scenario has no anchor 'declare-subject'/);
  });

  test('a marker naming a scenario that does not exist', () => {
    assertOne(check({ tutorials: { 'docs/tutorials/09.md': tutorialText(['menus/init']) } }), /docs\/tutorials\/09\.md:\d+: menus\/init: there is no scenario 'menus'/);
  });

  test('an anchor missing from the scenario’s tutorial', () => {
    const tutorial = tutorialText(['smoke/init', 'smoke/generate']);
    assertOne(check({ tutorials: { 'docs/tutorials/01.md': tutorial }, images: { smoke: shots(SMOKE) } }), /designer\/e2e\/scenarios\/smoke\.scenario\.ts:\d+: anchor 'add-label' is in no tutorial/);
  });

  test('a scenario step marked twice', () => {
    const tutorial = tutorialText([...SMOKE.map((id) => `smoke/${id}`), 'smoke/init']);
    assertOne(check({ tutorials: { 'docs/tutorials/01.md': tutorial }, images: { smoke: shots(SMOKE) } }), /smoke\/init is marked twice/);
  });

  test('a malformed marker', () => {
    const tutorial = `${tutorialText(SMOKE.map((id) => `smoke/${id}`))}<!-- step smoke/init -->\n`;
    assertOne(check({ tutorials: { 'docs/tutorials/01.md': tutorial }, images: { smoke: shots(SMOKE) } }), /a step marker is written <!-- step: <scenario>\/<anchor> -->/);
  });

  test('a marked step whose shot is not there', () => {
    const tutorial = tutorialText(SMOKE.map((id) => `smoke/${id}`));
    assertOne(check({ tutorials: { 'docs/tutorials/01.md': tutorial }, images: { smoke: shots(SMOKE).slice(0, 2) } }), /smoke\/generate: its shot docs\/tutorials\/img\/smoke\/03-generate\.png is not there/);
  });

  test('an image no anchor saves, left by a renamed anchor', () => {
    assertOne(check({ images: { smoke: [...shots(SMOKE), '02-drop-label.png'] } }), /docs\/tutorials\/img\/smoke\/02-drop-label\.png: no anchor of the smoke scenario saves this file/);
  });

  test('an anchor anchored twice in a scenario', () => {
    assertOne(check({ scenarios: { smoke: scenarioText('smoke', ['init', 'init']) } }), /smoke\.scenario\.ts:\d+: 'init' is anchored twice/);
  });

  test('an anchor id that is not lowercase and hyphenated', () => {
    assertOne(check({ scenarios: { smoke: scenarioText('smoke', ['Add_Label']) } }), /'Add_Label' is not an anchor id/);
  });

  test('an anchor id that is not a string literal', () => {
    const text = scenarioText('smoke', []).replace('});', '  await tutorialShot(scenario, `step-${n}`);\n});');
    assertOne(check({ scenarios: { smoke: text } }), /an anchor id must be a string literal/);
  });

  test('a scenario whose initProject name is not its file’s', () => {
    assertOne(check({ scenarios: { smoke: scenarioText('smoky', SMOKE) } }), /initProject names the scenario 'smoky', but its file names it 'smoke'/);
  });

  test('markers are read with their lines', () => {
    const { markers, findings } = markersOf('a\n<!-- step: smoke/init -->\nb\n<!--step:smoke/add-label-->\n');
    assert.deepEqual(findings, []);
    assert.deepEqual(markers, [
      { scenario: 'smoke', anchor: 'init', line: 2 },
      { scenario: 'smoke', anchor: 'add-label', line: 4 },
    ]);
  });
});

/** A tutorial marking each step, with the given vignettes referenced under it. */
function tutorialWithVignettes(steps) {
  return [
    '# A tutorial',
    '',
    ...Object.entries(steps).flatMap(([step, files]) => [
      `<!-- step: ${step} -->`,
      `## ${step}`,
      ...files.map((f) => `<a href="img/${step.split('/')[0]}/${f}"><img src="img/${step.split('/')[0]}/${f}" width="240" alt="x"></a>`),
      '',
    ]),
    '',
  ].join('\n');
}

describe('check-tutorial-anchors and vignettes', () => {
  const stepsWith = (vignettes) => Object.fromEntries(SMOKE.map((id) => [`smoke/${id}`, vignettes[id] ?? []]));
  test('passes with vignettes the run wrote, each in its anchor’s step', () => {
    const tutorial = tutorialWithVignettes(stepsWith({ 'add-label': ['add-label.v1.png', 'add-label.v2.png'] }));
    assert.deepEqual(check({ tutorials: { 't.md': tutorial }, images: { smoke: [...shots(SMOKE), 'add-label.v1.png', 'add-label.v2.png'] } }), []);
  });
  test('fails on a vignette no tutorial shows, left by a run that kept every one', () => {
    assertOne(check({ images: { smoke: [...shots(SMOKE), 'init.v1.png'] } }), /init\.v1\.png: no tutorial shows this vignette/);
  });
  test('fails on a referenced vignette the run did not write', () => {
    const tutorial = tutorialWithVignettes(stepsWith({ 'add-label': ['add-label.v3.png'] }));
    assertOne(check({ tutorials: { 't.md': tutorial }, images: { smoke: shots(SMOKE) } }), /add-label\.v3\.png is not a vignette the smoke scenario's run wrote/);
  });
  test('fails on a vignette of an anchor the scenario does not have', () => {
    const tutorial = tutorialWithVignettes(stepsWith({ 'add-label': ['gone.v1.png'] }));
    const findings = check({ tutorials: { 't.md': tutorial }, images: { smoke: shots(SMOKE) } });
    assertOne(findings, /has no anchor 'gone'/);
  });
  test('fails on a vignette shown in another anchor’s step', () => {
    const tutorial = tutorialWithVignettes(stepsWith({ generate: ['add-label.v1.png'] }));
    assertOne(check({ tutorials: { 't.md': tutorial }, images: { smoke: [...shots(SMOKE), 'add-label.v1.png'] } }), /is in step smoke\/generate: a vignette belongs to the step of its anchor, smoke\/add-label/);
  });
  test('fails on a vignette left in the folder by a removed anchor', () => {
    assertOne(check({ images: { smoke: [...shots(SMOKE), 'old-step.v1.png'] } }), /old-step\.v1\.png: no anchor of the smoke scenario saves this file/);
  });
  test('reads references with their lines', () => {
    assert.deepEqual(vignettesOf('a\n![x](img/smoke/init.v2.png)\n'), [{ scenario: 'smoke', anchor: 'init', file: 'init.v2.png', line: 2 }]);
  });
});

describe('the working tree', () => {
  test('pairs step for step', () => {
    const run = spawnSync(process.execPath, [join(REPO_ROOT, 'scripts', 'check-tutorial-anchors.mjs')], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
  });
});
