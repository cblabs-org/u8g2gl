/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/record-build.mjs
 * Purpose: Records which CLI version `dist/` was built from. `dist/` is not
 *          committed, so after a pull it can hold older code than the
 *          checkout, while the version stamped into generated files comes from
 *          the committed `package.json`. The CLI compares the two and refuses
 *          to run when they differ (src/node/build-check.ts).
 * Description: Writes `dist/build-record.json`. The last step of `npm run
 *              build`, so a build that failed leaves none. The runtime version
 *              needs no entry: `tsc` copies its stamp into `dist/data/`.
 *              Usage: node scripts/record-build.mjs
 */

import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const { version } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
writeFileSync(new URL('dist/build-record.json', root), `${JSON.stringify({ version }, null, 2)}\n`);
