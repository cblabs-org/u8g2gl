# 3.6: Pop-up study

**Status: a report, 2027-01-02. The owner accepted the design the same day. Nothing is built: it needs
a plan of its own, which the owner approves before any code.**

![A question drawn over a screen that keeps running](popup.png)

*From a throwaway prototype, using the runtime's own drawing. The spinner behind it keeps turning.*

## Recommendation

**Build it, as an ordinary screen that is drawn over the one it was opened from, and after 1.3.**
One attribute on `<screen>`, and no new element. Opening, closing, the focus and the way back are
what screens already do.

- **In firmware** it costs 192 bytes of flash and no RAM more than the same
  question on a full screen. Nothing for firmware that does not use it.
- **The work is mostly in the designer,** whose canvas holds one screen at a time and would need two.
- **Not in 1.3:** a full-screen question already works, so nobody is stuck without it.

**A message with no buttons needs nothing built.** A hidden container does it today, without taking
the focus. That could be a short example in the documents.

## What works today

Three ways to ask "Erase it all?", each pressed through on this computer with the real runtime.

| | Hidden container | Its own full screen | Drawn over (prototype) |
|---|---|---|---|
| What is behind stays in sight, and running | Yes | **No** | Yes |
| On opening, the first button has the focus | **No:** nothing does, and the first press is ignored | Yes | Yes |
| The buttons behind can't be reached | Only if each has a condition that disables it | Yes | Yes |
| On closing, the focus returns | **No:** the next turn goes to the first button | Yes | Yes |
| Can be opened from several screens | No: it is written into each | Yes | Yes |
| Extra RAM, bytes | 208 | 104 | 104 |
| Extra flash, bytes | 2,740 | 1,912 | 2,104 |

The sizes are for the whole question: its label, two buttons, box and events. They were measured on
the Arduino Nano ESP32, against the same screen with no question.

The container's trouble is the focus. A screen has one focus ring, and a sketch has no supported way
to move the focus to a button it names.

## How the prototype works

- The pop-up is a screen. `<screen_load_event>` opens it and `<screen_back_event>` closes it. A
  sketch can open it too, with `u8g2gl_screen_load()`, as an alarm would.
- Going to a screen already remembers the one before, and which button had the focus. The prototype
  adds two small functions that run and draw that remembered screen first. Only the pop-up's own
  generated code calls them, so they are not in other firmware. They add no variables.
- The pop-up clears its own space with a box of `draw_color="0"`, which works today.

## The questions the outline asked

1. **What does the runtime need?** The two functions above. No overlay, and no change to drawing order.
2. **Where does the focus go?** To the pop-up's first button, so put the safe answer first. It
   returns to the button that opened it. **A long press** does nothing unless the design gives the
   button an event for it, as on any screen. `<screen_back_event trigger="long_press">` makes it cancel.
3. **What if the screen beneath changes?** New values appear behind the pop-up as they arrive. If the
   sketch loads another screen, that covers the pop-up, and going back returns to it. If it uses
   `u8g2gl_set_active_screen()` instead, the pop-up is gone and the remembered screens stay, as now.
   This is read from the code, not tried.
4. **How far do today's parts go?** The table above.
5. **What do others do?**
   - [LVGL](https://lvgl.io/docs/open/9.4/details/widgets/msgbox) draws a modal message box on a layer
     above every screen. With a knob, the focus is left to the sketch, which
     [points the knob at another group](https://lvgl.io/docs/open/9.4/details/main-modules/indev/groups/).
     People on its forum report the
     [knob still reaching what is beneath](https://forum.lvgl.io/t/message-box-modal-lock-focus/6822),
     in older versions.
   - [U8g2](https://github.com/olikraus/u8g2/wiki/u8g2reference) has `userInterfaceMessage()`, which
     waits for an answer. Everything else stops meanwhile.
   - [ThingPulse's OLED library](https://github.com/ThingPulse/esp8266-oled-ssd1306) has overlays:
     a fixed clock, say, over changing screens. Its README mentions no input for them.
   - [GEM](https://github.com/Spirik/GEM): no pop-up found in its README, which was not read in full.

## What building it would take

| Part | Size | What |
|---|---|---|
| Runtime | Small | The two functions, and the rule for a pop-up over a pop-up |
| Schema, checks, generator | Small to medium | The attribute, and what is reported when it can't work |
| Designer canvas and `u8g2gl render` | **The largest** | `wasm/bridge.cpp` builds the elements of one screen and destroys them on a change. It would have to keep two, and editing must still select only the pop-up's |
| Designer controls | Small | The attribute's field, and which screen to show behind while editing |
| Tests, documents, example | Medium | As for any project |

**Found on the way:** the prototype would loop for ever if a pop-up opened another pop-up, because
both look at the same remembered screen. A real one must draw each in turn, or refuse the second.

## Still to decide

Three decisions come with its plan: the attribute's name, which is permanent (`over="true"` is a
working name only); whether a pop-up may open another; and which release it goes in.

## Limits of this study

The prototype ran on this computer and was compiled for one board, the Arduino Nano ESP32. It was not
run on a board. How long the designer work would take was judged by reading the code, not tried.
