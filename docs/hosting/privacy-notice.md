<!--
  Source of landing/privacy.html. After a change, run
  node landing/scripts/build-privacy.mjs and commit both files.
-->

# Privacy and cookie notice

> **Draft. Not reviewed by a lawyer.**

Last updated: 24 December 2026.

This notice covers the U8G2GL website at u8g2gl.com and the hosted designer at design.u8g2gl.com. It does not cover the designer you run on your own machine with `npx u8g2gl design`, or the accounts, saved cloud projects and terms of use of the planned beta. Those will have their own, fuller notice before the beta opens.

## Who is responsible

The data controller is Matt McNeill, an individual trading as CB Labs. CB Labs is a name, not a company.

For anything about your data, write to [privacy@u8g2gl.com](mailto:privacy@u8g2gl.com).

## The short version

- The website uses Google Analytics only if you press **Accept**. If you press **Reject**, or nothing, it is never loaded.
- The hosted designer sets no cookies. Your demo project exists only in your browser tab.
- The designer counts how it is used, anonymously and without cookies.
- We do not sell your data, and we show no advertising.

## The website (u8g2gl.com)

### Serving the pages

The site is hosted on Google's Firebase Hosting. Like any web server, it receives your IP address and browser details with each request, to send you the page and to protect the service from abuse. Google keeps this information for a limited period, set out in [Firebase's privacy information](https://firebase.google.com/support/privacy). Our lawful basis is our legitimate interest in running a secure website.

### Google Analytics, only with your consent

If you press **Accept**, the page loads Google Analytics. Google processes this data for us, as our processor. Our lawful basis is your consent.

It collects:

- the pages you view and how you use them, such as scrolling and following links;
- the site that sent you here, and any campaign tags in the address;
- your approximate location (country and town or city), worked out from your IP address, which Google Analytics does not store;
- your device type, operating system, browser, screen size and language;
- a random identifier in a cookie, so that we can tell a returning visitor from a new one.

It sets these cookies:

| Cookie | What it is for | Lasts |
|---|---|---|
| `_ga` | Tells one visitor from another | Up to 2 years |
| `_ga_` followed by a code | Keeps track of the current visit | Up to 2 years |

We have turned off Google's advertising features.

### Your choice

We remember whether you accepted or rejected, in your browser's local storage, under the name `u8g2gl-consent`. It holds only that choice, and it stays until you change it or clear your browser's data.

To change your mind, use **Change your analytics choice** at the foot of the home page. If you withdraw consent, Analytics stops and its cookies are deleted. Withdrawing does not affect what was done before.

### How long Analytics data is kept

- Google Analytics keeps visitor-level data for 14 months.
- We also export it each day to our own database (Google BigQuery). There it is kept indefinitely, but the visitor identifier is removed after 13 months, so that the older history no longer points at any one visitor.

## The hosted designer (design.u8g2gl.com)

The designer sets no cookies, and it never loads Google Analytics.

**Your project.** Nothing is kept. A demo project exists only in your browser tab, and is not sent to us. If you want to keep it, you download it. If you open a zip of your own, it is read in your browser tab and is not sent to us either.

**View settings.** The designer may remember how you have set up your view, such as the sample set, target and canvas overlays you chose, in your browser's local storage. These stay on your device and are not sent to us.

**Usage events.** The designer sends us a small record when something notable happens, such as opening the demo, choosing a sample, opening a zip of your own, making your first edit, downloading a project, being shown that something needs the local designer, or copying its command. A record holds:

- the name of the event, from a fixed list, and for some events one detail, also from a fixed list: which of our samples you opened, whether a download or a zip you opened worked, or why the local designer was suggested;
- the designer's version;
- the name of the site that sent you (such as github.com, never the page), and campaign tags in the address, if they are ones we use;
- your browser family and screen size, in broad groups;
- the time, no finer than the hour.

It holds no identifier, no IP address, no browser identification string, no free text and no project names. Recording events stores nothing on your device. We cannot tell who sent a record, or link two records to the same person, and we keep them indefinitely. As with any web request, your IP address reaches Google's servers that host the designer and receive the events; we do not save it with the record, and we have turned off the request log that would otherwise keep it where the events are received. Our lawful basis is our legitimate interest in learning which parts of the designer are used and where people get stuck.

The demo itself does not contact Google's analytics, sign-in or advertising services.

## If you write to us

We use your email address and message to answer you, and keep them for as long as we need to deal with your request and keep a record of it. Our lawful basis is our legitimate interest in answering you, or a legal obligation where you are using your rights.

## Where your data is held

The data we hold ourselves, the usage events and the Analytics export, is held in Google Cloud's London region. Google Analytics and Firebase Hosting are run by Google, which may process data outside the UK, including in the United States, under the safeguards in its data processing terms.

Links to GitHub take you to GitHub, which has its own privacy statement.

## Your rights

Under UK data protection law you can ask us to:

- tell you what we hold about you and give you a copy;
- correct it or delete it;
- restrict how we use it, or object to our using it;
- give it to you in a form you can move elsewhere.

You can also withdraw consent at any time. Write to [privacy@u8g2gl.com](mailto:privacy@u8g2gl.com). Where data cannot be linked to you, such as the designer's usage events, we may be unable to find or delete it for you.

## Complaints

Please tell us first, so that we can put it right. You can also complain to the Information Commissioner's Office, the UK's data protection regulator, at [ico.org.uk/make-a-complaint](https://ico.org.uk/make-a-complaint/) or on 0303 123 1113.

## Changes

If this notice changes, the new version appears on this page with a new date. If we start using data in a way that needs your consent, we will ask for it.
