/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/static/demo-usage.ts
 * Purpose: Which moments of a demo visit are recorded (hosting_design §9): the
 *          opening, the first edit, each download and each hand-off. The two
 *          button presses, Copy and Create a free account, are recorded where they are
 *          pressed. Does nothing on a page whose host records nothing.
 * Description: Choosing a sample loads the page again, so the chooser marks
 *              the address it goes to with a fragment, which tells a choice
 *              from an arrival. A fragment is never sent to a server, and this
 *              one is taken off the address as soon as it is read, so nothing
 *              is stored and no copied link carries it. (The page's referrer
 *              cannot tell: index.html sends none.) A reload is an arrival.
 *
 * Exports:
 * - CHOSEN:             The fragment
 * - openingEvent():     demo_opened or sample_opened, for a page load
 * - recordDemoUsage():  Record a visit's events from now on
 */

import type { HandOffKind, SampleId, UsageEvent } from '../../../services/events/src/event-list';
import type { HandOffReason } from '../ui/hand-off';
import type { Workspace } from '../workspace';
import type { DemoSession } from './demo-session';
import { OPENED_PROJECT } from './static-start';

/** Each hand-off reason as the event list spells it. */
const HAND_OFF: Readonly<Record<HandOffReason, HandOffKind>> = { 'cpp-widgets': 'cpp_widget', run: 'run' };

/** The fragment the sample chooser adds to the address it goes to. */
export const CHOSEN = '#chosen';

/**
 * @brief The event for a page load that opened a sample.
 *
 * @param sampleId The sample opened. The service refuses one that is not on its list.
 * @param fragment The page address's fragment, with its `#`.
 */
export function openingEvent(sampleId: string, fragment: string): UsageEvent {
  return { event: fragment === CHOSEN ? 'sample_opened' : 'demo_opened', sample: sampleId as SampleId };
}

/**
 * @brief Records the opening now, and the rest of the visit as it happens.
 * @param workspace The page's workspace, loaded but not started.
 * @param demo      The demo it shows.
 */
export function recordDemoUsage(workspace: Workspace, demo: DemoSession): void {
  const usage = workspace.host.usage;
  if (usage === undefined) return;
  // A zip's opening was recorded where it was chosen (ui/open-zip-page.tsx).
  if (demo.sampleId !== OPENED_PROJECT) usage.record(openingEvent(demo.sampleId, location.hash));
  if (location.hash === CHOSEN) history.replaceState(history.state, '', location.pathname + location.search);

  // `edited` falls back to false after a download, so only the first counts.
  const offEdited = demo.edited.subscribe(() => {
    offEdited();
    usage.record({ event: 'first_edit' });
  });
  demo.lastDownload.subscribe(() => {
    const last = demo.lastDownload.get();
    if (last !== undefined) usage.record({ event: 'project_downloaded', result: last.ok ? 'ok' : 'refused' });
  });
  workspace.handOff.subscribe(() => {
    const reason = workspace.handOff.get();
    if (reason !== undefined) usage.record({ event: 'handoff_shown', reason: HAND_OFF[reason] });
  });
}
