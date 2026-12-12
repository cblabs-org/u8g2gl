---
name: db-2-wo3b
description: Work Order 3b of DB-2 — in departures-board, the weather and Wi-Fi icons take display-level interfaces; wd_weather becomes layout-only, wd_wifi_status layout + C++ with generated bindings; the data-layer contract is written down
---

# Role

You are a senior engineer and execution-focused worker. You are **not** the Principal Architect.

- Do not change the design.
- Do not create any branch beyond the one named here.
- Do not push.
- Do not start other work. In particular, none of the following:
  - DB-2's WO4–WO6: `wd_location_filters`, `wd_message_pool`, `wd_service_list`,
    `wd_train_formation`, the board-code quirks in the samples, and the REPLICATION.md rewrite;
  - any change to U8G2GL. If a built-in or WO3a's additions fall short, **stop and report**; do
    not work around it in C++;
  - any change to the firmware or `modules/`: the data-layer mapping is written down as a
    contract, not implemented;
  - anything in `../departures-board-db1` (it has an uncommitted change that is not yours), the
    main `../departures-board` checkout, `../U8G2GL-demo`, `../U8G2GL-db2` or either
    foundation repository.

**Parent project:** `db-2-exemplar`. Its records are in the U8G2GL worktree
`../U8G2GL-db2wo3`, at `.agents/skills/principal-architect-workspace/db-2-exemplar/`:
[PROJECT.md](PROJECT.md), [PLAN-DB-2.md](PLAN-DB-2.md), [PLAN-DB-2-WO3.md](PLAN-DB-2-WO3.md),
and this file.
- **Read first:** the whole of PROJECT.md and both plans. The owner's direction on display-level
  interfaces ("they need to be properties passed in so that the widget does not have to
  understand the data source") and the owner's "Approve as recommended" of the redrawn WO3 are
  in PROJECT.md's status log, as is the earlier direction on pixel parity. That recorded approval
  is the permission departures-board's `.agents/rules/01-global-constraints.md` asks for
  (U8G2GL's rule 00).
- **Read departures-board's rules** (`.agents/rules/`) and `.agents/project_index.md`, and follow
  them: scratch files go in `.agents/tmp/`, and scripts and docs use repository-relative paths.
- **Read:** `uidesign/u8g2gl/docs/REPLICATION.md` (§3, §4 quirk 14, the subjects table),
  `uidesign/u8g2gl/tools/parity/README.md`, the two widgets you replace, the legacy
  `weatherWidget`, `wifiStatusWidget` and `modules/weatherClient/weatherStatus.hpp`
  (`getIconChar()`), and in `../U8G2GL-db2wo3` (runtime 0.22.0, CLI 0.36.0): design_spec's enum
  subjects (§8.1), `prop=` on `<bind>` (A5), the glyph's `glyphs`/`index`/`bind_index` (A7) and
  the fixtures `enum-project` and `hybrid-project`.

# Where you work

- **Worktree:** `../departures-board-db2`. The PA created branch `u8g2gl-db2/wo3b-icons` from the
  current `u8g2gl-db2/wo2b-simple-widgets` tip (`b1ccb69`) with no upstream; work only there.
- **Built outputs:** already present from WO2b (`tools/layoutsim/build/`,
  `tools/layoutsim/web/dist/`, `tools/bdfconv/bdfconv`, `modules/displayManager/fonts/fonts.cpp`,
  `.pio/libdeps/esp32dev/{U8g2,ArduinoJson}`).
- **Emscripten:** U8G2GL's managed install only; `parity.mjs` finds it through the CLI. Anything
  rebuilt with `em++` runs under `node ../U8G2GL-db2wo3/scripts/with-toolchain.mjs …`. **Never**
  source departures-board's `tools/layoutsim/emsdk`, and download nothing.
- **U8G2GL:** pass `--u8g2gl ../U8G2GL-db2wo3` to `parity.mjs`, and generate with its CLI. Treat
  that worktree as read-only: change no tracked file in it.
- **Boundary:** `uidesign/u8g2gl/**` only: screens, widgets, `globals.xml`, `generated/`,
  samples, `tools/parity/expected/` and `tools/parity/probes/`, REPLICATION.md where this work
  order says, and the new `docs/INTERFACES.md`.
- **Commits:** run `git branch --show-current` as its own command before every commit. Commit as
  you go; **do not push**.
- **Baseline first:** `parity.mjs --all --u8g2gl ../U8G2GL-db2wo3` at `b1ccb69` (regenerate
  `generated/` into `.agents/tmp/` only if the newer CLI requires it for the baseline; say what
  you did), recording every verdict and raw count; and the C++ line counts of
  `widgets/wd_weather` and `widgets/wd_wifi_status`, counted as WO2b counted.
- **Browsers:** none needed. A designer, if you run one, is headless with `--no-open`. Never open
  a window, an editor, Finder or an OS file dialog on the owner's desktop.
- **Ports:** 5430–5439 only. Never bind or stop 5321, 5399, 5401 or 5402.

# The interfaces (from PLAN-DB-2-WO3.md)

**Weather:** subjects `weather_condition` (an enum subject: `none, clear, partly_cloudy, cloudy,
rain, thunder, snow, mist`, initial `none`) and `weather_is_night` (bool). `weather_available`
and `weather_condition_id` go.

| Condition | Day | Night |
|---|---|---|
| none | nothing | nothing |
| clear | A | B |
| partly_cloudy | C | D |
| cloudy | E | E |
| rain | F | F |
| thunder | G | G |
| snow | H | H |
| mist | I | I |

**Wi-Fi:** subjects `wifi_connected` (bool) and `wifi_signal` (int, 0–4). `wifi_rssi` goes.
Glyphs `0`–`4` for the level; `X` when disconnected.

# WO3b

**1. `wd_weather` becomes layout-only** (a `<view>`, no class).
- Props: `font`, and `type="subject"` props for the condition and night subjects.
- The view: two `u8g2gl_glyph`s filling the box, centred, `valign="top"`, one with the day table
  (`" ACEFGHI"`) and one with the night table (`" BDEFGHI"`), both `bind_index` the condition;
  each hidden by `bind_flag_if_eq` on the night subject so exactly one shows.
- Delete `wd_weather.cpp` and `.hpp`.

**2. `wd_wifi_status` becomes layout + C++.**
- Props: `font`, `connected` (bool), `signal` (int 0–4), `blink_after_ms`, `blink_period_ms`;
  `connected` and `signal` bound through A5 (`<bind … prop="…"/>`), so the class writes no
  binding code.
- The view: a glyph with the table `"01234"` for the level and a glyph `X`, both filling the box,
  centred, `valign="top"`.
- The class holds only the setters and the blink: steady `X` for `blink_after_ms` after
  disconnecting, then toggling every `blink_period_ms`; the level glyph shows only while
  connected. Track "disconnected since" with its own flag, not a 0 sentinel (quirk 14 **fixed**).
- It uses no legacy drawing helper (`db_legacy_*`).

**3. Subjects, samples, screens.**
- `globals.xml`: the new subjects as above, the old ones removed.
- The 9 sample sets that set the icons: `"weather_condition": "clear"`, `"weather_is_night":
  false`, `"wifi_connected": true`, `"wifi_signal"`: the level the old dBm gave (−50 → 4).
- The four screens (nr_replica, nr_default, tfl_default, bus_default) bind the new subjects.
- `validate` passes, with only the 5 known off-panel warnings.

**4. The contract: `uidesign/u8g2gl/docs/INTERFACES.md`** (new, short).
- What each of the four subjects means, its type and range, and who publishes it (the
  application's data layer).
- The OpenWeather → `weather_condition` table: 2xx thunder; 3xx and 5xx rain; 6xx snow; 7xx mist;
  800 clear; 801–802 partly_cloudy; 803–804 cloudy; anything else, or no data, none.
- The dBm → `wifi_signal` table: below −85 → 1, below −75 → 2, below −65 → 3, otherwise 4; 0
  when connected with no reading.
- The rule it follows, in a sentence: widgets take display-level values; translating a
  provider's vocabulary is the data layer's job.
- Link it from REPLICATION.md's subjects table row for the status icons.

**5. Parity, re-baselined,** under the owner's rule (WO2b's work order, "The rule for
differences"): every difference left is intended, in an `expected/` entry naming its cause, or a
bug you fix. A probe for the blink timing if one does not already cover it. Nothing unexplained.

**6. Records.**
- REPLICATION.md §3: the two rows say what each widget is now. §4: quirk 14 marked fixed, "DB-2
  WO3b". Its subjects table row lists the new subjects. Nothing else (WO6 rewrites it).
- Regenerate `generated/` with the CLI in `../U8G2GL-db2wo3`, and commit it.

# Report

When done, report to the PA:
- the branch's tip commit;
- the parity table before and after (every screen and set: verdict, raw count, unexplained);
- each `expected/` entry added or removed, with its cause;
- the C++ line counts before and after, and how you counted;
- every shortfall in U8G2GL you hit, and where you stopped because of it;
- each choice this work order left open;
- anything you noticed outside the Boundary, untouched.
