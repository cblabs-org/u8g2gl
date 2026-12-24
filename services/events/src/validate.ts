/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/events/src/validate.ts
 * Purpose: Turns a request body into the row that is stored, or refuses it.
 *          Nothing from the client is trusted: the row is built field by field
 *          from what passed, never copied from the body, so a field nobody
 *          listed cannot reach the table.
 * Description: An event needs its name, the designer version, a browser
 *              family, a screen band, and exactly the extra field its entry in
 *              event-list.ts names. A referring site and the campaign tags are
 *              optional. An unknown field, name or value refuses the whole
 *              event, except that an unlisted campaign tag becomes `other`
 *              (hosting_design.md 9.1), and so does a referring host that is,
 *              or contains, an IP address or names a machine on a private
 *              network. The hour is the server's.
 *
 * Exports:
 * - EventRow:        One stored row
 * - validateEvent(): Parsed JSON and the time, to a row or undefined
 * - keptHost():      The host name stored for a referring site
 */

import { BROWSERS, CAMPAIGN_TAGS, EVENTS, OTHER, SCREENS, type CampaignTag, type EventName } from './event-list.js';

/** One stored row, column for column (infra/workload/events_data.tf). Null means "not sent". */
export interface EventRow {
  /** The server's time, cut to the hour: ISO 8601, UTC. */
  readonly hour: string;
  readonly event: string;
  readonly version: string;
  readonly browser: string;
  readonly screen: string;
  readonly referrer_host: string | null;
  readonly utm_source: string | null;
  readonly utm_medium: string | null;
  readonly utm_campaign: string | null;
  readonly utm_content: string | null;
  readonly sample: string | null;
  readonly result: string | null;
  readonly reason: string | null;
}

/** The designer's version: the CLI's, released or pre-release, and nothing longer. */
const VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}(?:-(?:dev|beta|rc)\.\d{1,3})?$/;

/** Longer tag values and host names than these are refused, not cut. */
const TAG_MAX = 100;
const HOST_MAX = 253;

/** A public host name: dot-separated labels, the last one not a number. */
const HOST = /^(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;

/** An IPv4 address anywhere in a name, as in 203-0-113-9.example.net. */
const EMBEDDED_IPV4 = /\d{1,3}(?:[.-]\d{1,3}){3}/;

/** Names used on private networks, which can name someone's own machine. */
const PRIVATE_NAME = /\.(?:local|localhost|lan|home|internal|intranet|corp|private|test|arpa)$/;

/** Fields every event must have, and fields any event may have. */
const REQUIRED = ['event', 'version', 'browser', 'screen'];
const OPTIONAL = ['referrer', ...Object.keys(CAMPAIGN_TAGS)];

/**
 * The host name to store for a referring site: itself when it is a public
 * name, OTHER for an address, a private name or anything else.
 */
export function keptHost(host: string): string {
  const name = host.toLowerCase();
  return HOST.test(name) && !EMBEDDED_IPV4.test(name) && !PRIVATE_NAME.test(name) ? name : OTHER;
}

/** `value` if it is one of `allowed`. */
function oneOf(value: unknown, allowed: readonly string[]): string | undefined {
  return typeof value === 'string' && allowed.includes(value) ? value : undefined;
}

/** A campaign tag as stored: listed, OTHER, or null when not sent. Undefined refuses the event. */
function keptTag(tag: CampaignTag, value: unknown): string | null | undefined {
  if (value === undefined) return null;
  if (typeof value !== 'string' || value === '' || value.length > TAG_MAX) return undefined;
  return oneOf(value.toLowerCase(), CAMPAIGN_TAGS[tag]) ?? OTHER;
}

/** `now` with its minutes and everything below removed. */
function hourOf(now: Date): string {
  return `${now.toISOString().slice(0, 13)}:00:00Z`;
}

/**
 * One event from a parsed request body.
 * @param body The parsed JSON, whatever it is
 * @param now  The server's time
 * @returns The row to store, or undefined when the event is refused
 */
export function validateEvent(body: unknown, now: Date): EventRow | undefined {
  // --- Step 1: An object, and an event on the list ---
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return undefined;
  const sent = body as Record<string, unknown>;
  const event = oneOf(sent['event'], Object.keys(EVENTS));
  if (event === undefined) return undefined;
  const extra: Readonly<Record<string, readonly string[]>> = EVENTS[event as EventName];

  // --- Step 2: No field but the listed ones ---
  const known = [...REQUIRED, ...OPTIONAL, ...Object.keys(extra)];
  if (Object.keys(sent).some((field) => !known.includes(field))) return undefined;

  // --- Step 3: Every value, one by one ---
  const version = sent['version'];
  if (typeof version !== 'string' || !VERSION.test(version)) return undefined;
  const browser = oneOf(sent['browser'], BROWSERS);
  const screen = oneOf(sent['screen'], SCREENS);
  if (browser === undefined || screen === undefined) return undefined;

  const referrer = sent['referrer'];
  if (referrer !== undefined && (typeof referrer !== 'string' || referrer === '' || referrer.length > HOST_MAX)) return undefined;

  const source = keptTag('utm_source', sent['utm_source']);
  const medium = keptTag('utm_medium', sent['utm_medium']);
  const campaign = keptTag('utm_campaign', sent['utm_campaign']);
  const content = keptTag('utm_content', sent['utm_content']);
  if (source === undefined || medium === undefined || campaign === undefined || content === undefined) return undefined;

  // The event's own field is required, so a missing one is refused too.
  const own: Record<string, string> = {};
  for (const [field, values] of Object.entries(extra)) {
    const value = oneOf(sent[field], values);
    if (value === undefined) return undefined;
    own[field] = value;
  }

  // --- Step 4: The row, from what passed ---
  return {
    hour: hourOf(now),
    event,
    version,
    browser,
    screen,
    referrer_host: referrer === undefined ? null : keptHost(referrer),
    utm_source: source,
    utm_medium: medium,
    utm_campaign: campaign,
    utm_content: content,
    sample: own['sample'] ?? null,
    result: own['result'] ?? null,
    reason: own['reason'] ?? null,
  };
}
