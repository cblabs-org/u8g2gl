/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/hosting/generate-firebase-json.mjs
 * Purpose: Writes the Firebase Hosting configuration for both sites, so the
 *          response headers (hosting_design.md 11.1) live in one reviewed,
 *          tested place instead of a hand-edited JSON file, and H5's deploy
 *          workflows only have to name the two site IDs.
 * Description: The designer's headers are 11.1's for the demo: the policy
 *              names no origin but its own, because the demo never contacts
 *              Google (H8 widens it for the beta). Cache rules are by path:
 *              Vite's hashed files under `assets/` are immutable for a year,
 *              and everything that can change under a fixed name (pages, the
 *              framework Wasm) revalidates, at `/` and at every `/vX.Y.Z/`.
 *              The rules never overlap, so no rule depends on which of two
 *              matching headers Hosting honours. The landing site gets a
 *              placeholder policy, which H9a replaces when it knows what the
 *              page loads, and the `/designer` redirect to the designer's
 *              own domain.
 *              Usage: node scripts/hosting/generate-firebase-json.mjs
 *                       --landing-site ID --designer-site ID
 *                       --designer-origin https://design.example.com
 *                       [--landing-public DIR] [--designer-public DIR]
 *                       [--out FILE]
 *
 * Exports:
 * - DESIGNER_CSP:         The designer's Content-Security-Policy value (demo)
 * - LANDING_CSP:          The landing site's placeholder policy (H9a fills it)
 * - designerHeaders():    The designer's header rules
 * - landingHeaders():     The landing site's header rules
 * - buildFirebaseJson():  The whole firebase.json, as an object
 * - parseArgs():          The command line, as options
 */

import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Directives of the designer's policy, in 11.1's order, demo form. */
const DESIGNER_CSP_DIRECTIVES = [
  ["default-src", "'none'"],
  ["script-src", "'self' 'wasm-unsafe-eval'"],
  ["style-src", "'self' 'unsafe-inline'"],
  ["worker-src", "'self' blob:"],
  ["connect-src", "'self'"],
  ["frame-src", "'self'"],
  ["img-src", "'self' data: blob:"],
  ["font-src", "'self'"],
  ["base-uri", "'none'"],
  ["form-action", "'self'"],
  ["frame-ancestors", "'none'"],
  ["upgrade-insecure-requests", ""],
];

/** The designer's policy for the demo: its own origin and nothing else. */
export const DESIGNER_CSP = DESIGNER_CSP_DIRECTIVES
  .map(([name, value]) => (value === "" ? name : `${name} ${value}`))
  .join("; ");

/**
 * PLACEHOLDER. The landing page is not designed yet (H9a). Until then it is
 * held to its own origin; H9a widens it for Google Analytics and the consent
 * tooling (Q7), which the designer's policy never allows.
 */
export const LANDING_CSP = [
  "default-src 'self'",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

/** Headers both sites send, exactly as 11.1 lists them. */
const COMMON_HEADERS = [
  ["Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload"],
  ["X-Content-Type-Options", "nosniff"],
  ["Referrer-Policy", "strict-origin-when-cross-origin"],
  ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
];

const IMMUTABLE = "public, max-age=31536000, immutable";
const REVALIDATE = "no-cache";

// asHeaders
// Turns [key, value] pairs into Hosting's {key, value} objects.
//   pairs — the header pairs, in the order they should appear
function asHeaders(pairs) {
  return pairs.map(([key, value]) => ({ key, value }));
}

/**
 * The designer's header rules: security headers on every path, then cache
 * rules that share no path with one another.
 */
export function designerHeaders() {
  return [
    {
      source: "**",
      headers: asHeaders([
        ["Content-Security-Policy", DESIGNER_CSP],
        ...COMMON_HEADERS,
        ["Cross-Origin-Opener-Policy", "same-origin-allow-popups"],
      ]),
    },
    // Hashed by the build, so the name changes whenever the content does.
    { source: "**/assets/**", headers: asHeaders([["Cache-Control", IMMUTABLE]]) },
    // A page, or a fixed-name file the application builds a path to.
    { source: "/", headers: asHeaders([["Cache-Control", REVALIDATE]]) },
    { source: "**/", headers: asHeaders([["Cache-Control", REVALIDATE]]) },
    { source: "**/*.html", headers: asHeaders([["Cache-Control", REVALIDATE]]) },
    { source: "**/framework-wasm/**", headers: asHeaders([["Cache-Control", REVALIDATE]]) },
  ];
}

/** The landing site's header rules, with its placeholder policy. */
export function landingHeaders() {
  return [
    {
      source: "**",
      headers: asHeaders([
        ["Content-Security-Policy", LANDING_CSP],
        ...COMMON_HEADERS,
        ["Cross-Origin-Opener-Policy", "same-origin"],
      ]),
    },
  ];
}

/**
 * The whole firebase.json: one `hosting` entry per site, each named by site
 * ID so a single file serves both deploys.
 */
export function buildFirebaseJson({ landingSite, designerSite, designerOrigin, landingPublic, designerPublic }) {
  for (const [name, value] of Object.entries({ landingSite, designerSite, designerOrigin })) {
    if (typeof value !== "string" || value === "") throw new Error(`${name} is required`);
  }
  if (!/^https:\/\/[a-z0-9.-]+$/.test(designerOrigin)) {
    throw new Error("designerOrigin must be an https origin with no path or trailing slash");
  }
  return {
    hosting: [
      {
        site: landingSite,
        public: landingPublic ?? "landing",
        ignore: ["firebase.json", "**/.*", "**/node_modules/**"],
        headers: landingHeaders(),
        redirects: [
          { source: "/designer", destination: designerOrigin, type: 301 },
          { source: "/designer/**", destination: designerOrigin, type: 301 },
        ],
      },
      {
        site: designerSite,
        public: designerPublic ?? "build/hosting/designer",
        ignore: ["firebase.json", "**/.*", "**/node_modules/**"],
        headers: designerHeaders(),
      },
    ],
  };
}

// parseArgs
// Reads `--name value` pairs; anything else is an error, so a typo cannot
// quietly produce a file for the wrong site.
//   argv — the arguments after the script name
export function parseArgs(argv) {
  const known = {
    "--landing-site": "landingSite",
    "--designer-site": "designerSite",
    "--designer-origin": "designerOrigin",
    "--landing-public": "landingPublic",
    "--designer-public": "designerPublic",
    "--out": "out",
  };
  const options = { out: "firebase.json" };
  for (let i = 0; i < argv.length; i += 2) {
    const name = known[argv[i]];
    if (name === undefined || argv[i + 1] === undefined) throw new Error(`Unknown or incomplete argument: ${argv[i]}`);
    options[name] = argv[i + 1];
  }
  return options;
}

// main
// The command line: build the file and write it.
function main() {
  const { out, ...options } = parseArgs(process.argv.slice(2));
  writeFileSync(out, `${JSON.stringify(buildFirebaseJson(options), null, 2)}\n`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
