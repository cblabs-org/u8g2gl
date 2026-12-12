# A8: child events for the built-in controls — proposed list

Owner (2026-12-12): "I want to change the design rule on this occasion - let's just
do the obvious ones for the controls we have. Can you make a list for me to take a
look at?"

Every event reaches the hook `on_child_event(source, event)` and passes up to the
next ancestor until one handles it. No event adds bytes to an element. All are C++
only; none gets an XML trigger in this work (the three input events already have one).

## Proposed

| Control | Event | Fires when | Today |
|---|---|---|---|
| Any element | `PRESS` | A press reaches it while it has focus | Exists (input); now also reaches the hook |
| Any element | `LONG_PRESS` | A long press reaches it while it has focus | Exists (input); now also reaches the hook |
| Any element | `FOCUS_GAINED` | The focus ring moves onto it | New |
| Any element | `FOCUS_LOST` | The focus ring moves off it | New |
| Switch | `VALUE_CHANGED` | Input toggles it | Exists (input); now also reaches the hook |
| Label | `SCROLL_CYCLE` | `scroll_circular` text wraps round; `scroll` text gets back to its start; text that fits ends its dwell | New (the carousel needs it) |
| Label | `OVERFLOW_CHANGED` | Its text starts or stops being too wide for its box (after a text, font or size change) | New |
| Progress bar | `ANIMATION_DONE` | Its animated fill reaches the value it was moving to | New |
| Clock | `MINUTE_CHANGED` | The time it shows moves to a new minute (also when it first becomes known) | New |
| Clock | `TIME_UNKNOWN` | Its time becomes unknown and it starts showing `--:--` | New |

## Considered and left out

| Control | Why no event |
|---|---|
| Button | Its events are `PRESS` and `LONG_PRESS`, which every element has |
| Glyph | Its index only changes when the application sets it, so the application already knows |
| Box, circle, ellipse, line, hline, vline, pixel, triangle, image | They draw; nothing about them changes by itself |
| Any element: shown or hidden | It changes only through a binding or the application, which already know |
| Clock: every second | A second-by-second event would fire constantly; a class wanting it has its own tick |
