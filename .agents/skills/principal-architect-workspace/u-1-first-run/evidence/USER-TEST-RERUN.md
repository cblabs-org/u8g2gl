## Re-run after U-1 (2026-12-16, CLI 0.42.0, branch `u8g2gl-u1/wo5-release`)

**From an empty folder, with no file edited by hand.** Every step went through `u8g2gl init` and the designer:

| Step | How | Blocker it covered |
|---|---|---|
| Start | `u8g2gl init board`: three files, `validate` 0 errors and 1 warning ("no display yet") | 1, 7 |
| Display | The canvas opened on "Choose a display to start". The picker search found the SSD1322 256×64, and "Use this display" wrote it. Problems went clear, and the editor build went from "waiting for a display" to current | — |
| Header | Label (default font, no "Unknown font") bound with **Declare a subject…** → `station_name`. Clock → `clock_time` (type fixed to `time`) | 4, 5 |
| Rebuild | After each Declare, the canvas showed "editor build is out of date for this scene: save to rebuild". Its Save rebuilt the editor and the canvas drew | 6 |
| Row widget | **New widget…** (Layout): 256×13 frame, props `time` and `dest` typed `subject`, two labels wired *from prop* | — |
| Row instance | Placed on the screen. Each subject prop's list ends with **Declare a subject…**, which created `service_row_1_time` and `service_row_1_dest` | 5 |
| Message | Full-width label, `scroll_circular`, declared `message` with `max_len` 96 (the form showed 97 bytes of RAM) | 5 |
| Sample data | Sample data view → New… → `morning_peak`, values typed in the table | — |

**Result:** the canvas drew the board from `morning_peak`, with the message scrolling. `validate` gives 0 errors and 0 warnings, and `generate` exits 0, writing 8 files. Blockers 2 and 3 (New screen…, Add `<view>`) weren't needed: `init` writes the screen with its `<view>`. Both are covered by WO2's own checks and e2e tests.

**Small new findings, for U-2:**

| # | Finding |
|---|---|
| R1 | **Declare a subject…** on a widget's generic `subject` prop defaults the type to `int`, although the widget only uses that prop as text (`bind_text="$time"`). It could infer `string` from the widget's use |
| R2 | A `time` value in the sample table is a bare number field that wants local epoch seconds. "07:58" was refused with no message, and nothing says what the number means. An `hh:mm[:ss]` entry, or a hint, would help |
| R3 | Renaming a just-added, unused prop still asks for confirmation ("Rename prop prop_1 to time"), and the rename waits for that dialog. That's harmless, but unexpected for a prop nothing uses yet |
| R4 | ⌘A in the Declare form's name field didn't select its text, so the typing appended to the suggestion. Possibly the canvas's select-all shortcut, possibly the test tool: worth one check |

**Test method:** the browser tool can't perform an HTML5 drag, so palette drops were made with real `dragstart`/`dragover`/`drop` events. Some native `<select>` picks were made by setting the value and firing `change`, which is what a pick does. Finding 9 (drag-only insertion) still stands.
