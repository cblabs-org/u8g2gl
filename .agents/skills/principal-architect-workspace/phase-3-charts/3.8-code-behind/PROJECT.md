# 3.8: easier code behind a screen

**Status: approved to build, 2027-01-02.**
**Roadmap:** 3.8, added to `next` on 2027-01-02.
**Branch:** `project/3.8-code-behind`, from `phase-3`.
**Ships:** in 1.3.0, with schema 1.2, as the owner decided ("in it please").

## What someone will be able to do

Read a value back, and be told when a screen opens and closes:

```xml
<screen name="networks" on_open="start_scan" on_close="stop_scan">
```

```cpp
void start_scan(u8g2gl_screen& screen) {
    ui_set_scanning(true);
    WiFi.scanNetworks(true);          // starts the scan, and does not wait for it
}

void stop_scan(u8g2gl_screen& screen) {
    WiFi.scanDelete();
    ui_set_scanning(false);
}

void on_save(u8g2gl_obj& target, u8g2gl_trigger_t trigger) {
    if (ui_get_mode() == UI_MODE_HIGH) {   // no copy of the mode kept in the sketch
        // ...
    }
}
```

And read, in `ui.hpp`, what each name is:

```cpp
// <u8g2gl_label>. Shows the value 'status': change it with ui_set_status().
// Text set here is not shown.
extern u8g2gl_label& ui_main_status;
```

## Where we start from

- **Opening and closing are already there.** Every generated screen has an `activate` and a `deactivate`
  function, called at the right moments. All are empty.
- **A value can be read today,** with `ui_subject_mode.get()`. It is only shown in passing in tutorial 3, and for
  an enum it returns a plain number.
- **A bound label ignores `set_text()`.** The binding is read first, so nothing happens and nothing says so.
- **Changing screen inside one of these functions goes wrong today.** From `deactivate` it would call
  itself for ever. From `activate`, the screen that was left takes the focus. Nobody meets this while the
  functions are empty, so this project has to deal with it.

## Rulings

1. **`ui_get_<value>()` for every single value:** a number, words, on or off, a time, and an enum, which
   comes back as its own type. Words are returned as a pointer to the value itself, so they change when it
   does. **A series gets none:** it has many readings, and `ui_subject_<name>.get(i)` reads one.
2. **An old design never stops building because of a getter.** No design can have a screen named
   `get`, which was reserved already, so a getter's name can never clash.
3. **Open** runs just before a screen's first frame, so a value set in it is there from the start. This
   includes the first screen, when the sketch shows it in `setup()`. **Close** runs when another screen is
   about to replace it.
4. **Neither may wait.** The old picture stays on the display until the function returns. The guide says so,
   and shows starting a job and finishing it later.
5. **Changing screen inside them is safe.** From open, the new screen wins. From close, the change already
   under way wins: the screen asked for is opened and closed again. No screen is active while one closes.
6. **One function may serve several screens;** it is told which. The same name cannot be both a screen's and
   an event's function, because they take different arguments. That is an error, in plain words.
7. **Comments in `ui.hpp`** say, for each named object, which element it is and which values it follows, and for
   each value, what reads it and sets it.
8. **In the designer,** *When it opens* and *When it closes* are on the screen's own panel. Input preview lists
   them as called, as it does a button's.
9. **Nothing watches a value from a sketch.** The guide says so, and what to do instead: react where the value
   is set, or in an event. Supporting it would cost about 8 bytes of RAM for each value watched, and is left
   for later, as the roadmap says.

## What it costs

Estimates, from reading the code. WO1 measures them.

| | RAM | Flash |
|---|---|---|
| A getter that is used | 0 | About 10 bytes |
| A getter that is not used | 0 | 0: the linker drops it |
| A screen's open or close function | 0 | About 10 bytes, and your own code |
| Ruling 5, in every firmware | 0 | About 20 bytes |
| Comments, and everything else | 0 | 0 |

The 20 bytes are an exception to "costs nothing unless used". The alternative is a warning in the
manual about something that would hang a board.

## Work orders

One worker at a time. Each ends with its own tests passing.

### WO0: bring `next` into `phase-3`

1.2.3 is in `next`, and about 30 hand-written files conflict, several of which this project edits. Merging
first means settling them once. 1.3's handover needs it anyway.

**Done when** the full suites pass on `phase-3`, still at 1.3.0.

### WO1: runtime, schema and generator

The getters, the comments, `on_open` and `on_close`, ruling 5, and the checks. Costs measured on three boards.

**Done when** tests on real U8g2 cover the order of calls on loading, going back and the first screen; a value
set on opening showing in the first frame; changing screen from each function; and a project that uses none of
it generating the same code apart from the getters, the comments and version numbers.

### WO2: the designer

The two fields on the screen's panel, and input preview. The downloaded sketch includes an empty function for
each, as it does for a button.

**Done when** the example above can be made without typing XML, and compiles as downloaded.

### WO3: documents and example

- **A new tutorial, *Ask a question and act on the answer*:** open a screen, take the answer in a callback, go
  back. One function for several buttons, and why nothing waits for the answer, for anyone used to a message
  box in Visual Basic.
- Recipes in *Customise with C++*: read a value, start something when a screen opens.
- One existing example uses both: `10_IconMenu`'s Wi-Fi page or `07_MenuAndLists`'s networks screen, whichever
  reads better.

Then the full suites once, and the pull request. **No board test:** nothing here is drawn, and the tests check it.

## Boundary

**In:** the above. **Out:** watching a value from a sketch; a function when a value changes (elements have
`value_changed` already); waiting for an answer; pop-ups (3.7).

## With pop-ups

Opening a pop-up must **not** close the screen behind it, because that screen is still running; closing the
pop-up must not open it again. So a scan goes on behind a question. 3.7 will have to do this, and its plan is
updated when this one is approved.

## Risks

- **`on_open` and `on_close` are permanent** once released, and so is when they run.
- **A sketch that already has its own `ui_get_…()`** of the same name will not compile until it is removed. Said in
  the change log.
- **Every generated file changes,** because of the comments. Expected, and checked to be comments and getters only.

## Decisions for the owner

| # | Decision | Recommended | The alternative |
|---|---|---|---|
| 29 | How a design names the functions. **Permanent once released** | **`on_open` and `on_close` on `<screen>`** | `<event_cb trigger="open" callback="…">` inside the screen: the same element a button uses, but the function takes different arguments, which is easy to get wrong |
| 30 | Does coming back to a screen count as opening it? | **Yes.** It was closed when you left, so each open has one close, and what one starts the other stops | No, only the first time: something started on opening would be stopped on leaving and never started again |
| 31 | Who pays for ruling 5 | **Every firmware, about 20 bytes of flash** | Nobody: a warning in the manual, and a board that hangs if it is missed |

## What was checked, and what was not

**Read in the source:** how values, screens, the screen stack, focus and `ui.hpp` are generated and run, and the
documents as they stand. **Not done:** nothing was built, run or measured.

## What it costs, measured

Tutorial 3's settings menu, built with and without 3.8, 2027-01-02. Flash, against the same sketch before; RAM is
the same in every build.

| | Arduino Nano ESP32 (S3) | ESP32-C3 | Arduino MKR Zero (Cortex-M0+) |
|---|---|---|---|
| None of it used: ruling 5's check | +8 bytes | +12 bytes | +8 bytes |
| One screen's `on_open` and `on_close`, over that | +84 bytes | +52 bytes | +28 bytes |
| One getter, called once, over that | +20 bytes | +20 bytes | +20 bytes |

- The middle row includes the sketch's own two empty functions. On the ESP32s most of it is the unwind
  record the compiler keeps for each function, not code.
- The getters are defined inline in `ui.hpp` for that reason: in `ui_subjects.cpp`, unused ones cost 72 bytes.
- The Cortex-M0+ stands for the RP2040, which was not built.

## Status log

| Date | Event |
|---|---|
| 2027-01-02 | The owner decided that 3.8 ships in 1.3 ("in it please"). Drafted for the owner's review |
| 2027-01-02 | **Approved by the owner in the phase 3 session** ("Approve 3.8"), with decisions 29 to 31 as recommended |
| 2027-01-02 | Built and measured. The getters moved into `ui.hpp` after measuring |
