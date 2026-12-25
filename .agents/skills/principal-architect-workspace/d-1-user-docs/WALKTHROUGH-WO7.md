# D-1 WO7: usability walk, tutorials 1 and 3

Walked at commit f1882b87 (CLI 0.47.12, runtime 0.29.8), macOS. No blockers: both tutorials reach a successful build.

## Misleading

**M1. Tutorial 3, step 14 "Check and generate" (with "Start the project"). Docs.**
Text: "from the folder that holds `settings`, run `u8g2gl validate settings`, `u8g2gl generate settings`". For a reader who started with `init --platformio` (or `--arduino`), which the start offers and says "every step below is the same", both commands fail:

    Error: Project file 'u8g2gl.xml' not found in: .../projects/settings

exit 1. Expected: the step repeats what the start said, run them inside `settings` with no path; that works. With plain `init` the printed commands work. Tutorial 1 steps 8 and 9 print the same form (`u8g2gl validate smoke`) after offering the same choice, as does quickstart section 4; the form fails the same way on an `--arduino` folder.

**M2. Tutorial 3, step 5 "The focus ring" (also step 8.6, and tutorial 1 step 7). Docs or product.**
Text: "Click an empty part of the canvas and press Esc". Clicking the dark area of the Canvas pane around the panel, then Esc, leaves the element selected, so the Focus ring section never shows (seen twice). Only a click inside the panel's frame deselects, and then Esc is not needed. Expected: either any empty canvas deselects, or the text says "an empty part of the panel".

**M3. Quickstart, section 3 "Design the screen", steps 1-2. Docs.**
After **Use this display** and saving, the Canvas pane still shows the `u8g2gl.xml` form. The next step says to drag a Label onto the canvas; two drops there did nothing. Missing: click `screen_main.xml` in the Explorer (tutorial 1 step 2 has it).

**M4. Quickstart sections 1 and 4, and tutorial 1 step 8, "another terminal". Docs.**
The `u8g2gl` alias is made for "this terminal session", but later steps say to use another terminal while the designer runs, without saying to make the alias again. From reading; not reproduced independently (my own shell needed a wrapper script).

## Unclear

**U1. Name fields come prefilled, unselected. Tutorial 1 step 4, quickstart section 3, tutorial 3 steps 2, 4, 6, 8. Docs and product.**
"Name it `brightness`": the field already holds `progress_bar_1_value` with the caret at its end, so typing gives `progress_bar_1_valuebrightness`. Seen for labels, bar, switch, callback, style, constant, enum and Rename. Expected: the text is selected on open, or the docs say "replace".

**U2. Controls named by words not on the screen. Docs or product.**
"**Search displays**" (quickstart, tutorial 1 step 2) is shown as "Search the setup name"; "**New event action**" (tutorial 3 step 4) is an unlabelled dropdown beside **Add event**.

**U3. Tutorial 3, step 1. Docs.**
Searching `ssd1306 128x64` gives 30 results, 4 in view, lookalikes first; the wanted one is 9th. Tutorial 1's longer search gives 2.

**U4. Tutorial 1 step 2, tutorial 3 step 1. Product, minor docs.**
After a display is picked, **Use this display** is below the fold and the form is wider than its pane. Seen at 1400x820.

**U5. Tutorial 3, steps 4 and 8. Docs.**
Problems fills with up to 6 warnings ("can never apply: no focus ring lists it", "can never fire") until the ring is made. Nothing says they are expected and will clear.

**U6. Tutorial 3, "Run it on your board", PlatformIO. Docs.**
It covers only plain `init`. The Arduino part has "If you started with `init --arduino`, only run `u8g2gl generate`"; there is no such line for `--platformio`, so a literal reader makes a second project.

**U7. Tutorial 3, step 13.1. Product, or a docs gotcha.**
The focused switch, inverted, looks switched on (filled, knob left) while its value is off. The only clue is that **Manual** still shows. It matches the picture and the text says "drawn inverted".

## Nits

- **N1. Tutorial 3 step 2 (docs):** "Its form opens beside the canvas"; it replaces the canvas in the pane.
- **N2. Tutorial 3 step 11 (docs):** "make sure `auto_brightness` is unticked" leaves it *inherited*, so `defaults.json` has no value for it; the picture shows an explicit false. No effect on the result.
- **N3. Subjects table and Explorer (product):** name and values fields show about 3-5 characters; `button_1` to `button_3` all read "but...".
- **N4. Properties (product):** **align** highlights `left` on the title, which its style centres.
- **N5. `generate` report (product):** cites internal references ("[D-18] amendment", "§13.5").

## Worked well

- Every install command; every output compared matches (init, validate, generate's file lists and counts: 6 objects, 5 bindings, 2 styles, `arc_1` as draw calls).
- The numbered pictures compared for tutorial 3 (03, 05, 06, 08-14) match the screen, apart from N2. Saved XML matches the printed XML, including the arc's.
- The dial: both round handles landed on 90 and 180 first time.
- The input preview: every press in step 13 went as described.
- **Rename...** listed every file and symbol it would change.
- Tutorial 1, Arduino: ZIP library, sketch, `arduino-cli` for esp32:esp32:esp32 succeeded first time (318388 bytes flash, 24940 bytes RAM).
- Tutorial 3, PlatformIO: the four pasted changes built first time (325693 bytes flash, 25932 bytes RAM). U8G2GL came from GitHub at the same commit, U8g2 2.36.18 from the registry.
- Tutorial 3's plain-`init` file move for PlatformIO works up to `generate`.

## Time (an automated walker; a person will need far longer)

- Install and build: about 1 min (submodule from a local reference, Emscripten already installed).
- Tutorial 1, designer and generate: about 2.5 min; Arduino compile 42 s.
- Tutorial 3, designer steps 1-14: about 10 min. PlatformIO: build 22 s after library downloads, about 2 min in all at most.

## Tool quirks, not findings

Some Palette drags did not land: the browser tool released before the page saw a dragover on the panel. They landed when the tool's path crossed the panel earlier. Dropdowns were set through the tool, not by opening the native menu.

## Not walked

- The Arduino IDE itself (compiled with arduino-cli); the IDE's library and board menus.
- Upload, serial, a real board.
- First-time downloads: Emscripten, the full submodule, the ESP32 platform.
- Tutorial 3's Arduino part and tutorial 1's PlatformIO part; the "see it running first" examples.
- `night` was made but not judged on each screen; Windows and Linux.

## What was done (PA, 2026-12-25)

Each finding was checked in the source or reproduced before anything changed.

- **Fixed in the docs**, in the quickstart and wherever tutorials 1 to 4 share the
  passage: M1, M2, M3, M4, U1, U2, U3, U4 (scrolling to the button), U5, U6, U7
  (as a gotcha), N1, N2.
- **Product, for the owner to decide, nothing changed:** `validate`, `generate` and
  `design` given a sketch folder could find its `src/u8g2gl/` as they do with no
  path (M1); clicking or pressing Esc round the panel could deselect (M2);
  prefilled names could open selected (U1); the event dropdown has no visible
  label (U2); the display form (U4); a focused switch reads as on (U7);
  cut-off names (N3); an align button that ignores the style (N4); internal
  references in `generate`'s report (N5).
