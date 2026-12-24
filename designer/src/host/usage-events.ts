/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/host/usage-events.ts
 * Purpose: Sends the hosted demo's anonymous usage events (hosting_design §9)
 *          to its own origin. Only a page served from the project's two
 *          designer addresses gets a recorder, so a fork's copy, a preview
 *          and the local designer send nothing.
 * Description: What may be sent is the events service's list
 *              (`services/events/src/event-list.ts`), imported as types only,
 *              so none of it is in the bundle. Beside the event go coarse
 *              values worked out here, so an event never holds what they were
 *              worked out from: a browser family, a screen width band, the
 *              referring site's host name, and the campaign tags in the page's
 *              address, which the service checks against its list.
 *
 *              No cookie, no stored value and no identifier. One request per
 *              event, kept alive so leaving the page does not lose it, with
 *              no retry: a failure is silent, because a visitor owes us nothing.
 *
 * Exports:
 * - EVENTS_ROUTE:   Where events go, on the page's own origin
 * - PageFacts:      What a page knows about itself
 * - thisPage():     The real page's facts
 * - browserFamily(), screenBand(), referringHost(): The coarse values
 * - hostedUsage():  The recorder, on the hosted demo only
 */

import type { Browser, CampaignTag, Screen } from '../../../services/events/src/event-list';
import type { UsageRecorder } from './designer-host';

/**
 * The events service, behind the designer's own domain (a Hosting rewrite).
 * The local design server has a file-change stream at the same path; the two
 * never share an origin.
 */
export const EVENTS_ROUTE = '/api/events';

/** The hosted designer's addresses: prod's and dev's. */
const HOSTED = ['design.u8g2gl.com', 'design.dev.u8g2gl.com'];

const CAMPAIGN_TAGS: readonly CampaignTag[] = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];

/** The service refuses a longer tag; none of ours is near it. */
const TAG_MAX = 100;

/** After this a request that has not been answered is dropped. */
const GIVE_UP_MS = 15_000;

/** What a page knows about itself, passed in so a test can be any page. */
export interface PageFacts {
  readonly href: string;
  readonly referrer: string;
  readonly userAgent: string;
  readonly screenWidth: number;
}

/** @brief The real page's facts. */
export function thisPage(): PageFacts {
  return { href: location.href, referrer: document.referrer, userAgent: navigator.userAgent, screenWidth: screen.width };
}

/** @brief The browser family a user agent string names. Others imitate Chrome and Safari, so those come last. */
export function browserFamily(userAgent: string): Browser {
  if (/\bEdg(?:e|A|iOS)?\//.test(userAgent)) return 'edge';
  if (/\bOPR\/|\bOPT\//.test(userAgent)) return 'opera';
  if (/\bSamsungBrowser\//.test(userAgent)) return 'samsung';
  if (/\bFirefox\/|\bFxiOS\//.test(userAgent)) return 'firefox';
  if (/\bChrome\/|\bCriOS\//.test(userAgent)) return 'chrome';
  if (/\bSafari\//.test(userAgent)) return 'safari';
  return 'other';
}

/** @brief The band a screen's width is in, in CSS pixels. */
export function screenBand(width: number): Screen {
  if (width < 768) return 'small';
  if (width < 1280) return 'medium';
  return width < 1920 ? 'large' : 'extra_large';
}

/** @brief The referring site's host name, or undefined for none. */
export function referringHost(referrer: string): string | undefined {
  return (URL.canParse(referrer) && new URL(referrer).hostname) || undefined;
}

/**
 * @brief The recorder for a page of the hosted demo.
 * @param page The page's facts.
 * @return It, or undefined when the page is served from anywhere else.
 */
export function hostedUsage(page: PageFacts): UsageRecorder | undefined {
  const url = new URL(page.href);
  if (!HOSTED.includes(url.hostname)) return undefined;

  // --- What every event from this page carries ---
  const common: Record<string, string> = {
    version: __U8G2GL_CLI_VERSION__,
    browser: browserFamily(page.userAgent),
    screen: screenBand(page.screenWidth),
  };
  const referrer = referringHost(page.referrer);
  if (referrer !== undefined) common.referrer = referrer;
  for (const tag of CAMPAIGN_TAGS) {
    const value = url.searchParams.get(tag);
    if (value !== null && value !== '' && value.length <= TAG_MAX) common[tag] = value;
  }

  return {
    record(event) {
      try {
        void fetch(EVENTS_ROUTE, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...common, ...event }),
          credentials: 'omit',
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
          keepalive: true,
          signal: AbortSignal.timeout(GIVE_UP_MS),
        }).catch(() => undefined);
      } catch {
        // A browser without one of the options above: the event is lost.
      }
    },
  };
}
