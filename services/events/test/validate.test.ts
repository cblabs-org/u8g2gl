/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/events/test/validate.test.ts
 * Purpose: Every listed event passes, every malformed one is refused, and the
 *          stored row holds nothing but the listed columns with listed values
 *          (hosting_design.md 9.1, 9.2).
 */

import { describe, expect, it } from 'vitest';
import { CAMPAIGN_TAGS, EVENTS } from '../src/event-list.js';
import { keptHost, validateEvent } from '../src/validate.js';

const NOW = new Date('2026-12-24T17:42:31.987Z');
const BASE = { version: '0.47.7', browser: 'firefox', screen: 'large' };
const COLUMNS = [
  'hour', 'event', 'version', 'browser', 'screen', 'referrer_host',
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'sample', 'result', 'reason',
];

/** Every event with every value of its own field. */
const VALID = Object.entries(EVENTS).flatMap(([event, extra]) => {
  const fields = Object.entries(extra as Record<string, readonly string[]>);
  return fields.length === 0 ? [{ event }] : fields.flatMap(([field, values]) => values.map((value) => ({ event, [field]: value })));
});

describe('what is accepted', () => {
  it.each(VALID)('%j', (event) => {
    const row = validateEvent({ ...BASE, ...event }, NOW);
    expect(row).toMatchObject({ ...BASE, ...event, hour: '2026-12-24T17:00:00Z' });
    expect(Object.keys(row ?? {})).toEqual(COLUMNS);
  });

  it('stores a full event exactly so', () => {
    const row = validateEvent(
      { ...BASE, event: 'demo_opened', sample: 'settings', referrer: 'GitHub.com', utm_source: 'u8g2gl.com', utm_medium: 'landing', utm_campaign: 'try-it-now', utm_content: 'hero' },
      NOW,
    );
    expect(row).toEqual({
      hour: '2026-12-24T17:00:00Z', event: 'demo_opened', version: '0.47.7', browser: 'firefox', screen: 'large',
      referrer_host: 'github.com', utm_source: 'u8g2gl.com', utm_medium: 'landing', utm_campaign: 'try-it-now', utm_content: 'hero',
      sample: 'settings', result: null, reason: null,
    });
  });

  it.each(['0.47.7', '1.0.0', '0.48.0-beta.2', '0.48.0-rc.1', '0.48.0-dev.12'])('version %s', (version) => {
    expect(validateEvent({ ...BASE, version, event: 'first_edit' }, NOW)?.version).toBe(version);
  });
});

describe('what is refused', () => {
  const ok = { ...BASE, event: 'demo_opened', sample: 'smoke' };
  const without = (field: string): object => Object.fromEntries(Object.entries(ok).filter(([key]) => key !== field));

  it.each([
    ['null', null], ['a string', 'demo_opened'], ['a number', 1], ['an array', [ok]], ['undefined', undefined], ['an empty object', {}],
    ['no event', without('event')], ['no version', without('version')], ['no browser', without('browser')], ['no screen', without('screen')],
    ['no sample where one is needed', without('sample')],
    ['an unknown event', { ...ok, event: 'page_view' }],
    ['a name from Object', { ...ok, event: 'constructor' }],
    ['an event that is not a string', { ...ok, event: ['demo_opened'] }],
    ['another case', { ...ok, event: 'Demo_Opened' }],
    ['an unknown field', { ...ok, project: 'boiler' }],
    ['a session id', { ...ok, session: 'a1b2' }],
    ['a time from the client', { ...ok, hour: '2020-01-01T00:00:00Z' }],
    ['an IP address field', { ...ok, ip: '203.0.113.9' }],
    ['a field of another event', { ...ok, result: 'ok' }],
    ['a sample on an event without one', { ...BASE, event: 'first_edit', sample: 'smoke' }],
    ['an unlisted sample', { ...ok, sample: 'my-project' }],
    ['an unlisted result', { ...BASE, event: 'project_downloaded', result: 'failed' }],
    ['an unlisted reason', { ...BASE, event: 'handoff_shown', reason: 'other' }],
    ['a user agent as the browser', { ...ok, browser: 'Mozilla/5.0 (Macintosh)' }],
    ['a size as the screen', { ...ok, screen: '1920x1080' }],
    ['a free-text version', { ...ok, version: 'matt was here' }],
    ['a long version', { ...ok, version: '0.47.70000' }],
    ['a version with more after it', { ...ok, version: '0.47.7\nx' }],
    ['an empty referrer', { ...ok, referrer: '' }],
    ['a referrer that is not a string', { ...ok, referrer: { host: 'x.com' } }],
    ['a referrer over the limit', { ...ok, referrer: `${'a'.repeat(260)}.com` }],
    ['a tag that is not a string', { ...ok, utm_source: 5 }],
    ['a null tag', { ...ok, utm_source: null }],
    ['a tag over the limit', { ...ok, utm_source: 'x'.repeat(101) }],
  ])('%s', (_name, body) => {
    expect(validateEvent(body, NOW)).toBeUndefined();
  });

  it('a __proto__ field sent as JSON', () => {
    expect(validateEvent(JSON.parse(JSON.stringify(ok).replace('{', '{"__proto__":{"a":1},')), NOW)).toBeUndefined();
  });
});

describe('campaign tags', () => {
  it.each(Object.keys(CAMPAIGN_TAGS))('%s: an unlisted value is stored as other', (tag) => {
    const row = validateEvent({ ...BASE, event: 'first_edit', [tag]: 'jane.doe@example.com' }, NOW);
    expect(row).toMatchObject({ [tag]: 'other' });
    expect(JSON.stringify(row)).not.toContain('jane');
  });

  it.each(Object.entries(CAMPAIGN_TAGS).flatMap(([tag, values]) => values.map((value) => [tag, value])))('%s=%s is kept', (tag, value) => {
    expect(validateEvent({ ...BASE, event: 'first_edit', [tag as string]: value }, NOW)).toMatchObject({ [tag as string]: value });
  });
});

describe('the referring site', () => {
  it.each(['github.com', 'news.ycombinator.com', 'www.u8g2gl.com', 'xn--bcher-kva.example', 'forum.arduino.cc'])('%s is kept', (host) => {
    expect(keptHost(host)).toBe(host);
  });

  it.each([
    '203.0.113.9', '[2001:db8::1]', '2001:db8::1', '192.168.1.5', '203-0-113-9.broadband.example.net', 'host.203.0.113.9.nip.io',
    'localhost', 'matts-macbook.local', 'nas.lan', 'printer', 'https://github.com/someone', 'github.com/someone', 'github.com:8080',
    'a b.com', 'user@example.com', '9.113.0.203.in-addr.arpa',
  ])('%s is stored as other', (host) => {
    expect(keptHost(host)).toBe('other');
  });
});
