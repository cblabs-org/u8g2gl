/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/events/src/event-list.ts
 * Purpose: The one list of what the hosted designer may record about its use
 *          (hosting_design.md 9). The service accepts nothing that is not
 *          here, and the designer's client is typed and tested against it.
 *
 *          BEFORE ADDING AN EVENT, A FIELD OR A VALUE, review it against
 *          9.2's coarseness rule: no identifier of any kind (session and page
 *          load included), nothing finer than the hour, no free text, no
 *          project name, and nothing that narrows a visitor down when it is
 *          combined with the other fields. The privacy notice
 *          (docs/hosting/privacy-notice.md) must still be true afterwards.
 *
 *          ADD, NEVER RENAME, REMOVE OR REDEFINE. Every released designer
 *          stays online for good at /vX.Y.Z/ and keeps sending what it sent.
 *
 * Description: Constants only, and no imports, so the designer's tests can
 *              load it. A campaign is added in CAMPAIGN_TAGS
 *              (docs/hosting/runbook.md, "Add a campaign"): only this service
 *              has to be deployed again, not the designer.
 *
 * Exports:
 * - EVENTS:        Each event's name, and its own field with its values
 * - BROWSERS:      The browser families
 * - SCREENS:       The screen width bands
 * - CAMPAIGN_TAGS: The utm_* tags and the values that are kept
 * - OTHER:         What any other tag value or unusable site name is stored as
 * - UsageEvent:    One event as the client names it: its name and its own field
 * - EventName, SampleId, HandOffKind, DownloadResult, Browser, Screen, CampaignTag: their types
 */

/** The bundled samples, and `empty` for the empty project. */
const SAMPLES = ['smoke', 'settings', 'departures', 'alarm', 'sliders', 'menu', 'gauges', 'charts', 'icons', 'empty'] as const;

/** Every event, with the one extra field it must carry (none for most) and that field's values. */
export const EVENTS = {
  /** The designer opened, from anywhere but its own sample chooser. */
  demo_opened: { sample: SAMPLES },
  /** The visitor chose a sample in the chooser, and it opened. */
  sample_opened: { sample: SAMPLES },
  /** A zip of the visitor's own was chosen: opened, or refused. Never its name or contents. */
  project_opened: { result: ['ok', 'refused'] },
  /** The project was changed for the first time since the page loaded. */
  first_edit: {},
  /** A download was asked for: made, or refused by the generator. */
  project_downloaded: { result: ['ok', 'refused'] },
  /** The hand-off to the local designer was shown: for C++ widgets, or for Run. */
  handoff_shown: { reason: ['cpp_widget', 'run'] },
  /** The hand-off's npx command was copied. */
  command_copied: {},
  /** "Join the beta" was pressed. */
  join_beta_clicked: {},
} as const;

/** Browser families. Never a version, and never the user agent string. */
export const BROWSERS = ['chrome', 'edge', 'firefox', 'safari', 'opera', 'samsung', 'other'] as const;

/** Screen width in CSS pixels: under 768, under 1280, under 1920, and the rest. */
export const SCREENS = ['small', 'medium', 'large', 'extra_large'] as const;

/** A tag value that is not listed, or a site name that cannot be kept. */
export const OTHER = 'other';

/**
 * The campaign tags, and the only values kept as sent. A tag is text a
 * stranger controls and could carry an identifier, so any other value is
 * stored as OTHER. Lower case.
 */
export const CAMPAIGN_TAGS = {
  utm_source: ['u8g2gl.com', 'github', 'npm'],
  utm_medium: ['landing', 'readme'],
  utm_campaign: ['try-it-now'],
  utm_content: ['hero', 'ways-in', 'beta', 'tutorial-1', 'tutorial-2', 'tutorial-3'],
} as const;

export type EventName = keyof typeof EVENTS;
export type UsageEvent = {
  [E in EventName]: { readonly event: E } & { readonly [F in keyof (typeof EVENTS)[E]]: (typeof EVENTS)[E][F] extends readonly (infer V)[] ? V : never };
}[EventName];
export type SampleId = (typeof SAMPLES)[number];
export type HandOffKind = (typeof EVENTS.handoff_shown.reason)[number];
export type DownloadResult = (typeof EVENTS.project_downloaded.result)[number];
export type Browser = (typeof BROWSERS)[number];
export type Screen = (typeof SCREENS)[number];
export type CampaignTag = keyof typeof CAMPAIGN_TAGS;
