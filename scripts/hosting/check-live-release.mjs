/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/hosting/check-live-release.mjs
 * Purpose: Stops a deploy from switching a site back on after the kill switch
 *          turned it off (hosting_design.md 14). A deploy publishes a new
 *          release, which would replace the `SITE_DISABLE` one.
 * Description: Reads each site's newest release from the Hosting API, with the
 *              access token in `ACCESS_TOKEN`, and fails if it is a
 *              `SITE_DISABLE`. It fails too when it cannot tell: an unreadable
 *              site is not a safe one. A site with no release yet passes.
 *              Usage: node scripts/hosting/check-live-release.mjs
 *                       --project ID SITE [SITE ...]
 *
 * Exports:
 * - isDisabled():      Whether a site's newest release is SITE_DISABLE
 */

import { pathToFileURL } from 'node:url';

const HOSTING = 'https://firebasehosting.googleapis.com/v1beta1';

/** True when the newest release of the site disables it. Throws if unknown. */
export async function isDisabled({ site, token, fetch: send = fetch }) {
  // Hosting site IDs are globally unique; sites.releases lives at /v1beta1/sites/{siteId}/releases.
  const response = await send(`${HOSTING}/sites/${site}/releases?pageSize=1`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(`cannot read the releases of ${site}: HTTP ${response.status}: ${await response.text()}`);
  const { releases } = await response.json();
  return releases?.[0]?.type === 'SITE_DISABLE';
}

// main
// The command line.
async function main([flag, project, ...sites]) {
  if (flag !== '--project' || sites.length === 0) throw new Error('usage: --project ID SITE [SITE ...]');
  const token = process.env.ACCESS_TOKEN;
  if (!token) throw new Error('ACCESS_TOKEN is not set');
  for (const site of sites) {
    if (await isDisabled({ project, site, token })) {
      throw new Error(
        `${site} is disabled (its newest release is SITE_DISABLE): the cost kill switch turned it off. `
        + 'Nothing was deployed. Find the cause and restore the site first: docs/hosting/runbook.md, "After the kill switch".',
      );
    }
    console.log(`${site}: not disabled`);
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`::error::${error.message}`);
    process.exit(1);
  });
}
