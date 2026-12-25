/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: landing/settings.js
 *
 * Purpose: The landing site's one settings place. The same files are deployed
 *          to dev and prod with no build step, so the page picks its
 *          environment from the host name it is served at, here and nowhere
 *          else.
 *
 * Exported globals:
 * - U8G2GL_SITE:  { baseDomain, measurementId } for the host the page is on
 */
(function () {
  'use strict';

  // Per base domain. The measurement ID is a placeholder until the owner
  // creates the Google Analytics property; dev must never get prod's ID, or
  // test visits would be counted as real ones.
  var environments = {
    'u8g2gl.com': { measurementId: 'G-XXXXXXXXXX' },
    'dev.u8g2gl.com': { measurementId: 'G-XXXXXXXXXX' },
  };

  // Any other host (a local preview, prod web.app) links to prod's designer;
  // dev's custom domain and dev's web.app address both route to dev's designer.
  var isDev = location.hostname === 'dev.u8g2gl.com' || /-dev(?:-[a-z0-9]+)?-landing\.web\.app$/.test(location.hostname);
  var baseDomain = isDev ? 'dev.u8g2gl.com' : 'u8g2gl.com';

  window.U8G2GL_SITE = { baseDomain: baseDomain, measurementId: environments[baseDomain].measurementId };
})();
