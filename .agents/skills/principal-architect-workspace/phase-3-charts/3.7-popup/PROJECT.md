# 3.7: pop-up screens

**Status: approved to build, 2027-01-02, once 1.3 has shipped. Nothing is built.** It follows the design
in [3.6's report](../3.6-popup-study/REPORT.md).
**Roadmap:** not in it yet. 3.7 is a working number, for the roadmap session to settle.
**Branch:** `project/3.7-popup`. It starts from `phase-3`, or from `next` if 1.3 has shipped.
**Ships:** decision 28.

## What someone will be able to do

Ask a question, or show an alarm, over a screen that keeps running:

![A question drawn over a screen that keeps running](../3.6-popup-study/popup.png)

```xml
<screen name="confirm" popup="true">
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

A button opens it with `<screen_load_event screen="confirm" />`, as it opens any screen. A sketch opens
it with `u8g2gl_screen_load(&ui_screen_confirm)`. Only `popup` is new.

## Where we start from

- **In firmware, little is missing.** Loading a screen already sends the knob and buttons to it alone,
  and remembers the screen before and its focus. A `popup` only has to run and draw that screen first.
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
5. **Opened with nothing before it,** it is drawn on an empty display. `u8g2gl_set_active_screen()` does
   not remember the screen it leaves, so the documents say to open a pop-up with a load.
6. **In the designer and in `u8g2gl render`,** it is drawn over the first screen that opens it, in file
   order. The canvas can show another, or none: a view setting, never written in the XML. Only the
   pop-up's own elements can be selected and moved.
7. **One new check, a warning:** a pop-up whose buttons can't close it, load a screen or call the
   sketch. Whoever opened it would be stuck.
8. **Input preview works as on the device:** open it, answer it, and go back.

## What it costs

Measured with the prototype on the Arduino Nano ESP32: **192 bytes of flash and no RAM** more than the
same question on a full screen. Decision 27 would add about 1 byte of RAM and a little flash
(estimated). Nothing for firmware without a pop-up: only a pop-up's generated code calls the new
functions. The finished code is measured again on three boards.

**Time:** a frame draws both screens, so it takes longer to draw. Sending it takes the same. Something
moving behind a pop-up keeps sending frames, even where the pop-up covers it.

## Work orders

One worker at a time. Each ends with its own tests passing.

### WO1: runtime, schema and generator

The two functions, the attribute, the check, the generated calls, and the decision record.

**Done when** tests on real U8g2 cover opening and closing with the focus returning; a value and a
spinner changing behind; a pop-up over a pop-up (decision 27); a pop-up with nothing behind; a screen
loaded over a pop-up, and back; the sleep time when only the screen behind has work; and a project with
no pop-up generates what it did before, apart from version numbers.

### WO2: the canvas and `u8g2gl render`

The elements of a built screen gathered into one structure, as a change of its own with every existing
test passing. Then a second one behind.

**Done when** the canvas, the picture from `render` and the firmware match pixel for pixel, with the
pop-up just opened, over each screen that opens it, and after an answer. The timing tests for dragging
and typing still pass, with a pop-up open over the busiest sample.

### WO3: the designer's controls

A Pop-up switch on the screen's own panel; *New screen…* offers a pop-up; a choice of what is behind.

**Done when** the question above can be made, opened from a button and tried without typing XML.

### WO4: documents, example, sizes and board test

A section in the reference and in the agents' guide, which is at its word limit, so other words go; an
"About to erase" question in an existing example; measured sizes; a board test. Then the full suites
once, one heavy job at a time, and the pull request.

## Boundary

**In:** the above. **Out:** a message that closes itself (a hidden container does that today, and the
documents will show it); dimming what is behind; animation as it opens; returning the answer as a value
(each button calls the sketch).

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
| 26 | The name. **Permanent once released** | **`popup="true"` on `<screen>`:** the word people will look for, and it stays an ordinary screen | `over="true"`: says what it does, but is hard to search for. Or a `<popup>` file of its own: clearer in a list of files, and much more work for the same result |
| 27 | May a pop-up open over another? | **Yes, up to the four screens already remembered.** A sketch can't always know a question is open when an alarm goes off | No: the alarm would replace the question's view of the screen behind, or be refused. Slightly simpler |
| 28 | When it ships | **After 1.3,** so that 1.3 waits only for your board tests. It then needs a schema number of its own, which is yours to choose, as is the release | In 1.3, with no new schema number. 1.3 then waits for the canvas work, the riskiest part of this |

## What was checked, and what was not

**Tried** in a throwaway prototype on this computer: opening, answering, the focus returning and a
spinner turning behind. **Compiled** for one board, for the sizes. **Read in the source:** the canvas,
`render`, the screen's panel and the checks. **Not done:** nothing was run on a board, a pop-up over a
pop-up was not tried, and no canvas work was tried.

## Status log

| Date | Event |
|---|---|
| 2027-01-02 | The owner accepted the design in 3.6's report, and asked for this plan |
| 2027-01-02 | Drafted for the owner's review |
| 2027-01-02 | The owner merged this plan, then **approved it in the phase 3 session** ("approved."), with decisions 26 to 28 as recommended: `popup="true"`, a pop-up may open over another, and it ships after 1.3. Its release and schema numbers are still the owner's to choose |
