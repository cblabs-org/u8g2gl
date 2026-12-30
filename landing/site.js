/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: landing/site.js
 *
 * Purpose: The two things on the page that need a script besides consent:
 *          pointing the links into the designer at this environment's, with
 *          their campaign tags, and the copy button. Neither stores anything or
 *          makes a request. Without scripts the links still go to prod's
 *          designer and the command can be selected by hand.
 */
(function () {
  'use strict';

  // The designer attributes a visit from these (hosting_design.md §9). Tags
  // the visitor arrived with replace ours, so a campaign survives the hop. The
  // shape check keeps anything that is not a plain tag out of the link.
  // utm_content is never replaced: it says which button on this page was used,
  // and the designer accepts only the page's own values.
  var incoming = new URLSearchParams(location.search);
  document.querySelectorAll('a[data-designer]').forEach(function (link) {
    var url = new URL(link.getAttribute('href'));
    url.hostname = 'design.' + window.U8G2GL_SITE.baseDomain;
    ['utm_source', 'utm_medium', 'utm_campaign'].forEach(function (key) {
      var value = incoming.get(key);
      if (value && /^[A-Za-z0-9._-]{1,64}$/.test(value)) url.searchParams.set(key, value);
    });
    link.href = url.href;
  });

  // Copy, with a spoken result. Where the clipboard is refused the command is
  // selected instead, so one key press still copies it.
  document.querySelectorAll('button[data-copy]').forEach(function (button) {
    var source = document.getElementById(button.getAttribute('data-copy'));
    // The nearest status line: agents.html has a command in several places.
    var place = button.parentElement;
    while (!place.querySelector('[role="status"]')) place = place.parentElement;
    var status = place.querySelector('[role="status"]');

    function selectSource() {
      window.getSelection().selectAllChildren(source);
      status.textContent = 'Selected. Press Ctrl+C or Command+C to copy.';
    }

    // The visible word only: the rest of the button's name is a hidden span.
    var label = button.firstChild;
    var revert;

    function showCopied() {
      status.textContent = 'Copied.';
      label.textContent = 'Copied';
      clearTimeout(revert);
      revert = setTimeout(function () {
        label.textContent = 'Copy';
      }, 1600);
    }

    button.hidden = false;
    button.addEventListener('click', function () {
      if (!navigator.clipboard) return selectSource();
      navigator.clipboard.writeText(source.textContent).then(showCopied, selectSource);
    });
  });
})();
