/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: landing/scripts/build-privacy.mjs
 *
 * Purpose: Writes landing/privacy.html from docs/hosting/privacy-notice.md, so
 *          the reviewed text and the published page cannot differ. The page is
 *          committed; deploying needs no build.
 *
 * Description: The header and footer are the landing page's, without its
 *              script-driven button. A converter for exactly the Markdown the notice uses: headings,
 *              paragraphs, one-level lists, tables, block quotes, links, bold
 *              and code. No dependency. `--check` writes nothing and exits 1
 *              when the committed page is out of date.
 *              Usage: node landing/scripts/build-privacy.mjs [--check]
 *
 * Exports:
 * - render():  The whole page, from the notice's Markdown
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SOURCE = fileURLToPath(new URL('../../docs/hosting/privacy-notice.md', import.meta.url));
const TARGET = fileURLToPath(new URL('../privacy.html', import.meta.url));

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
 * The whole privacy page.
 * @param {string} markdown The notice
 * @returns {string}
 */
export function render(markdown) {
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

  File: landing/privacy.html

  Purpose: The privacy and cookie notice. Generated from
           docs/hosting/privacy-notice.md by landing/scripts/build-privacy.mjs:
           edit the Markdown, not this file.
-->
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Privacy and cookie notice: U8G2GL</title>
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
        <li><a href="privacy.html" aria-current="page">Privacy and cookie notice</a></li>
        <li><a href="index.html">Back to the home page</a></li>
        <li><a href="mailto:privacy@u8g2gl.com">privacy@u8g2gl.com</a></li>
        <li><a href="https://github.com/cblabs-org/u8g2gl/blob/main/LICENSE">MIT licence</a></li>
        <li><a href="https://github.com/cblabs-org/u8g2gl">Source on GitHub</a></li>
      </ul>
      <p><a class="made-by" href="https://github.com/cblabs-org">Made by <picture><source srcset="logo/cblabs-dark.svg" media="(prefers-color-scheme: dark)"><img src="logo/cblabs.svg" width="98" height="32" loading="lazy" alt="CB Labs"></picture></a></p>
      <p class="note">© 2026 Matt McNeill, trading as CB Labs. Built on <a href="https://github.com/olikraus/u8g2">U8g2</a> by <a href="https://github.com/olikraus">Oli Kraus</a>. U8G2GL is a separate project and is not affiliated with U8g2.</p>
    </div>
  </footer>

</body>
</html>
`;
}

// main
// Writes the page, or with --check compares it.
function main() {
  const page = render(readFileSync(SOURCE, 'utf8'));
  if (!process.argv.includes('--check')) {
    writeFileSync(TARGET, page);
    return;
  }
  if (readFileSync(TARGET, 'utf8') !== page) {
    console.error('landing/privacy.html is out of date: run node landing/scripts/build-privacy.mjs');
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
