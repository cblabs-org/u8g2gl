/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: landing/scripts/build-notices.mjs
 *
 * Purpose: Writes landing/privacy.html and landing/terms.html from their
 *          Markdown in docs/hosting/, so the reviewed text and the published
 *          page cannot differ. The pages are committed; deploying needs no
 *          build.
 *
 * Description: The header and footer are the landing page's, without its
 *              script-driven button. A converter for exactly the Markdown the notices use: headings,
 *              paragraphs, one-level lists, tables, block quotes, links, bold
 *              and code. No dependency. `--check` writes nothing and exits 1
 *              when a committed page is out of date.
 *              Usage: node landing/scripts/build-notices.mjs [--check]
 *
 * Exports:
 * - NOTICES:   The pages: each one's file, source and title
 * - render():  A whole page, from its notice's Markdown
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The pages this writes, in the footer's order. */
export const NOTICES = [
  { page: 'privacy.html', source: 'docs/hosting/privacy-notice.md', title: 'Privacy and cookie notice' },
  { page: 'terms.html', source: 'docs/hosting/terms-of-service.md', title: 'Terms of service' },
];

const REPO = new URL('../../', import.meta.url);

// inline
// Escapes a run of text, then applies code, bold and links.
function inline(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
}

// block
// One blank-line-separated block as HTML.
function block(text) {
  const lines = text.split('\n');
  const heading = text.match(/^(#{1,3}) (.*)$/);
  if (heading) return `<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`;
  if (lines.every((l) => l.startsWith('> '))) {
    return `<blockquote><p>${inline(lines.map((l) => l.slice(2)).join(' '))}</p></blockquote>`;
  }
  if (lines.every((l) => l.startsWith('- '))) {
    return `<ul>\n${lines.map((l) => `  <li>${inline(l.slice(2))}</li>`).join('\n')}\n</ul>`;
  }
  if (lines.every((l) => l.startsWith('|'))) {
    const cells = (l) => l.slice(1, -1).split('|').map((c) => inline(c.trim()));
    const row = (l, tag) => `<tr>${cells(l).map((c) => `<${tag}>${c}</${tag}>`).join('')}</tr>`;
    return [
      '<div class="table"><table>',
      `<thead>${row(lines[0], 'th')}</thead>`,
      `<tbody>\n${lines.slice(2).map((l) => row(l, 'td')).join('\n')}\n</tbody>`,
      '</table></div>',
    ].join('\n');
  }
  return `<p>${inline(lines.join(' '))}</p>`;
}

/**
 * One whole page.
 * @param {string} markdown The notice
 * @param {{page: string, source: string, title: string}} notice Which of NOTICES it is
 * @returns {string}
 */
export function render(markdown, notice) {
  const links = NOTICES
    .map(({ page, title }) => `        <li><a href="${page}"${page === notice.page ? ' aria-current="page"' : ''}>${title}</a></li>`)
    .join('\n');
  const body = markdown
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim()
    .split(/\n{2,}/)
    .map(block)
    .join('\n');
  return `<!doctype html>
<!--
  U8G2GL — declarative UI for U8G2 monochrome displays
  Copyright (c) 2026 Matt McNeill (CB Labs)
  SPDX-License-Identifier: MIT

  File: landing/${notice.page}

  Purpose: ${notice.title}. Generated from
           ${notice.source} by landing/scripts/build-notices.mjs:
           edit the Markdown, not this file.
-->
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${notice.title}: U8G2GL</title>
  <link rel="icon" href="logo/u8g2gl-icon-small.svg" type="image/svg+xml">
  <link rel="stylesheet" href="tokens.css">
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <a class="skip" href="#main">Skip to the content</a>
  <header class="wrap head">
    <div class="brand">
      <a class="home" href="index.html" aria-label="U8G2GL home">
        <picture><source srcset="logo/u8g2gl-wordmark-dark.svg" media="(prefers-color-scheme: dark)"><img src="logo/u8g2gl-wordmark-light.svg" width="110" height="22" alt="U8G2GL"></picture>
      </a>
      <a class="credit" href="https://github.com/cblabs-org" aria-label="by CB Labs">by <img src="logo/cblabs-mark-small.svg" width="21" height="20" alt="CB Labs leaf mark"> CB Labs</a>
    </div>
    <nav aria-label="Main">
      <!-- from 1.1.0 -->
      <a href="agents.html">AI agents</a>
      <!-- end -->
      <a href="index.html#learn">Tutorials</a>
      <a href="https://github.com/cblabs-org/u8g2gl/blob/main/docs/reference/README.md">Reference</a>
      <a href="https://github.com/cblabs-org/u8g2gl">GitHub</a>
    </nav>
  </header>

  <main id="main" class="wrap notice">
${body}
  </main>
  <footer>
    <div class="wrap">
      <ul>
${links}
        <li><a href="index.html">Back to the home page</a></li>
        <li><a href="mailto:privacy@u8g2gl.com">privacy@u8g2gl.com</a></li>
        <li><a href="https://github.com/cblabs-org/u8g2gl/blob/main/LICENSE">MIT licence</a></li>
        <li><a href="https://github.com/cblabs-org/u8g2gl">Source on GitHub</a></li>
      </ul>
      <p><a class="made-by" href="https://github.com/cblabs-org">Made by <picture><source srcset="logo/cblabs-dark.svg" media="(prefers-color-scheme: dark)"><img src="logo/cblabs.svg" width="98" height="32" loading="lazy" alt="CB Labs"></picture></a></p>
      <p class="note">© 2026 <a href="https://github.com/matthewmcneill">@matthewmcneill</a>. Built on <a href="https://github.com/olikraus/u8g2">U8g2</a> by <a href="https://github.com/olikraus">Oli Kraus</a>. U8G2GL is a separate project and is not affiliated with U8g2.</p>
    </div>
  </footer>

</body>
</html>
`;
}

// main
// Writes the pages, or with --check compares them.
function main() {
  for (const notice of NOTICES) {
    const target = fileURLToPath(new URL(`landing/${notice.page}`, REPO));
    const html = render(readFileSync(new URL(notice.source, REPO), 'utf8'), notice);
    if (!process.argv.includes('--check')) {
      writeFileSync(target, html);
    } else if (readFileSync(target, 'utf8') !== html) {
      console.error(`landing/${notice.page} is out of date: run node landing/scripts/build-notices.mjs`);
      process.exitCode = 1;
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
