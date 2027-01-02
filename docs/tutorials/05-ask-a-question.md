# Tutorial 5: ask a question and act on the answer

In this tutorial you build the screen of an invented cat feeder on a 128×64 OLED.
Its **Feed** button doesn't feed the cat. It asks first, on a screen of its own:
*Give meal 3?*, **Yes** or **No**. Your sketch acts only on a yes.

![The question: Give meal 3?, with Yes focused, drawn inverted, and No](img/question/06-preview.png)

**If you have written for a desktop computer,** you may expect one line that shows a
box, waits, and returns the answer. A small board can't do that: while your code
waits, nothing is drawn and no button is read. So the question is a screen, and the
answer is a function of yours that is called when **Yes** is pressed. You write three
short pieces, and none of them waits.

**Finished project:** [`examples/11_AskAQuestion`](../../examples/11_AskAQuestion/),
which the Arduino IDE also lists under **File › Examples › U8G2GL**.

**What you need:** the same as [tutorial 3](03-settings-menu.md), which explains
screens, focus and events. This one uses them without explaining them again.

**How long:** about 20 minutes.

Every step here is a step the designer's own end-to-end test takes on every
change (`designer/e2e/scenarios/question.scenario.ts`), and every screenshot
was taken by that test.

## Start the project

**In your browser:** open
[the designer on an empty project](https://design.u8g2gl.com/?sample=empty&utm_source=github&utm_medium=readme&utm_campaign=try-it-now&utm_content=tutorial-5).
The project is called `my_project`, where the steps say `question`. Tutorial 1 lists
[what else differs](01-first-screen.md#in-your-browser-or-on-your-own-machine).

**On your own machine:** in a folder where you keep projects, run:

```bash
u8g2gl init question
u8g2gl design question
```

<!-- step: question/start -->
## 1. A display, a style and a second screen

![The Project panel: screen_ask.xml and screen_main.xml](img/question/01-start.png)

**How:**

1. On the canvas, press **Choose a display…** and choose
   `U8G2_SSD1306_128X64_NONAME_F_HW_I2C`.
2. Click `globals.xml`, press **+ Style**, name it `selected` and turn **invert** on.
3. Press **New screen…**, type `ask` and press **Create**.
4. Save with **⌘⌥S** (Ctrl-Alt-S on Windows and Linux).

**Why:** `ask` is an ordinary screen. What makes it a question is how you reach it
and how you leave it.

<!-- step: question/main -->
## 2. The count, and the button that asks

![The main screen: Meals today and 0, over a Feed button, whose press loads the screen ask](img/question/02-main.png)

**How:**

1. Click `screen_main.xml` and drag in a **Label**, at x 4, y 10, 80 wide and 10
   high. Set its **text** to `Meals today`.
2. Drag in another **Label**, at x 90, y 10, 34 wide and 10 high. At **bind_text**,
   choose **Declare a subject…**: the name `meals`, the type `int`.
3. Drag in a **Button** at x 4, y 40, 50 wide and 14 high. Set **text** to `Feed`
   and **focus_style** to `selected`.
4. In its **Input** section, choose **Load screen** under **New event**, press **Add
   event**, and choose `ask`.
5. Save.

**Why:** loading a screen remembers the one you leave, so the question can go back
to it without knowing where it was asked from.

<!-- step: question/yes -->
## 3. Yes: a function of yours, and then back

![The ask screen's Yes button: a callback, on_yes, and then Back](img/question/03-yes.png)

**How:**

1. Click `screen_ask.xml` and drag in a **Label**, at x 4, y 10, 120 wide and 10
   high. At **bind_text**, declare a subject `question`, of the type `string`, with a
   **max_len** of `20`.
2. Drag in a **Button** at x 4, y 40, 50 wide and 14 high. Set **text** to `Yes` and
   **focus_style** to `selected`.
3. In its **Input** section, add a **Callback**, `on_yes`. Then add **Back**.

The button now does two things on a press:

```xml
<event_cb trigger="press" callback="on_yes" />
<screen_back_event trigger="press" />
```

**Gotchas:**

- **The order matters.** An event that changes screen ends the press, so with
  **Back** first, `on_yes` would never be called.

<!-- step: question/no -->
## 4. No: only back

![The No button, whose one event is Back](img/question/04-no.png)

**How:** drag in another **Button** at x 74, y 40, the same size. Set **text** to
`No`, **focus_style** to `selected`, and add one event, **Back**.

**Why:** a no changes nothing, so there is nothing for your sketch to do.

**Gotchas:**

- **Focus starts on the first in the ring,** which is **Yes**. For a question where a
  slip would matter, drag **No** in first, or move it up with **↑** in the screen's
  **Focus ring**.

<!-- step: question/on-open -->
## 5. Write the question as the screen opens

![The ask screen's properties: under Opening and closing, When it opens is write_question](img/question/05-on-open.png)

**How:**

1. Click the dark area around the display, so nothing is selected.
2. Under **Opening and closing**, set **When it opens** to `write_question`.
3. Save.

The screen's first line now reads:

```xml
<screen name="ask" on_open="write_question">
```

**Why:** the question has the number of the next meal in it, which only your sketch
knows. `write_question()` is called each time the screen opens, before it is drawn.
If the words never change, you need none of this: give the label its **text**.

<!-- step: question/preview -->
## 6. Try it

![The preview on ask: Give meal 3?, with Yes focused](img/question/06-preview.png)

**How:**

1. In the **Sample data** view, make a set `typical`: `meals` is `2` and `question` is
   `Give meal 3?`. Save.
2. Click `screen_main.xml` and press **◎ Preview input**. Press **Press** to open the
   question, and **Press** again to answer yes.
3. Go back to it, and answer no with **Next ▶** and **Press**.

**Why:** the preview doesn't run your C++, so the count stays at 2. It shows which
functions would be called, and that both answers lead back.

Then write the C++: press **Download** in your browser, or run
`u8g2gl generate question` on your own machine.

## Run it on your board

> **Using the Arduino IDE? Install two libraries first.** You need to do this only once:
>
> 1. **U8g2**, by oliver: choose **Tools › Manage Libraries…**, search for `U8g2` and
>    press **Install**.
> 2. **U8G2GL**: on the [releases page](https://github.com/cblabs-org/u8g2gl/releases),
>    open the newest **runtime** release and download `u8g2gl-runtime-<version>.zip`.
>    Don't unzip it. Then choose **Sketch › Include Library › Add .ZIP Library…** and
>    pick that file.
>
> To update U8G2GL, or if the IDE reports an error, see
> [Installing the Arduino library](../reference/arduino-library.md#update-it).
> PlatformIO fetches both libraries itself.

Start from a sketch, as
[tutorial 3](03-settings-menu.md#run-it-on-your-board) shows, for the Arduino IDE
or PlatformIO. The buttons are wired the same way. The download from your browser is
a sketch already, with an empty `on_yes()` and `write_question()` in it: replace
them with the ones below.

**1. The display.** Put this in place of the `FILL_IN_DISPLAY` line and the
comment over it:

<!-- board: display -->
```cpp
#define DISPLAY_RESET U8X8_PIN_NONE
#define DISPLAY_CLOCK U8X8_PIN_NONE
#define DISPLAY_DATA  U8X8_PIN_NONE

U8G2_SSD1306_128X64_NONAME_F_HW_I2C display(U8G2GL_TARGET_ROTATION, DISPLAY_RESET, DISPLAY_CLOCK, DISPLAY_DATA);
```

**2. The question and the answer.** Above `setup()`, the two functions, and the
code that reads the buttons:

<!-- board: above-setup -->
```cpp
// The screen "ask" is opening: write its question.
void write_question(u8g2gl_screen&) {
    char text[24];  // room for any number
    snprintf(text, sizeof(text), "Give meal %d?", static_cast<int>(ui_get_meals()) + 1);
    ui_set_question(text);  // it keeps its own copy, of up to 20 characters
}

// Yes was pressed. The screen goes back by itself.
void on_yes(u8g2gl_obj&, u8g2gl_trigger_t) {
    ui_set_meals(ui_get_meals() + 1);
    // Start the feeder's motor here.
}

// Three push buttons, each wired between its pin and GND.
struct push_button {
    uint8_t pin;
    u8g2gl_event_t event;
    bool down;
    uint32_t changed_ms;
};

static push_button buttons[] = {
    {32, U8G2GL_EVENT_BUTTON_PREV, false, 0},
    {33, U8G2GL_EVENT_BUTTON_NEXT, false, 0},
    {25, U8G2GL_EVENT_BUTTON_PRESS, false, 0},
};

// Sends one event per press. A change within 30 ms of the last is contact bounce.
static void read_buttons() {
    const uint32_t now = millis();
    for (push_button& button : buttons) {
        const bool down = digitalRead(button.pin) == LOW;
        if (down == button.down || now - button.changed_ms < 30) {
            continue;
        }
        button.down = down;
        button.changed_ms = now;
        if (down) {
            ui_dispatch(button.event);
        }
    }
}
```

**3. The pins.** At the end of `setup()`:

<!-- board: end-of-setup -->
```cpp
    for (const push_button& button : buttons) {
        pinMode(button.pin, INPUT_PULLUP);
    }
```

**4. The loop:**

<!-- board: loop -->
```cpp
void loop() {
    read_buttons();
    ui_handler(display);
}
```

**Why there is no copy of the count:** `ui_get_meals()` reads back what
`ui_set_meals()` last set. The value the screen shows is the one your sketch uses.

**Gotchas:**

- **Don't wait in either function.** Nothing is drawn until it returns. If the motor
  runs for two seconds, start it in `on_yes()` and stop it from `loop()`.

## Ask from your own code

A button isn't the only way in. To ask when something happens, such as a low hopper,
open the screen yourself:

```cpp
u8g2gl_screen_load(&ui_screen_ask);
```

`write_question()` is called just the same, and both answers return to whichever
screen was showing.

## What you learned

- A question is a **screen**. The answer is a **callback**, and nothing waits.
- `<event_cb>` goes before `<screen_back_event>`.
- A screen's **`on_open`** function runs before it is drawn. There is an
  **`on_close`** too.
- **`ui_get_…()`** reads a value back, whoever set it last.

## Next

[Customise with C++](../reference/customising-with-cpp.md) has more for a sketch to do.
