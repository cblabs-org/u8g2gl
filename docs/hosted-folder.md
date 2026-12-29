# Work in your own folder

The designer at [design.u8g2gl.com](https://design.u8g2gl.com/?open=folder&utm_source=github&utm_medium=readme&utm_campaign=try-it-now)
can open a folder on your own computer, save into it, and write the C++ into it.
There is nothing to install. The project stays in your folder.

**What you need:**

- Chrome or Edge, on a computer. For anything else, see
  [Firefox and Safari](#firefox-and-safari).
- A GitHub or Google account to sign in with. It's free.
- To run the screen on a board: the Arduino IDE or PlatformIO.

**Keep a backup, or use git.** Saving changes the files in your folder. They
aren't sent to us, so we can't get an old version back for you.

## 1. Sign in

1. Open the designer. Press **Sign in**, at the top right.
2. Press **Continue with GitHub** or **Continue with Google**, and sign in, in the
   window that opens.
3. The first time only, the designer asks **What are you building on?** and offers
   **Email me occasional news about U8G2GL**. Both are optional. Tick the box that
   says you agree to the terms of service, and press **Create account**.

If you have a project open, it stays as it is.

**If something goes wrong:**

- “Your browser blocked the sign-in window.” Allow pop-ups for the page, then try
  again.
- “Your email address already has an account that signs in with GitHub” (or
  Google): use the one it names.

## 2. Open a folder, or start a project in one

Open **Menu**, at the top of the side bar on the far left.

**For a new project:**

1. Choose **New project in a folder…**.
2. Choose **Arduino sketch** or **PlatformIO**.
3. Press **Choose a folder…**. The window your browser opens can make a new
   folder. An Arduino sketch takes the folder's name, so use letters, digits, `_`,
   `-` and `.` only.
4. When the browser asks, let the page edit the folder.

Files already in the folder aren't changed. If one is in the way, the designer
names it and writes nothing.

**For a project you already have:**

1. Choose **Open a folder…**, then press **Choose a folder…**.
2. Pick your sketch's folder, the one with the `.ino` or `platformio.ini` file. The
   folder with `u8g2gl.xml` in it works too.
3. When the browser asks, let the page edit the folder.

The bar at the top now shows the folder's name and
“Your project stays in your folder, on your machine.”

## 3. Design and save

If the project has no display yet, press **Choose a display…** on the canvas, find
yours, and press **Use this display**.
[Tutorial 1](tutorials/01-first-screen.md) shows how to build a screen, step by step.

Nothing is saved until you save it. Press **⌘⌥S** (Ctrl-Alt-S on Windows and
Linux), or choose **Save all** in **Menu**. The bar says “Unsaved changes” until you
do, then “Saved”.

You can edit the same files in another program while the designer is open. The
designer shows the change. If you have unsaved edits to the same file, it says
“This file changed on disk while you were editing it. Nothing has been
overwritten.” Then choose **Keep mine** or **Take theirs**.

## 4. Generate the C++

Press **Generate**, in the side bar. It saves your edits, then writes the C++ into
the project's `generated` folder. The bar says what it wrote.

If the project has errors, nothing is written. **Problems** lists them.

Do this again after every change to the design. Don't edit the files in
`generated`: the next time replaces them. If you have, the designer names the files
and asks first.

## 5. Build it

A new project needs your display and pins once. In the designer, click
`u8g2gl.xml` in the **Project** panel. Under the target are your display's pins and
constructor, with a **Copy** button. Put them in the starter, in place of
`FILL_IN_DISPLAY`, and give each pin your board's number. The starter is yours, and the
designer never changes it.

**In the Arduino IDE:** the starter is the `.ino` file, named after the folder.

1. Install U8g2 and U8G2GL, once:
   [Installing the Arduino library](reference/arduino-library.md).
2. Open the `.ino`, choose your board and port under *Tools*, and press *Upload*.

**In PlatformIO:** the starter is `src/main.cpp`. The libraries are named in
`platformio.ini`, which is set up for an ESP32. For another board, change it. Then
run `pio run --target upload`, or press *Upload* in the editor.

[Run it on your board](tutorials/01-first-screen.md#run-it-on-your-board), in
tutorial 1, explains each line of the starter.

## Come back later

1. Open the designer. You are still signed in, unless you signed out.
2. Open **Menu** and choose **Open a folder…**.
3. Press **Reopen** followed by your folder's name. The browser may ask again
   whether the page may edit it.

**Forget this folder**, on the same page and in **Menu**, makes the browser forget
it. Your files aren't touched.

If the terms of service have changed, the designer asks you to agree to them before
you open a folder, and asks again whether you'd like emails. If you'd rather not
agree, sign out: your account is kept.

## Sign out, or delete your account

Press the button with your initial, at the top right.

- **Sign out** closes the folder's project, and makes the browser forget the folder.
  With unsaved changes, it asks first.
- **Delete my account…** asks first, and may ask you to sign in once more. It can't
  be undone.

Either way, everything in your folder stays there.

## What leaves your computer

Nothing in your folder does. The designer opens your files, and generates the C++,
in your browser.

Your account is kept by us: your name, your email address, and what you answered
when you created it. The same button shows it all. The
[privacy notice](https://u8g2gl.com/privacy.html) says what is kept, why, and for
how long.

## Firefox and Safari

They don't let a web page save into a folder. The designer says “This browser can’t
open a folder on your computer.” You don't need an account to do one of these
instead:

- **Use zips.** Design in the browser, and press **Download .zip with generated
  code** or, for the Arduino IDE, **Download Arduino sketch**. To carry on later,
  choose **Open a zip…** in **Menu**.
- **Use the local designer.** It works in every browser, and on the folder itself.
  The [quickstart](quickstart.md) has the steps.

## What still needs the local designer

Widgets drawn by C++ of your own show as empty boxes here, and **Run** isn't
available. Both need a compiler, so they need the
[local designer](quickstart.md) on your own machine. It opens the same folder.
