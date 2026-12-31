# The landing page: engagement plan

What `u8g2gl.com` says from top to bottom, and why someone would keep reading.
The look is in [`brand-guidelines.md`](brand-guidelines.md), and
[`mock-up.html`](mock-up.html) shows the page. What the page must contain was
decided in [`hosting_design.md`](../hosting_design.md) §5.3; this plan orders it
and writes it.

## The visitor

Someone with a small OLED on the desk, who has written `u8g2.drawStr(0, 24, …)`,
flashed it, seen it two pixels out, and done it again. They decide in seconds,
trust specifics and dislike marketing. They ask, in this order:

1. What is this? 2. Does it make screens as good as I need? 3. How does it work?
4. Can I try it without commitment? 5. Can I rely on it?

The page answers them in that order. **Its one goal is to get them into the
designer**, and its second is to get them into tutorial 1.

## Top to bottom

### 1. Header

Wordmark, "by CB Labs", then AI agents, Tutorials, Reference and GitHub. It isn't sticky.

### 2. Hero

> **Design the screen. Ship the C++.**
>
> U8G2GL is a visual designer for monochrome displays. Lay out your screens in
> the browser, pixel for pixel, and generate readable, heap-free C++ that draws
> them with U8g2.
>
> **[Try it now]** [Build your first screen]
>
> No account and nothing to install. Your project stays in the tab.
>
> Built on **U8g2** by **Oli Kraus**. *(both are links)*

**The picture is the departures board from tutorial 2**, 256×64, as large as a
whole-number scale allows. It is the best answer to "is it good enough?": columns,
a clock, a long name shortened with dots and a message line, on a display people really buy. The
caption says it is drawn by the runtime and that you build it in tutorial 2, so
the picture is also an invitation.

It may start up once: the wordmark for a second, then the board. The frames must
be captured from the runtime. Within five seconds it is still
(guidelines §9). The still board ships first, and the sequence is an extra.

When the owner has a good photo or clip of the board on a real panel, it takes
this place, because a real screen beats a drawn one.

### 3. How it works

> **From markup to pixels to firmware**

Three steps side by side, all showing *the same label* from tutorial 1:

| | Shows | Says |
|---|---|---|
| **Describe it** | The label's XML | Screens are plain XML files in your project, easy to read, compare and review |
| **See it** | "Hello, Fernbrook" on a display | Drag, nudge and align on a canvas drawn by the same runtime your firmware uses |
| **Ship it** | `ui_set_greeting("Hello, Fernbrook")` | Generated C++ you can read and commit. Your firmware sets values, and the screen follows |

The full designer screenshot follows, on wide screens and phones alike, with
today's caption: "Edit the XML or drag on the canvas: the two stay in step."

**Then the agent**, a short section of its own (from CLI 1.1.0):

> **Or let your AI agent draft it**

It says what the agent does and what is left to you, and its button goes to
`agents.html`, which has the steps for Claude Code and Antigravity. The button is
secondary, and the hero does not change.

### 4. Three ways in

Cards, in this order: **Try it now**, **Use it locally**
(`npx u8g2gl design`, with Copy), **Join the beta** (a link to the designer, which
asks for the sign-in; it says what an account gives today, and nothing planned).
Trying costs least, so it comes first and is the only primary button.

Keep the present note that U8G2GL isn't on npm yet, with its link to the
quickstart, until it is.

### 5. Learn

> **Learn by building something real**

One card per tutorial, **each showing its finished screen**. People choose the
one that looks like their project.

| Card | Line under it |
|---|---|
| 1. Your first screen | One label, bound to a value your firmware sets. About 30 minutes |
| 2. A departures board | A clock, a scrolling message and a widget of your own. About 45 minutes |
| 3. A settings menu | Screens, buttons and a focus ring. About 45 minutes |
| 4. A layout + C++ widget | A list your own C++ class fills. About an hour, on your own machine |

The whole card links to the tutorial, on GitHub for the beta. Once the demo
exists, cards 1 to 3 gain a second link, "Start in your browser" (Q20). Under the
cards, two plain links: Quickstart and Reference.

### 6. Built on U8g2

A section of its own, with the same heading size and space as the others.

> **Built on U8g2, by Oli Kraus**
>
> Every pixel U8G2GL draws goes through U8g2, the monochrome graphics library that
> Oli Kraus has published since 2015. The drivers for all those displays, and the
> drawing underneath your screens, are his work and that of U8g2's contributors.
> U8G2GL adds the layer on top. Without U8g2 there would be nothing to add it to.
>
> Thank you, Oli.
>
> **[Visit U8g2 on GitHub]** [Read its manual]

The button goes to `https://github.com/olikraus/u8g2`, the manual to
`https://github.com/olikraus/u8g2/wiki`. Both are secondary buttons. It comes
straight before the proof points because the first of them, the display
catalogue, is U8g2's.

**Worth doing before launch:** the owner writes to Oli Kraus, shows him the page
and asks whether he is happy with the wording and how his name is written.

### 7. Proof

> **Built to be trusted with your firmware**

Short, checkable statements:

| Statement | Source, to check again before each release |
|---|---|
| **The canvas is the runtime.** The designer runs the real library, compiled to WebAssembly | Tutorial 1, "Why Emscripten?" |
| **1,637 display setups**, across 81 controllers | `u8g2gl catalogue` (`docs/reference/cli.md`). Changes with the U8g2 version |
| **No heap.** The generated C++ allocates nothing at run time, and tells you what it costs | `cli/README.md`; `generate`'s report |
| **Open source.** MIT licensed, with every tutorial step tested on each change | `LICENSE`; `docs/testing.md` |

Add when true: photos of real hardware, and Arduino IDE support, which §5.3 lists
as a proof point for the beta.

**Don't claim yet:**
- that the tutorials have been run on a board. Tutorial 1 says its code was
  compiled for an ESP32 but not run on one;
- numbers of users, stars or downloads;
- any endorsement by U8g2 or its author.

### 8. Footer

Privacy notice, "Change your analytics choice", `privacy@u8g2gl.com`, the
licence, the source. Then "Made by CB Labs" with its logo, the copyright line,
and "Built on U8g2 by Oli Kraus", with links, saying that U8G2GL isn't
affiliated with it.

## How the page pulls people in

- **Every picture leads somewhere.** The hero to tutorial 2, each tutorial card
  to its tutorial.
- **One story throughout.** Fernbrook is in the hero, in tutorial 1 and in
  tutorial 2, so what they saw first is what they end up making.
- **The way back.** Each tutorial ends with the next one's finished screen, and
  opens with a way into the designer.
- **Nothing in the way.** No sign-up, pop-up or newsletter. The consent banner is
  the only interruption, and refusing is as easy as accepting.

## Knowing whether it works

The links into the designer already carry campaign tags. Add `utm_content` to say
which button was used: `hero`, `ways-in`, `beta`, or `tutorial-1` to `tutorial-3`. That
answers the useful question, which part of the page sends people on, with no
extra tracking. Visits to the page itself are counted only for people who accept
analytics, so compare proportions, not totals.

## Changes from today's page

For the restyling work order:

1. Styles from `tokens.css`; the logos, favicon and CB Labs credit.
2. New hero text and picture; the screenshot of "Hello, Fernbrook" moves to
   "How it works".
3. **Learn lists tutorials 2 to 4.** Today it lists only the first and says more
   are being written, but all four are now on `main`.
4. The proof section is new.
5. **The credit to Oli Kraus is new**, in the hero, in its own section and in the
   footer. Today's footer says only "a separate library by its own authors". The
   footer also names CB Labs.
6. A link-preview image (1200×630): the wordmark over the board, on `#111214`.
