# DB-2 WO4: the scrolling widgets, after an interface review

Status: DRAFT for owner approval.

Owner: "Yes, start it" (the interface review for WO4's widgets).

## The rule (from WO3)

A widget's props describe what it shows, in display terms. Translating a data
source's vocabulary is the application data layer's job, written in
`docs/INTERFACES.md`.

## wd_location_filters — the interface is already right

- **Props today:** `location` and `filters`, two strings, plus timings. Both are
  text to show; neither names a data source. The data layer composes the filters
  text ("via …", "to … [Plat N]"); that rule goes into INTERFACES.md.
- **The behaviour:** the name takes its own width, at most 60% of the box,
  shortened with dots; the filters start straight after it and scroll in the rest
  when they don't fit.
- **What U8G2GL can't do, by design:** a split that depends on the text's
  measured width is runtime layout, which [D-7] rules out. So this stays C++, but
  only the measuring.
- **Becomes layout + C++:** the view is two built-in labels (the name with `dots`,
  the filters with `scroll_circular`: its 25 px/s is the board's 1 px per 40 ms).
  The class measures the name and sets the two labels' boxes; bindings via A5. No
  drawing code.

## wd_message_pool — the interface leaks the data source

- **Props today:** rows of `pool` (the data source a message came from) and `text`,
  plus `interleaved` (on National Rail, the first service's calling points).
- **Finding:** the widget plays the pools' messages in row order, each pool's
  together, so `pool` has no effect on what is shown. It is data-source vocabulary
  only. It goes: the data layer lists the messages in the order to show them.
- **`interleaved`** is a display rule ("show this between messages"), so it stays.
- **Rename** to `wd_message_carousel`: "pool" is the data source's word.
- **What U8G2GL lacks:** a way for C++ to hear that a message has been shown
  through. A8 adds it as an event, with no new attribute (owner: "Why add an entire
  attribute that only c++ uses?").
- **Becomes layout + C++:** the view is one built-in label with `scroll_circular`.
  The class holds the rows; on the label's cycle event it sets the next message,
  which starts again from the box's left after the initial delay.

## U8G2GL additions (WO4a) — each needs owner approval (Q3a)

| # | Addition | Kind |
|---|---|---|
| A8 | **Child events for C++ extensions.** One general hook on every element, `on_child_event(source, event)`, returning whether it handled the event; an unhandled event passes on to the next ancestor, so a widget hears its children however deeply its view nests them. A vtable slot, no per-object bytes; the default does nothing. Events at first: `SCROLL_CYCLE` (new: a label's `scroll_circular` wraps round, or text that fits ends its dwell), and the existing input events `PRESS`, `LONG_PRESS` and `VALUE_CHANGED`, which already fire and now also reach the hook. Further events (an animation finishing, a clock ticking over) are added when a widget needs one, listed in design_spec as candidates. C++ only: no XML `event_cb` trigger for `SCROLL_CYCLE` yet | Runtime C++ only, no schema |
| A9 | Designer: edit a widget's `<bind>` declarations in the widget API view, and an element's `bind_flag_if_*` conditions in the property panel (an enum subject's values offered by name) | Designer only, no schema |

Neither adds schema. A9 closes the two XML-only gaps found
in WO3a (owner principle: no XML-only gaps). Versions: runtime 0.23.0, CLI 0.37.0.

## Departures-board (WO4b)

- `wd_location_filters` and `wd_message_carousel` as above; the 6 screens and the
  sample sets follow (the rows lose `pool`).
- INTERFACES.md gains both widgets' contracts: how the filters text is composed;
  the messages listed in display order (each data source's, then the global ones,
  as the board does now).
- Parity under the owner's rule. Expected changes, recorded not reproduced: the
  gap before a scrolled text comes round (20 px and 30 px on the board) becomes the
  built-in's; a finished message moves on when it has left the box rather than 30 px
  later.
- Measure: 612 lines today (C++ and manifests), C++ expected about 100.

## Decisions for the owner

- **Q1:** rename `wd_message_pool` to `wd_message_carousel` (recommended), or keep
  the name.
- **Q2:** approve additions A8 (the event) and A9 (A9 could instead be its own small U8G2GL
  piece after DB-2).

## Owner question on A8 (2026-12-12)

> "Should we extend this event message for any widget or control that has useful
> events like this to assist with extendability?"

PA: yes for the mechanism (one hook, bubbling, an event list), and the existing input
events through it; new events only when a widget needs one (§1.5).
