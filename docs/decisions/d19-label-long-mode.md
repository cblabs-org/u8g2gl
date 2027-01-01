# [D-19] Text overflow is a label property, not a widget type

**Status**: Decided
**Date**: 2026-09-11
**Decision**: `u8g2gl_label` gains `long_mode="clip|dots|scroll|scroll_circular"`,
default `clip`. `truncate` is deleted. `u8g2gl_scrolling_label` is removed as a
separate widget.

## Context

The design shipped two widgets whose manifests are identical except for three
properties and the `animated` attribute. `text`, `font`, `align`, `truncate`,
`bind_text` and `bind_text_int` are declared verbatim in both
`u8g2gl_label.xml` and `u8g2gl_scrolling_label.xml` — six declarations
maintained in two places.

Worse, overflow behaviour is already expressed *twice* and inconsistently: as a
boolean (`truncate`, clip-or-not) on one widget, and as a whole separate widget
for the third behaviour.

LVGL solves this with one `lv_label` carrying
`long_mode = wrap | scroll | scroll_circular | clip | dots`. §1.4 lists
familiarity with LVGL Pro as a design principle, and here that principle and the
engineering both point the same way.

## Decision

One class. `long_mode` is an enum property on `u8g2gl_label`:

| Value | Behaviour |
|---|---|
| `clip` | Hard clip at the widget bounds. **Default** |
| `dots` | Truncate with an ellipsis |
| `scroll` | Marquee, reversing at each end |
| `scroll_circular` | Marquee, wrapping continuously |

`wrap` is **not** offered — U8G2GL labels are single-line. This is a deliberate
omission from LVGL's set and must be documented, because a user arriving from
LVGL will try it.

`truncate` is deleted. Note it is declared on `u8g2gl_obj`, not on the label, so
its removal touches the base class and the style — see the remediation notes.

## Rejected: one tag, two classes

An earlier proposal kept both C++ classes and had the generator choose between
them from the `long_mode` value. Rejected for three reasons:

1. **It relocates the duplication rather than removing it** — the copy-paste
   moves from the manifests into C++.
2. **`extends` stops being determinate.** `wd_scrolling_message_pool extends
   u8g2gl_scrolling_label` works today because the class has a name. If one tag
   maps to two classes by prop value, `extends="u8g2gl_label"` means nothing
   specific.
3. **[D-17] cannot express it.** The manifest is *data*; a tag-to-class rule
   keyed on a property value is a special case inside the generator, which is
   exactly what [D-17] exists to prevent.

## Cost accepted

Every label carries the scroll state, whether it scrolls or not. Measured
against the shipped classes:

| Class | Instance members |
|---|---|
| `u8g2gl_label` | `text_` — 4 bytes on a 32-bit target |
| `u8g2gl_scrolling_label` | plus `last_scroll_ms_`, `scroll_x_`, `message_width_`, `initial_delay_ms_`, `static_dwell_ms_`, `scroll_px_per_sec_`, and three flags — approximately 20 bytes |

**Measured after implementation (PR-3R WO2): `sizeof(u8g2gl_label)` is 80 bytes
on a 64-bit host, against 56 for the old label and 72 for the old scrolling
label — a delta of +24, not +16.** The estimate below missed `long_mode_` and an
`overflow_` flag, neither of which either old class needed. Recorded here rather
than quietly left, because §1.3 forbids a cost claim the budget cannot
substantiate, and the original estimate no longer can.

The estimate as written was roughly **16 bytes per label instance**, and less in practice: `dots` mode
needs text measurement too, so `message_width_` and `needs_layout_` are shared
rather than added. Twenty labels on a busy screen is about 320 bytes against a
floor of 16 KB usable RAM ([D-1]).

The one case that would change this answer — a large array of labels, where 96
cells would cost 1.5 KB — does not arise: that case is already a custom widget
with packed cell storage (`wd_service_list`), not 96 label objects.

## Consequences

- `u8g2gl_scrolling_label` is deleted: header, implementation, manifest, tests
  and its `CMakeLists.txt` entry.
- `wd_scrolling_message_pool` extends `u8g2gl_label` instead.
- `scroll_px_per_sec`, `initial_delay_ms` and `static_dwell_ms` are meaningless
  when `long_mode` is `clip` or `dots`. The property panel needs `visible_when`,
  which [ui_spec.md §9](../ui_spec.md) does not yet have. Additive schema.
- Schema 0.4, shared with [D-18].


## Amendment — 2026-09-13, after WO2

**The migration mapping in this record and in design_spec §15.4 was wrong.**
`<u8g2gl_scrolling_label>` mapped to `long_mode="scroll"`, but that widget
*wrapped continuously* — its own source says it wraps "to re-enter smoothly from
the right edge". Continuous wrapping is `scroll_circular`. The mapping is
corrected to `scroll_circular`.

The semantics table is **not** the error and is unchanged: it matches LVGL
exactly, where `LV_LABEL_LONG_SCROLL` bounces and `LV_LABEL_LONG_SCROLL_CIRCULAR`
wraps, and §1.4 makes that familiarity a goal.

The consequence is that **nothing implements reversing scroll yet**. WO2
implemented what the migration table asked for, so `scroll` currently wraps.
That is a defect against this record, tracked as WO2b — not a redefinition of
`scroll`. Defining `scroll` as wrapping would diverge from LVGL silently, on the
identifier an LVGL user is most likely to reach for, which is worse than a
missing mode.

Credit where due: the worker flagged the contradiction rather than inventing
bounce timing that no document specified.

## Amendment — 2026-09-16, after PR-04 WO5a

**`bind_text_int` no longer exists.** This record's context section describes
`bind_text` and `bind_text_int` as separate declarations. PR-04 WO5a removed the
second: a binding name may now be declared once per accepted subject type, so
`u8g2gl_label.xml` declares `bind_text` twice — `type="string"` and `type="int"` —
both naming the same `bind_text` setter. §8.4 always described binding an int
through `bind_text`; `bind_text_int` was manifest vocabulary the spec never had.

The text above is left as written: it records what was true when the decision was
taken.

## Amendment — 2026-12-24, M-2 WO1: one tag, two classes

**The element is unchanged; its C++ is now two classes.** `<u8g2gl_label>`
compiles to `u8g2gl_label`, or to `u8g2gl_scroll_label`, derived from it, when
it scrolls or when its `long_mode` is not known at generation. The owner
approved this with M-2, "pay for use", whose measurements showed what this
record had not costed: the scrolling code is linked into every firmware with a
label, whether or not one scrolls, on top of the 16 bytes per label.

It is what "Rejected: one tag, two classes" above turned down. Each reason, and
what answers it now:

1. *It relocates the duplication into C++.* The scrolling class derives from the
   plain one and shares its measuring and drawing through three virtual hooks.
   Nothing is copied.
2. *`extends` stops being determinate.* It is determinate by the same rule as a
   label: a layout + C++ widget's generated base is the scrolling class when any
   instance needs it. A C++-only widget's author names the class it derives from,
   as before.
3. *[D-17] cannot express it.* It can: the label's manifest declares the class,
   the values that need it and the props only it has, in a `<variant>`, and the
   generator reads that and knows no element by name. A project manifest may not
   declare one, so no schema changes.

A label that does not scroll is 52 bytes on a 32-bit target, from 68; one that
does is still 68. The text above is left as written: it records what was true
when the decision was taken.

## Amendment — 2027-01-01, project 2.7: `wrap` is offered

The owner accepted multi-line labels for schema 1.1. What this record gave as the reason
against them, that labels are single-line, was a choice and not a limit: a label needs no
runtime layout to find where its lines end, only its width. `long_mode="wrap"` compiles
to `u8g2gl_wrap_label`, derived from `u8g2gl_label` as the scrolling class is, so a label
that does not wrap is the same size as before. The text above is left as written.
