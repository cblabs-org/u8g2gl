# DB-2 WO3 (redrawn): weather and Wi-Fi icons on display-level interfaces

Status: DRAFT for owner approval. Supersedes the first WO3 draft (A5 only).

## Owner direction (2026-12-11)

> "I think in the new architecture they need to be properties passed in so that
> the widget does not have to understand the data source. I think we need to
> review the abstractions and interfaces in these cases"

Owner: "Yes, redraw WO3".

## The interface rule

A widget's props describe **what it shows**, in display terms or in units that
belong to no provider. Translating a provider's vocabulary (OpenWeather condition
codes, a radio's dBm) is the application data layer's job: it publishes the
subjects. The widget knows neither the source nor its encoding.

## Findings

| | Legacy board | DB-1 replica today |
|---|---|---|
| Weather | `weatherWidget` gets `appContext*`, asks `WeatherStatus::getIconChar()`, which knows the icon font's letters | props `available`, `condition_id` (OpenWeather code), `is_night`; the widget decodes OpenWeather |
| Wi-Fi | `wifiStatusWidget` calls `WiFi.status()` and `WiFi.RSSI()` | props `connected`, `rssi` (dBm); the widget holds the radio thresholds |

U8G2GL already has a built-in `u8g2gl_glyph` (one glyph from a font), but its
glyph can't be bound. design_spec **Q-12** deferred exactly that: "Binding an
image or icon glyph to a subject — a Wi-Fi strength icon, say — is the likely
first real need … defer until a screen needs it." A screen now needs it.

## New interfaces

**Weather** (subjects `weather_condition`, `weather_is_night`)

| Value | Meaning | Day glyph | Night glyph |
|---|---|---|---|
| `none` | no data | (blank) | (blank) |
| `clear` | | A | B |
| `partly_cloudy` | | C | D |
| `cloudy` | | E | E |
| `rain` | rain or drizzle | F | F |
| `thunder` | | G | G |
| `snow` | | H | H |
| `mist` | mist, fog, haze, smoke, dust | I | I |

`weather_available` goes: it is `none`. The OpenWeather → condition table
(2xx thunder, 3xx and 5xx rain, 6xx snow, 7xx mist, 800 clear, 801–802
partly_cloudy, 803–804 cloudy) is the application's, written in the contract.

**Wi-Fi** (subjects `wifi_connected`, `wifi_signal`)

- `wifi_signal`: a signal level 0–4, the convention phones use. The data layer
  converts dBm (legacy thresholds −85 / −75 / −65 go in the contract), so no radio
  unit reaches the display.
- The 30 s "lost connection" blink stays in the widget: it is presentation.

## U8G2GL additions (WO3a) — each needs owner approval (Q3a)

| # | Addition | Kind |
|---|---|---|
| A5 | Generated bindings for layout + C++ widgets: `<bind name="bind_x" prop="x"/>` writes the binding into the generated base; the class keeps only setters and logic | Manifest vocabulary (`prop=` on `<bind>`, design_spec Q-9's named fix) |
| A6 | **Enum subjects**: `<enum name="weather_condition" values="none,clear,…" value="none"/>`. Generates a C++ enum and a typed `ui_set_…`; sample sets say `"rain"` and are validated; the designer's sample editor shows a choice list; binds to `int`-taking bindings by index | New subject type |
| A7 | **Glyph from a subject (resolves Q-12)**: `u8g2gl_glyph` gets `glyphs="ABCDEFGHI"` and `bind_index`; the subject's value picks the glyph, out of range draws nothing | New attributes on a built-in |

All three are additive to the unreleased schema 0.7: no schema bump. Designer
exposes each (owner principle). Versions: runtime 0.22.0, CLI 0.36.0.

## Departures-board (WO3b)

- **Weather becomes layout-only, no C++**: two `u8g2gl_glyph`s bound to
  `weather_condition`, a day table and a night table, one hidden by
  `weather_is_night` (`bind_flag_if_eq`). `wd_weather.cpp` goes.
- **Wi-Fi becomes layout + C++**: the view is a glyph bound to `wifi_signal`
  (table "01234") and an "X" glyph shown when disconnected. The class holds only
  the blink timer (quirk 14 goes with the rewrite), using A5 bindings.
- **Contract**: a short INTERFACES section in REPLICATION.md (or its own doc):
  each subject's meaning and range, the OpenWeather table, the dBm thresholds,
  for the application's data layer to implement. DB-2 does not change firmware.
- `globals.xml` subjects, the 9 sample sets and the 4 screens change to the new
  interfaces. Parity follows the owner's rule: intended differences recorded,
  none unexplained.
- Measure: 368 C++ lines today → expected ~40.

## Later (not WO3)

The same interface review for the service list, message pool, location filters
and formation, presented with WO4's and WO5's additions before they start.

## Decisions for the owner

- **Q1**: Wi-Fi interface: `wifi_signal` level 0–4 (recommended) or keep `rssi`
  in dBm (the widget then keeps the thresholds and stays C++).
- **Q2**: A6 enum subjects (recommended) or `weather_condition` as a plain int with
  documented codes (smaller WO3a; sample sets say `3` rather than `"rain"`).
- **Q3**: approve additions A5, A6, A7.
