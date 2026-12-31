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
 *              Google. Where there are accounts (H-1 B3), asked for with
 *              `--accounts true`, it also names the four origins signing in
 *              and the profile need, and no more. Cache rules are by path:
 *              Vite's hashed files under `assets/` are immutable for a year,
 *              and everything that can change under a fixed name (pages, the
 *              framework Wasm) revalidates, at `/` and at every `/vX.Y.Z/`.
 *              The rules never overlap, so no rule depends on which of two
 *              matching headers Hosting honours. The landing site gets a
 *              placeholder policy, which H9a replaces when it knows what the
 *              page loads, the `/designer` redirect to the designer's own
 *              domain, and `/help`, the address the CLI prints with a
 *              problem, which forwards to the manual's page of messages, and
 *              `/docs/`, both at the ref document-links.mjs gives. The designer's `/api/events` goes to the
 *              usage-events service only when asked for, because a deploy
 *              that names a service the project does not have is refused.
 *              Usage: node scripts/hosting/generate-firebase-json.mjs
 *                       --landing-site ID --designer-site ID
 *                       --designer-origin https://design.example.com
 *                       --documents-ref TAG-OR-COMMIT
 *                       [--landing-public DIR] [--designer-public DIR]
 *                       [--events-rewrite true|false] [--accounts true|false]
 *                       [--noindex true|false] [--out FILE]
 *
 * Exports:
 * - DESIGNER_CSP:         The designer's Content-Security-Policy value (demo)
 * - ACCOUNTS_CSP:         The same, where there are accounts
 * - LANDING_CSP:          The landing site's policy (its files and Google Analytics)
 * - HELP_DOCUMENT:        The document `/help` forwards to
 * - designerHeaders():    The designer's header rules
 * - landingHeaders():     The landing site's header rules
 * - buildFirebaseJson():  The whole firebase.json, as an object
 * - parseArgs():          The command line, as options
 */

import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { documentUrl } from '../../cli/src/core/version/documents.ts';

/**
 * The manual's page of messages, in the repository, which `/help` forwards to. Every release of
 * the CLI prints `/help#<code>` addresses; the browser carries the `#` part over.
 */
export const HELP_DOCUMENT = "docs/reference/messages.md";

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

/**
 * What accounts add to the designer's policy (H-1 B3): each origin, with what
 * it is for. The sign-in frame and window are on the page's own domain, under
 * `/__/auth/`, so `frame-src 'self'` already covers them.
 */
const ACCOUNTS_SOURCES = {
  "script-src": [
    // Google's loader, which the sign-in library uses to talk to its frame,
    // for GitHub as much as for Google. It cannot be served from here. On a
    // sample of visits it also tries to send Google a usage ping
    // (`connect-src`, /js/gen_204); that is left blocked, as signing in does
    // not need it.
    "https://apis.google.com",
  ],
  "connect-src": [
    // Identity Platform: finishing a sign-in, reading and deleting the account.
    "https://identitytoolkit.googleapis.com",
    // Renewing the hour-long sign-in token.
    "https://securetoken.googleapis.com",
    // The profile, `users/{uid}`.
    "https://firestore.googleapis.com",
  ],
};

// policyOf
// The designer's policy, as one header value.
//   added — sources to add, by directive
function policyOf(added) {
  return DESIGNER_CSP_DIRECTIVES
    .map(([name, value]) => [name, value, ...(added[name] ?? [])].filter((part) => part !== "").join(" "))
    .join("; ");
}

/** The designer's policy for the demo: its own origin and nothing else. */
export const DESIGNER_CSP = policyOf({});

/** The designer's policy where there are accounts. */
export const ACCOUNTS_CSP = policyOf(ACCOUNTS_SOURCES);

/**
 * The landing page's policy: its own files, and Google Analytics, which the
 * page loads only after consent (Q7). The designer's policy never allows
 * either. The Google sources are what landing/consent.js was measured to use:
 * gtag.js from Tag Manager, and a `fetch` to a regional Analytics host. Google
 * picks that host from the visitor's location (region1 from the UK), hence the
 * one wildcard. Advertising features are off in consent.js, so no advertising
 * endpoint is listed. gtag.js also tries, on a sample of visits, an image ping
 * to Tag Manager for Google's own tag diagnostics; it is left blocked, as
 * measuring visits does not need it. No inline script or style is allowed.
 */
export const LANDING_CSP = [
  "default-src 'none'",
  "script-src 'self' https://www.googletagmanager.com",
  "style-src 'self'",
  "img-src 'self'",
  "connect-src https://*.google-analytics.com",
  "base-uri 'none'",
  "form-action 'none'",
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

/**
 * The designer's one rewrite: usage events, to the Cloud Run service that
 * infra/workload/events.tf makes, by its name and region.
 */
const EVENTS_REWRITE = { source: "/api/events", run: { serviceId: "events", region: "europe-west2" } };

const IMMUTABLE = "public, max-age=31536000, immutable";
const REVALIDATE = "no-cache";
const DAY_CACHE = "public, max-age=86400";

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
export function designerHeaders({ noindex = false, accounts = false } = {}) {
  return [
    {
      source: "**",
      headers: asHeaders([
        ["Content-Security-Policy", accounts ? ACCOUNTS_CSP : DESIGNER_CSP],
        ...COMMON_HEADERS,
        ["Cross-Origin-Opener-Policy", "same-origin-allow-popups"],
        ...(noindex ? [["X-Robots-Tag", "noindex, nofollow"]] : []),
      ]),
    },
    // Hashed by the build, so the name changes whenever the content does.
    { source: "**/assets/**", headers: asHeaders([["Cache-Control", IMMUTABLE]]) },
    // Versioned built-in fonts never change at a pinned release path.
    { source: "/v*/fonts/builtin/**", headers: asHeaders([["Cache-Control", IMMUTABLE]]) },
    // Mutable channel paths and samples revalidate.
    { source: "/fonts/builtin/**", headers: asHeaders([["Cache-Control", REVALIDATE]]) },
    { source: "/beta/fonts/builtin/**", headers: asHeaders([["Cache-Control", REVALIDATE]]) },
    { source: "**/samples/**", headers: asHeaders([["Cache-Control", REVALIDATE]]) },
    // A page, or a fixed-name file the application builds a path to.
    { source: "/", headers: asHeaders([["Cache-Control", REVALIDATE]]) },
    { source: "**/", headers: asHeaders([["Cache-Control", REVALIDATE]]) },
    { source: "**/*.html", headers: asHeaders([["Cache-Control", REVALIDATE]]) },
    { source: "**/framework-wasm/**", headers: asHeaders([["Cache-Control", REVALIDATE]]) },
  ];
}

/** The landing site's header rules, with its own policy. */
export function landingHeaders({ noindex = false } = {}) {
  return [
    {
      source: "**",
      headers: asHeaders([
        ["Content-Security-Policy", LANDING_CSP],
        ...COMMON_HEADERS,
        ["Cross-Origin-Opener-Policy", "same-origin"],
        ...(noindex ? [["X-Robots-Tag", "noindex, nofollow"]] : []),
      ]),
    },
    // Unhashed HTML/CSS/JS revalidate so a deploy never pairs mismatched files.
    { source: "/", headers: asHeaders([["Cache-Control", REVALIDATE]]) },
    { source: "**/*.html", headers: asHeaders([["Cache-Control", REVALIDATE]]) },
    { source: "**/*.css", headers: asHeaders([["Cache-Control", REVALIDATE]]) },
    { source: "**/*.js", headers: asHeaders([["Cache-Control", REVALIDATE]]) },
    { source: "/img/**", headers: asHeaders([["Cache-Control", DAY_CACHE]]) },
    { source: "/logo/**", headers: asHeaders([["Cache-Control", DAY_CACHE]]) },
  ];
}

/**
 * The whole firebase.json: one `hosting` entry per site, each named by site
 * ID so a single file serves both deploys. `eventsRewrite` is "true" once the
 * environment has its usage-events service, `accounts` once its designer has
 * accounts (designer/src/accounts/accounts-switch.ts); `documentsRef` is the
 * tag or commit whose documents the site opens; `noindex` is "true" on
 * dev sites.
 */
export function buildFirebaseJson({ landingSite, designerSite, designerOrigin, landingPublic, designerPublic, documentsRef, eventsRewrite = "false", accounts = "false", noindex = "false" }) {
  for (const [name, value] of Object.entries({ landingSite, designerSite, designerOrigin, documentsRef })) {
    if (typeof value !== "string" || value === "") throw new Error(`${name} is required`);
  }
  if (!/^https:\/\/[a-z0-9.-]+$/.test(designerOrigin)) {
    throw new Error("designerOrigin must be an https origin with no path or trailing slash");
  }
  if (!/^[\w.-]+$/.test(documentsRef)) throw new Error("documentsRef must be a tag, a commit or a branch");
  // Settings typed by hand in GitHub/workflows: anything but the two words is a mistake.
  if (eventsRewrite !== "true" && eventsRewrite !== "false") throw new Error("eventsRewrite must be true or false");
  if (accounts !== "true" && accounts !== "false") throw new Error("accounts must be true or false");
  if (noindex !== "true" && noindex !== "false") throw new Error("noindex must be true or false");
  const isNoindex = noindex === "true";
  return {
    hosting: [
      {
        site: landingSite,
        public: landingPublic ?? "landing",
        // The site is the landing folder itself (no build), so what sits
        // beside the pages for the repository is left out here.
        ignore: ["firebase.json", "**/.*", "**/node_modules/**", "README.md", "test/**", "scripts/**"],
        headers: landingHeaders({ noindex: isNoindex }),
        redirects: [
          { source: "/designer", destination: designerOrigin, type: 301 },
          { source: "/designer/**", destination: designerOrigin, type: 301 },
          // Temporary, so that no browser remembers it and the page can move.
          { source: "/help", destination: documentUrl(HELP_DOCUMENT, documentsRef), type: 302 },
          // The documents, for what cannot name a CLI release: the examples and
          // the Arduino library ship with the runtime. Keep this address working.
          { source: "/docs", destination: documentUrl("docs/README.md", documentsRef), type: 302 },
          { source: "/docs/:path*", destination: documentUrl("docs/:path*", documentsRef), type: 302 },
        ],
      },
      {
        site: designerSite,
        public: designerPublic ?? "build/hosting/designer",
        ignore: ["firebase.json", "**/.*", "**/node_modules/**"],
        headers: designerHeaders({ noindex: isNoindex, accounts: accounts === "true" }),
        ...(eventsRewrite === "true" ? { rewrites: [EVENTS_REWRITE] } : {}),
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
    "--documents-ref": "documentsRef",
    "--events-rewrite": "eventsRewrite",
    "--accounts": "accounts",
    "--noindex": "noindex",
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
