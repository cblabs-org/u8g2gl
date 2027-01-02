# 3.7: opening a screen as a pop-up

**Status: approved to build, 2027-01-02, once 1.3 has shipped. Nothing is built.** It follows
[3.6's report](../3.6-popup-study/REPORT.md), with one change by the owner: a screen is a pop-up because
of how it is opened, not what it is.
**Roadmap:** not in it yet. 3.7 is a working number, for the roadmap session to settle.
**Branch:** `project/3.7-popup`. It starts from `phase-3`, or from `next` if 1.3 has shipped.
**Ships:** decision 28.

## What someone will be able to do

Ask a question, or show an alarm, over a screen that keeps running:

![A question drawn over a screen that keeps running](../3.6-popup-study/popup.png)

```xml
<!-- In the screen that asks -->
<u8g2gl_button name="erase" ... text="Erase">
    <screen_load_event screen="confirm" popup="true" />
</u8g2gl_button>

<!-- An ordinary screen -->
<screen name="confirm">
    <view>
        <u8g2gl_box name="clear" x="14" y="12" width="100" height="40" draw_color="0" />
        <u8g2gl_box name="edge" x="14" y="12" width="100" height="40" filled="false" />
        <u8g2gl_label name="ask" ... text="Erase it all?" />
        <u8g2gl_button name="no" ... text="No"><screen_back_event /></u8g2gl_button>
        <u8g2gl_button name="yes" ... text="Yes">
            <event_cb callback="on_erase" />
            <screen_back_event />
        </u8g2gl_button>
        <focus_ring><focus name="no" /><focus name="yes" /></focus_ring>
    </view>
</screen>
```

```cpp
u8g2gl_screen_popup(&ui_screen_confirm);  // from a sketch, over the current screen
u8g2gl_screen_load(&ui_screen_confirm);   // the same screen on its own, as today
```

`<screen_back_event>` closes it either way.

## Where we start from

- **In firmware, little is missing.** Loading a screen already sends the knob and buttons to it alone,
  and remembers the screen before and its focus. A pop-up only has to run and draw that screen first.
- **The canvas is the work.** `wasm/bridge.cpp` keeps one screen's elements in about ten separate
  variables, and destroys them when another screen is shown.
- **The specification rules pop-ups out** (`ui_spec.md` §7.3) until there is a decision on drawing
  order, focus and closing. This project writes that decision record.

## Rulings

1. **What is behind is the screen it was opened from,** whichever that was. It is ticked and drawn each
   frame, then the pop-up over it, so values and animations behind carry on. The button behind does not
   look focused meanwhile.
2. **Focus:** the pop-up's first button that can take it. Put the safe answer first. Closing returns to
   the button it was opened from.
3. **Closing** is `<screen_back_event>`. **A long press** does nothing unless a button has an event for
   it, as on any screen.
4. **It clears its own space,** with a box of `draw_color="0"`. Anything it does not cover stays in
   sight, so a pop-up can be any shape. A new pop-up in the designer starts with the box, its edge, a
   question and two buttons, so nobody has to know this.
5. **Any screen can be opened either way.** The runtime remembers how each was opened. With no screen
   before it, a pop-up is drawn on an empty display.
6. **In the designer and in `u8g2gl render`,** a screen that an event opens as a pop-up is drawn over
   the first screen that does so, in file order. The canvas can show another behind, or none, which is
   also how a screen that only a sketch opens is given one. This is a view setting, never written in
   the XML. Only the screen's own elements can be selected and moved.
7. **Two new checks, both warnings,** on an event that opens a pop-up: its screen has no button that can
   close it, load a screen or call the sketch, so whoever opened it is stuck; or nothing in it clears
   any space, so it would be drawn through what is behind.
8. **Input preview works as on the device:** open it, answer it, and go back.
9. **The screen behind stays open.** From 3.8, a screen can name a function for opening and one for
   closing. Opening a pop-up calls the pop-up's `on_open` and not the `on_close` of the screen behind,
   which is still running; closing it calls the pop-up's `on_close` and not the other's `on_open`. So a
   scan carries on behind a question. A screen loaded from the pop-up does close both.

## What it costs

**Not measured for this design.** The prototype of the first one, where the screen itself was marked,
took 192 bytes of flash and no RAM more than the same question on a full screen. Remembering how each
screen was opened should add a few bytes of RAM. The aim is nothing for firmware that never opens a
pop-up. WO1 measures both before the rest is built, and the owner is told if either is missed.

**Time:** a frame draws both screens, so it takes longer to draw. Sending it takes the same. Something
moving behind a pop-up keeps sending frames, even where the pop-up covers it.

## Work orders

One worker at a time. Each ends with its own tests passing.

### WO1: runtime, schema and generator

`u8g2gl_screen_popup()`, `popup` on `<screen_load_event>`, the checks, the generated event tables, and the
decision record. Costs are measured first.

**Done when** tests on real U8g2 cover opening and closing with the focus returning; a value and a
spinner changing behind; a pop-up over a pop-up (decision 27); a pop-up with nothing behind; one
screen opened both ways; each screen's functions called as ruling 9 says; a screen loaded over a pop-up, and back; the sleep time when only the screen behind has work; and a project with
no pop-up generates what it did before, apart from version numbers.

### WO2: the canvas and `u8g2gl render`

The elements of a built screen gathered into one structure, as a change of its own with every existing
test passing. Then a second one behind.

**Done when** the canvas, the picture from `render` and the firmware match pixel for pixel, with the
pop-up just opened, over each screen that opens it, and after an answer. The timing tests for dragging
and typing still pass, with a pop-up open over the busiest sample.

### WO3: the designer's controls

A *Pop-up* switch on the event that opens a screen; *New screen…* offers a question to start from; a
choice of what is behind.

**Done when** the question above can be made, opened from a button and tried without typing XML.

### WO4: documents, example, sizes and board test

A section in the reference and in the agents' guide, which is at its word limit, so other words go; an
"About to erase" question in an existing example; measured sizes; a board test. Then the full suites
once, one heavy job at a time, and the pull request.

## Boundary

**In:** the above. **Out:** a message that closes itself (a hidden container does that today, and the
documents will show it); dimming what is behind; animation as it opens; returning the answer as a value
(each button calls the sketch);
making the sketch wait for the answer, as `vbModal` does in Visual Basic, which would stop the screen behind.

## Risks

- **WO2 touches the code under every canvas.** That is why the tidying is a step of its own, checked
  before anything new is added.
- **Each edit to a pop-up builds two screens.** The timing tests may need it done only when the screen
  behind has changed.
- **Overlap:** other phases also change the designer. Merge `next` in before WO2 and before the pull
  request.

## Decisions for the owner

| # | Decision | Recommended | The alternative |
|---|---|---|---|
| 26 | Where a pop-up is asked for, and the name. **Permanent once released** | **On the opening: `popup="true"` on `<screen_load_event>`, and `u8g2gl_screen_popup()`.** The owner's own design: one screen can be used both ways. It replaces `popup="true"` on `<screen>`, approved earlier the same day | On the screen: simpler inside, but a screen is then always a pop-up |
| 27 | May a pop-up open over another? | **Yes, up to the four screens already remembered.** A sketch can't always know a question is open when an alarm goes off | No: the alarm would replace the question's view of the screen behind, or be refused. Slightly simpler |
| 28 | When it ships | **After 1.3,** so that 1.3 waits only for your board tests. It then needs a schema number of its own, which is yours to choose, as is the release | In 1.3, with no new schema number. 1.3 then waits for the canvas work, the riskiest part of this |

## What was checked, and what was not

**Tried** in a throwaway prototype on this computer: opening, answering, the focus returning and a
spinner turning behind. **Compiled** for one board, for the sizes. **Read in the source:** the canvas,
`render`, the screen's panel and the checks. **Not done:** the design as it now
stands was not tried; nothing was run on a board; a pop-up over a pop-up was not tried; and no canvas
work was tried.

## Status log

| Date | Event |
|---|---|
| 2027-01-02 | The owner accepted the design in 3.6's report, and asked for this plan |
| 2027-01-02 | Drafted for the owner's review |
| 2027-01-02 | The owner merged this plan, then **approved it in the phase 3 session** ("approved."), with decisions 26 to 28 as recommended: `popup="true"`, a pop-up may open over another, and it ships after 1.3. Its release and schema numbers are still the owner's to choose |
| 2027-01-02 | **Changed by the owner:** a screen is opened as a pop-up, rather than being one, so that one screen can be used both ways. Decision 26 is replaced. 27 and 28 stand |
| 2027-01-02 | Ruling 9 added with 3.8's approval, whose plan asked for it |
