/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: landing/consent.js
 *
 * Purpose: Google Analytics, only after consent (hosting_design.md §9, Q7).
 *          Until the visitor presses Accept this file makes no request and
 *          stores nothing. The only thing it ever stores itself is the choice,
 *          under one local-storage key that the privacy notice names.
 *
 * Description: Consent Mode in its basic form: gtag.js is not even loaded
 *              before Accept, so there are no cookieless pings either. A
 *              withdrawal stops Analytics, deletes its cookies and reloads the
 *              page, so nothing of it is left running.
 */
(function () {
  'use strict';

  var KEY = 'u8g2gl-consent';
  var id = window.U8G2GL_SITE.measurementId;
  var banner = document.getElementById('consent');
  var current = document.getElementById('consent-current');
  var reopen = document.getElementById('consent-change');
  var loaded = false;

  // Placeholder IDs (such as G-XXXXXXXXXX) disable analytics completely: no
  // script is injected and the banner stays hidden until a real ID is set.
  function isConfiguredId(value) {
    return typeof value === 'string' && /^G-[A-Z0-9]+$/i.test(value) && !/^G-X+$/i.test(value);
  }

  if (!isConfiguredId(id)) return;

  // Storage can be blocked. Then nothing is remembered and the banner asks
  // again next time, which is the safe way to fail.
  function read() {
    try {
      var value = localStorage.getItem(KEY);
      return value === 'granted' || value === 'denied' ? value : null;
    } catch (error) {
      return null;
    }
  }

  function write(value) {
    try {
      localStorage.setItem(KEY, value);
    } catch (error) {
      /* Not remembered; see read(). */
    }
  }

  function loadAnalytics() {
    window['ga-disable-' + id] = false;
    if (loaded) return;
    loaded = true;

    window.dataLayer = window.dataLayer || [];
    // gtag.js reads the arguments object itself, so it cannot be an array.
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('consent', 'default', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
    window.gtag('js', new Date());
    window.gtag('config', id, {
      // Host-only cookies. The default puts them on .u8g2gl.com, where the
      // browser would send them to the designer, which promises no cookies.
      cookie_domain: 'none',
      // No advertising features, so no advertising endpoints in the policy.
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });

    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(script);
  }

  // Deletes Analytics' cookies on this host and, in case an earlier setting
  // put them higher, on each parent domain.
  function deleteAnalyticsCookies() {
    var labels = location.hostname.split('.');
    var domains = [''];
    for (var i = 0; i < labels.length - 1; i += 1) domains.push('; domain=.' + labels.slice(i).join('.'));
    document.cookie.split(';').forEach(function (pair) {
      var name = pair.split('=')[0].trim();
      if (name !== '_ga' && name.indexOf('_ga_') !== 0) return;
      domains.forEach(function (domain) {
        document.cookie = name + '=; max-age=0; path=/' + domain;
      });
    });
  }

  function withdraw() {
    window['ga-disable-' + id] = true;
    deleteAnalyticsCookies();
    if (loaded) location.reload();
  }

  // The banner is fixed to the bottom of the window. The page is padded by its
  // height, so it never covers the footer or the element that has focus.
  function reserveSpace() {
    var height = banner.hidden ? 0 : banner.offsetHeight;
    document.documentElement.style.setProperty('--consent-height', height + 'px');
  }

  function show() {
    var choice = read();
    current.textContent = choice === null
      ? ''
      : 'Your choice now: ' + (choice === 'granted' ? 'accepted.' : 'rejected.');
    banner.hidden = false;
    reserveSpace();
  }

  function hide() {
    banner.hidden = true;
    reserveSpace();
  }

  var fromFooter = false;

  function choose(value) {
    write(value);
    hide();
    if (fromFooter) reopen.focus();
    fromFooter = false;
    if (value === 'granted') loadAnalytics();
    else withdraw();
  }

  document.getElementById('consent-accept').addEventListener('click', function () {
    choose('granted');
  });
  document.getElementById('consent-reject').addEventListener('click', function () {
    choose('denied');
  });

  reopen.hidden = false;
  reopen.addEventListener('click', function () {
    fromFooter = true;
    show();
    banner.focus();
  });

  // The banner's height changes with the window's width and the text size.
  new ResizeObserver(reserveSpace).observe(banner);

  // A withdrawal in one tab stops Analytics in the others.
  window.addEventListener('storage', function (event) {
    if (event.key === KEY && event.newValue === 'denied') withdraw();
  });

  var stored = read();
  if (stored === 'granted') loadAnalytics();
  else if (stored === null) show();
})();
